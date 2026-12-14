import express, { type Request, type Response } from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import Stripe from "stripe";

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://pvsrowtmzpgmieooafbn.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  "sb_publishable_oXrM0xJLWZ-mZqoLjVwfCA_cCg_Kp6R";

const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || "";
const PREFERRED_PROVIDER = (process.env.PAYMENT_PROVIDER || "auto").toLowerCase();

function getSupabaseAdmin(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSupabaseAuthClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getStripeClient(): Stripe | null {
  if (!STRIPE_SECRET_KEY) return null;
  return new Stripe(STRIPE_SECRET_KEY);
}

function sanitizeInternalRedirect(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "/dashboard";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/dashboard";
  }
  if (trimmed.startsWith("/login") || trimmed.startsWith("/signup")) {
    return "/dashboard";
  }
  return trimmed;
}

function resolveAppOrigin(req: Request): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, "");
  }
  const protoHeader = (req.headers["x-forwarded-proto"] as string) || req.protocol || "https";
  const proto = protoHeader.split(",")[0].trim();
  const host = (req.headers["x-forwarded-host"] as string) || req.get("host") || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function resolveProvider(requested?: string): "stripe" | "paystack" | null {
  const reqLower = (requested || "").toLowerCase();
  if (reqLower === "stripe" && STRIPE_SECRET_KEY) return "stripe";
  if (reqLower === "paystack" && PAYSTACK_SECRET_KEY) return "paystack";
  if (PREFERRED_PROVIDER === "stripe" && STRIPE_SECRET_KEY) return "stripe";
  if (PREFERRED_PROVIDER === "paystack" && PAYSTACK_SECRET_KEY) return "paystack";
  if (STRIPE_SECRET_KEY) return "stripe";
  if (PAYSTACK_SECRET_KEY) return "paystack";
  return null;
}

async function authenticateBearerUser(req: Request) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;

  const client = getSupabaseAdmin() || getSupabaseAuthClient();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

async function activateLifetimePremium(
  adminDb: SupabaseClient,
  params: {
    userId: string;
    paymentId: string;
    planId: string;
    provider: string;
    providerTransactionId: string;
    reference: string;
    amount: number;
    currency: string;
  }
) {
  const nowIso = new Date().toISOString();

  await adminDb
    .from("payments")
    .update({
      status: "succeeded",
      provider_transaction_id: params.providerTransactionId,
      verified_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", params.paymentId);

  const { data: existingMembership } = await adminDb
    .from("memberships")
    .select("activated_at")
    .eq("user_id", params.userId)
    .maybeSingle();

  const { data: membershipRow, error: memErr } = await adminDb
    .from("memberships")
    .upsert(
      {
        user_id: params.userId,
        plan_id: params.planId || "plan-lifetime-premium",
        tier: "premium",
        status: "active",
        is_lifetime: true,
        activated_at: existingMembership?.activated_at || nowIso,
        activated_by_payment_id: params.paymentId,
        updated_at: nowIso,
      },
      { onConflict: "user_id" }
    )
    .select()
    .single();

  if (memErr) {
    throw memErr;
  }

  await adminDb.from("membership_audit_logs").insert({
    user_id: params.userId,
    action: "payment_verified_upgrade",
    details: {
      payment_id: params.paymentId,
      reference: params.reference,
      provider: params.provider,
      amount: params.amount,
      currency: params.currency,
      is_lifetime: true,
    },
  });

  return membershipRow;
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);

  // --- Cryptographic Webhook Endpoints (Raw body required before express.json) ---
  app.post(
    "/api/payments/webhook/stripe",
    express.raw({ type: "application/json" }),
    async (req: Request, res: Response) => {
      const stripe = getStripeClient();
      const adminDb = getSupabaseAdmin();
      if (!stripe || !STRIPE_WEBHOOK_SECRET || !adminDb) {
        return res.status(503).json({ error: "Stripe webhook handler not configured." });
      }

      const sig = req.headers["stripe-signature"];
      if (!sig || typeof sig !== "string") {
        return res.status(400).json({ error: "Missing Stripe signature." });
      }

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET);
      } catch (err: any) {
        console.warn("Stripe webhook signature verification failed:", err?.message);
        return res.status(400).json({ error: "Webhook signature verification failed." });
      }

      try {
        if (event.type === "checkout.session.completed") {
          const session = event.data.object as Stripe.Checkout.Session;
          const reference = session.metadata?.reference || session.client_reference_id;
          if (reference && session.payment_status === "paid") {
            const { data: paymentRow } = await adminDb
              .from("payments")
              .select("*")
              .eq("reference", reference)
              .maybeSingle();

            if (paymentRow && paymentRow.status !== "succeeded") {
              const expectedMinor = Math.round(Number(paymentRow.amount) * 100);
              const receivedMinor = Number(session.amount_total || 0);
              if (
                receivedMinor >= expectedMinor &&
                (session.currency || "").toUpperCase() === paymentRow.currency.toUpperCase()
              ) {
                await activateLifetimePremium(adminDb, {
                  userId: paymentRow.user_id,
                  paymentId: paymentRow.id,
                  planId: paymentRow.plan_id || "plan-lifetime-premium",
                  provider: "stripe",
                  providerTransactionId: String(session.payment_intent || session.id),
                  reference: paymentRow.reference,
                  amount: Number(paymentRow.amount),
                  currency: paymentRow.currency,
                });
              }
            }
          }
        } else if (event.type === "checkout.session.expired" || event.type === "payment_intent.payment_failed") {
          const obj = event.data.object as any;
          const reference = obj?.metadata?.reference;
          if (reference) {
            await adminDb
              .from("payments")
              .update({
                status: event.type === "checkout.session.expired" ? "cancelled" : "failed",
                updated_at: new Date().toISOString(),
              })
              .eq("reference", reference)
              .eq("status", "pending");
          }
        }

        return res.json({ received: true });
      } catch (err: any) {
        console.error("Stripe webhook processing error:", err);
        return res.status(500).json({ error: "Webhook processing failed." });
      }
    }
  );

  app.post(
    "/api/payments/webhook/paystack",
    express.raw({ type: "application/json" }),
    async (req: Request, res: Response) => {
      const adminDb = getSupabaseAdmin();
      if (!PAYSTACK_SECRET_KEY || !adminDb) {
        return res.status(503).json({ error: "Paystack webhook handler not configured." });
      }

      const signature = req.headers["x-paystack-signature"];
      if (!signature || typeof signature !== "string") {
        return res.status(400).json({ error: "Missing Paystack signature." });
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
      const expectedHex = crypto.createHmac("sha512", PAYSTACK_SECRET_KEY).update(rawBody).digest("hex");

      const sigBuf = Buffer.from(signature, "utf8");
      const expBuf = Buffer.from(expectedHex, "utf8");
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return res.status(400).json({ error: "Invalid Paystack signature." });
      }

      try {
        const payload = JSON.parse(rawBody.toString("utf8"));
        const eventName = payload?.event;
        const data = payload?.data;
        const reference = data?.reference;

        if (eventName === "charge.success" && reference && data?.status === "success") {
          const { data: paymentRow } = await adminDb
            .from("payments")
            .select("*")
            .eq("reference", reference)
            .maybeSingle();

          if (paymentRow && paymentRow.status !== "succeeded") {
            const expectedMinor = Math.round(Number(paymentRow.amount) * 100);
            const receivedMinor = Number(data.amount || 0);
            if (
              receivedMinor >= expectedMinor &&
              (data.currency || "").toUpperCase() === paymentRow.currency.toUpperCase()
            ) {
              await activateLifetimePremium(adminDb, {
                userId: paymentRow.user_id,
                paymentId: paymentRow.id,
                planId: paymentRow.plan_id || "plan-lifetime-premium",
                provider: "paystack",
                providerTransactionId: String(data.id || reference),
                reference: paymentRow.reference,
                amount: Number(paymentRow.amount),
                currency: paymentRow.currency,
              });
            }
          }
        } else if (eventName === "charge.failed" && reference) {
          await adminDb
            .from("payments")
            .update({ status: "failed", updated_at: new Date().toISOString() })
            .eq("reference", reference)
            .eq("status", "pending");
        }

        return res.json({ received: true });
      } catch (err) {
        console.error("Paystack webhook processing error:", err);
        return res.status(500).json({ error: "Webhook processing failed." });
      }
    }
  );

  // Standard JSON body parsing for application API endpoints
  app.use(express.json());

  // --- Payment Configuration Capability Check (No secrets exposed) ---
  app.get("/api/payments/config", (_req: Request, res: Response) => {
    const stripeReady = Boolean(STRIPE_SECRET_KEY);
    const paystackReady = Boolean(PAYSTACK_SECRET_KEY);
    const defaultProvider = resolveProvider();
    res.json({
      providers: {
        stripe: stripeReady,
        paystack: paystackReady,
      },
      defaultProvider,
      serviceRoleConfigured: Boolean(SUPABASE_SERVICE_ROLE_KEY),
      ready: Boolean(defaultProvider && SUPABASE_SERVICE_ROLE_KEY),
    });
  });

  // --- Create One-Time Lifetime Premium Checkout Session ---
  app.post("/api/payments/create-checkout", async (req: Request, res: Response) => {
    try {
      const user = await authenticateBearerUser(req);
      if (!user) {
        return res.status(401).json({ error: "Please sign in before starting checkout." });
      }

      const adminDb = getSupabaseAdmin();
      if (!adminDb) {
        return res.status(503).json({
          code: "SERVER_SUPABASE_NOT_CONFIGURED",
          error: "Server payment verification requires SUPABASE_SERVICE_ROLE_KEY configured in server environment.",
        });
      }

      const provider = resolveProvider(req.body?.provider);
      if (!provider) {
        return res.status(503).json({
          code: "PROVIDER_NOT_CONFIGURED",
          error: "Payment provider credentials (STRIPE_SECRET_KEY or PAYSTACK_SECRET_KEY) are not configured on the server yet.",
        });
      }

      // Check existing membership so already-Lifetime Premium users are not double-charged
      const { data: existingMembership } = await adminDb
        .from("memberships")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (existingMembership?.tier === "premium" && existingMembership?.status === "active") {
        return res.status(409).json({
          code: "ALREADY_PREMIUM",
          error: "Your account already holds an active Lifetime Premium membership.",
        });
      }

      // Fetch authoritative plan pricing from database (never trust client price)
      const { data: plan, error: planErr } = await adminDb
        .from("membership_plans")
        .select("*")
        .eq("id", "plan-lifetime-premium")
        .eq("active", true)
        .maybeSingle();

      if (planErr || !plan) {
        return res.status(500).json({ error: "Lifetime Premium plan configuration could not be loaded." });
      }

      const amountMajor = Number(plan.price_amount);
      const currency = String(plan.currency || "USD").toUpperCase();
      if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
        return res.status(400).json({ error: "Configured Premium price must be greater than zero." });
      }

      const redirectAfter = sanitizeInternalRedirect(req.body?.redirectAfter);
      const reference = `PTH-${crypto.randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}`;
      const origin = resolveAppOrigin(req);
      const customerEmail = (user.email || "").toLowerCase().trim();

      // Insert pending payment ledger row before creating provider session
      const { data: paymentRow, error: payInsertErr } = await adminDb
        .from("payments")
        .insert({
          user_id: user.id,
          plan_id: plan.id,
          provider,
          reference,
          amount: amountMajor,
          currency,
          status: "pending",
          redirect_after: redirectAfter,
          metadata: {
            email: customerEmail,
            is_lifetime: true,
          },
        })
        .select()
        .single();

      if (payInsertErr || !paymentRow) {
        return res.status(500).json({ error: "Could not initialize payment ledger record." });
      }

      const unitAmountMinor = Math.round(amountMajor * 100);

      if (provider === "stripe") {
        const stripe = getStripeClient()!;
        const session = await stripe.checkout.sessions.create({
          mode: "payment",
          client_reference_id: reference,
          customer_email: customerEmail || undefined,
          line_items: [
            {
              price_data: {
                currency: currency.toLowerCase(),
                unit_amount: unitAmountMinor,
                product_data: {
                  name: `Pathivo ${plan.name}`,
                  description: "One-time lifetime membership access. No recurring charges.",
                },
              },
              quantity: 1,
            },
          ],
          metadata: {
            reference,
            user_id: user.id,
            plan_id: plan.id,
            redirect_after: redirectAfter,
          },
          success_url: `${origin}/upgrade?payment=verify&provider=stripe&reference=${encodeURIComponent(reference)}&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/upgrade?payment=cancelled&provider=stripe&reference=${encodeURIComponent(reference)}`,
        });

        await adminDb
          .from("payments")
          .update({
            provider_transaction_id: session.id,
            updated_at: new Date().toISOString(),
          })
          .eq("id", paymentRow.id);

        return res.json({
          provider: "stripe",
          reference,
          checkoutUrl: session.url,
          sessionId: session.id,
        });
      }

      // Paystack one-time transaction initialization
      const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: customerEmail,
          amount: unitAmountMinor,
          currency,
          reference,
          callback_url: `${origin}/upgrade?payment=verify&provider=paystack&reference=${encodeURIComponent(reference)}`,
          metadata: {
            reference,
            user_id: user.id,
            plan_id: plan.id,
            redirect_after: redirectAfter,
            cancel_action: `${origin}/upgrade?payment=cancelled&provider=paystack&reference=${encodeURIComponent(reference)}`,
          },
        }),
      });

      const paystackJson: any = await paystackRes.json();
      if (!paystackRes.ok || !paystackJson?.status || !paystackJson?.data?.authorization_url) {
        await adminDb
          .from("payments")
          .update({
            status: "failed",
            metadata: { ...paymentRow.metadata, provider_error: paystackJson?.message || "Paystack init failed" },
            updated_at: new Date().toISOString(),
          })
          .eq("id", paymentRow.id);

        return res.status(502).json({
          error: paystackJson?.message || "Could not initialize Paystack checkout session.",
        });
      }

      return res.json({
        provider: "paystack",
        reference,
        checkoutUrl: paystackJson.data.authorization_url,
      });
    } catch (err: any) {
      console.error("Create checkout error:", err);
      return res.status(500).json({ error: err?.message || "Failed to initialize checkout." });
    }
  });

  // --- Server-Side Payment Verification Endpoint ---
  app.post("/api/payments/verify", async (req: Request, res: Response) => {
    try {
      const user = await authenticateBearerUser(req);
      if (!user) {
        return res.status(401).json({ error: "Authentication required." });
      }

      const adminDb = getSupabaseAdmin();
      if (!adminDb) {
        return res.status(503).json({ error: "Server payment verification is not configured." });
      }

      const reference = String(req.body?.reference || "").trim();
      const sessionId = String(req.body?.sessionId || "").trim();
      if (!reference) {
        return res.status(400).json({ error: "Payment reference is required." });
      }

      const { data: paymentRow, error: payErr } = await adminDb
        .from("payments")
        .select("*")
        .eq("reference", reference)
        .eq("user_id", user.id)
        .maybeSingle();

      if (payErr || !paymentRow) {
        return res.status(404).json({ error: "Payment record not found." });
      }

      // Already verified previously -> idempotent return
      if (paymentRow.status === "succeeded") {
        const { data: membership } = await adminDb
          .from("memberships")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle();
        return res.json({
          status: "succeeded",
          payment: paymentRow,
          membership,
          redirectAfter: sanitizeInternalRedirect(paymentRow.redirect_after),
        });
      }

      const expectedMinor = Math.round(Number(paymentRow.amount) * 100);

      if (paymentRow.provider === "stripe") {
        const stripe = getStripeClient();
        if (!stripe) {
          return res.status(503).json({ error: "Stripe secret key is not configured." });
        }

        const lookupId = sessionId || paymentRow.provider_transaction_id;
        if (!lookupId) {
          return res.status(400).json({ error: "Missing Stripe checkout session identifier." });
        }

        const session = await stripe.checkout.sessions.retrieve(lookupId);
        if (session.payment_status === "paid") {
          const receivedMinor = Number(session.amount_total || 0);
          if (
            receivedMinor < expectedMinor ||
            (session.currency || "").toUpperCase() !== paymentRow.currency.toUpperCase()
          ) {
            await adminDb
              .from("payments")
              .update({ status: "failed", updated_at: new Date().toISOString() })
              .eq("id", paymentRow.id);
            return res.status(400).json({ status: "failed", error: "Payment amount or currency mismatch." });
          }

          const membership = await activateLifetimePremium(adminDb, {
            userId: user.id,
            paymentId: paymentRow.id,
            planId: paymentRow.plan_id || "plan-lifetime-premium",
            provider: "stripe",
            providerTransactionId: String(session.payment_intent || session.id),
            reference: paymentRow.reference,
            amount: Number(paymentRow.amount),
            currency: paymentRow.currency,
          });

          return res.json({
            status: "succeeded",
            membership,
            redirectAfter: sanitizeInternalRedirect(paymentRow.redirect_after),
          });
        }

        if (session.status === "expired") {
          await adminDb
            .from("payments")
            .update({ status: "cancelled", updated_at: new Date().toISOString() })
            .eq("id", paymentRow.id);
          return res.json({ status: "cancelled" });
        }

        return res.json({ status: "pending" });
      }

      if (paymentRow.provider === "paystack") {
        if (!PAYSTACK_SECRET_KEY) {
          return res.status(503).json({ error: "Paystack secret key is not configured." });
        }

        const verifyRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` },
          }
        );
        const verifyJson: any = await verifyRes.json();
        const tx = verifyJson?.data;

        if (verifyRes.ok && verifyJson?.status && tx?.status === "success") {
          const receivedMinor = Number(tx.amount || 0);
          if (
            receivedMinor < expectedMinor ||
            (tx.currency || "").toUpperCase() !== paymentRow.currency.toUpperCase()
          ) {
            await adminDb
              .from("payments")
              .update({ status: "failed", updated_at: new Date().toISOString() })
              .eq("id", paymentRow.id);
            return res.status(400).json({ status: "failed", error: "Payment amount or currency mismatch." });
          }

          const membership = await activateLifetimePremium(adminDb, {
            userId: user.id,
            paymentId: paymentRow.id,
            planId: paymentRow.plan_id || "plan-lifetime-premium",
            provider: "paystack",
            providerTransactionId: String(tx.id || reference),
            reference: paymentRow.reference,
            amount: Number(paymentRow.amount),
            currency: paymentRow.currency,
          });

          return res.json({
            status: "succeeded",
            membership,
            redirectAfter: sanitizeInternalRedirect(paymentRow.redirect_after),
          });
        }

        if (tx?.status === "failed") {
          await adminDb
            .from("payments")
            .update({ status: "failed", updated_at: new Date().toISOString() })
            .eq("id", paymentRow.id);
          return res.json({ status: "failed", error: tx?.gateway_response || "Payment failed." });
        }

        if (tx?.status === "abandoned") {
          await adminDb
            .from("payments")
            .update({ status: "cancelled", updated_at: new Date().toISOString() })
            .eq("id", paymentRow.id);
          return res.json({ status: "cancelled" });
        }

        return res.json({ status: "pending" });
      }

      return res.status(400).json({ error: "Unsupported payment provider." });
    } catch (err: any) {
      console.error("Verify payment error:", err);
      return res.status(500).json({ error: err?.message || "Payment verification failed." });
    }
  });

  // --- Mark Abandoned/Cancelled Pending Checkout Safely ---
  app.post("/api/payments/cancel", async (req: Request, res: Response) => {
    try {
      const user = await authenticateBearerUser(req);
      if (!user) {
        return res.status(401).json({ error: "Authentication required." });
      }

      const adminDb = getSupabaseAdmin();
      const reference = String(req.body?.reference || "").trim();
      if (!adminDb || !reference) {
        return res.json({ ok: true });
      }

      await adminDb
        .from("payments")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("reference", reference)
        .eq("user_id", user.id)
        .eq("status", "pending");

      return res.json({ ok: true, status: "cancelled" });
    } catch {
      return res.json({ ok: true });
    }
  });

  // --- Frontend Vite Middleware (Dev) or Static Dist Serving (Prod) ---
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir, { extensions: ["html"] }));
    app.get("/{*path}", (req: Request, res: Response) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "API route not found." });
      }
      const routeSubdirIndex = path.join(distDir, req.path.replace(/^\/+/, ""), "index.html");
      if (fs.existsSync(routeSubdirIndex)) {
        return res.sendFile(routeSubdirIndex);
      }
      return res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Pathivo server listening on http://0.0.0.0:${PORT} (${isProduction ? "production" : "development"})`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
