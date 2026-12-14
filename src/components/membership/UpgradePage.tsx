import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Lock,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Clock,
} from "lucide-react";
import { AuthUser } from "../../lib/auth";
import { useMembership } from "../../hooks/useMembership";
import { usePageMeta } from "../../hooks/usePageMeta";
import {
  formatCurrencyAmount,
  fetchPaymentGatewayConfig,
  fetchUserPayments,
  createLifetimeCheckoutSession,
  verifyCheckoutPayment,
  cancelPendingPayment,
  consumeIntendedDestination,
  peekIntendedDestination,
  saveIntendedDestination,
  PaymentGatewayCapabilities,
  PaymentRecord,
} from "../../lib/membership";
import VitraPricing, { getCurrencySymbol, VitraPlan } from "../ui/vitra-glass-pricing";

interface PremiumLockCardProps {
  title: string;
  description: string;
  intendedPath?: string;
  ctaLabel?: string;
  compact?: boolean;
}

export const PremiumLockCard: React.FC<PremiumLockCardProps> = ({
  title,
  description,
  intendedPath,
  ctaLabel = "Unlock Lifetime Premium",
  compact = false,
}) => {
  const { premiumPlan, redirectToUpgrade } = useMembership();
  const formattedPrice = formatCurrencyAmount(premiumPlan.priceAmount, premiumPlan.currency);

  return (
    <div
      className={`rounded-3xl bg-[#09090B]/95 backdrop-blur-xl text-white border border-[#D4F636]/35 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85),0_0_50px_-22px_rgba(212,246,54,0.22)] relative overflow-hidden ${
        compact ? "p-5 sm:p-6" : "p-6 sm:p-10"
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-[#D4F636]/15 blur-3xl"
      />
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D4F636]">
            <Lock className="w-3.5 h-3.5" />
            <span>Lifetime Premium</span>
          </div>
          <h3 className={`${compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl"} font-extrabold tracking-tight text-white`}>
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{description}</p>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
          <div className="text-left md:text-right">
            <div className="text-2xl font-black text-white tabular-nums">
              {formattedPrice}
              <span className="text-xs font-semibold text-[#D4F636] ml-1.5">one-time</span>
            </div>
            <p className="text-[11px] text-zinc-400">Lifetime access &middot; No subscription</p>
          </div>

          <button
            type="button"
            onClick={() => redirectToUpgrade(intendedPath)}
            className="px-6 py-3 rounded-full bg-[#D4F636] hover:bg-[#c2e42b] text-black font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface UpgradePageProps {
  currentUser: AuthUser | null;
}

export const UpgradePage: React.FC<UpgradePageProps> = ({ currentUser }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    isPremium,
    isLifetime,
    freePlan,
    premiumPlan,
    refreshMembership,
  } = useMembership();

  usePageMeta(
    "Upgrade to Lifetime Premium | Pathivo",
    "Unlock full Pathivo curriculum materials, community access, learning resources, and creator opportunities with a single one-time lifetime payment.",
    { noIndex: true }
  );

  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayCapabilities | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<"stripe" | "paystack" | undefined>(undefined);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [paymentState, setPaymentState] = useState<
    "idle" | "verifying" | "succeeded" | "pending" | "failed" | "cancelled"
  >("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const [verifiedRedirectTarget, setVerifiedRedirectTarget] = useState<string | null>(null);
  const [recentPayments, setRecentPayments] = useState<PaymentRecord[]>([]);

  const intendedDestination = peekIntendedDestination() || "/dashboard";

  useEffect(() => {
    fetchPaymentGatewayConfig().then((cfg) => {
      setGatewayConfig(cfg);
      if (cfg.defaultProvider) {
        setSelectedProvider(cfg.defaultProvider);
      }
    });
  }, []);

  useEffect(() => {
    if (currentUser?.id) {
      fetchUserPayments(currentUser.id).then(setRecentPayments);
    }
  }, [currentUser?.id, paymentState]);

  // Handle return from payment provider (?payment=verify|cancelled&reference=...)
  useEffect(() => {
    const paymentQuery = searchParams.get("payment");
    const reference = searchParams.get("reference") || searchParams.get("trxref") || "";
    const sessionId = searchParams.get("session_id") || "";

    if (!paymentQuery || !reference || !currentUser) return;

    if (paymentQuery === "cancelled") {
      setPaymentState("cancelled");
      setStatusMessage("Payment was cancelled before completion. Your account remains on Free Starter.");
      cancelPendingPayment(reference);
      setSearchParams({}, { replace: true });
      return;
    }

    if (paymentQuery === "verify") {
      setPaymentState("verifying");
      setStatusMessage("Verifying your one-time payment with the payment provider...");

      verifyCheckoutPayment({ reference, sessionId })
        .then(async (res) => {
          if (res.status === "succeeded") {
            await refreshMembership();
            const target = res.redirectAfter || consumeIntendedDestination() || "/dashboard";
            setVerifiedRedirectTarget(target);
            setPaymentState("succeeded");
            setStatusMessage("Lifetime Premium activated! Redirecting you back to your workspace...");
            setSearchParams({}, { replace: true });
            setTimeout(() => {
              navigate(target, { replace: true });
            }, 1400);
          } else if (res.status === "cancelled") {
            setPaymentState("cancelled");
            setStatusMessage("Checkout was cancelled or expired. You remain on Free Starter.");
            setSearchParams({}, { replace: true });
          } else if (res.status === "failed") {
            setPaymentState("failed");
            setStatusMessage(res.error || "Payment could not be completed. Please retry.");
            setSearchParams({}, { replace: true });
          } else {
            setPaymentState("pending");
            setStatusMessage("Your payment is still pending confirmation. You can check status again shortly.");
          }
        })
        .catch((err: any) => {
          setPaymentState("failed");
          setStatusMessage(err?.message || "Verification failed. Please retry or contact support.");
        });
    }
  }, [searchParams, currentUser, refreshMembership, navigate, setSearchParams]);

  const handleStartUpgrade = useCallback(async () => {
    if (!currentUser) {
      saveIntendedDestination("/upgrade");
      navigate("/signup");
      return;
    }

    if (isPremium) {
      navigate(intendedDestination);
      return;
    }

    setCheckoutLoading(true);
    setStatusMessage("");
    if (paymentState === "failed" || paymentState === "cancelled") {
      setPaymentState("idle");
    }

    try {
      const result = await createLifetimeCheckoutSession({
        provider: selectedProvider,
        redirectAfter: intendedDestination,
      });
      window.location.assign(result.checkoutUrl);
    } catch (err: any) {
      setPaymentState("failed");
      setStatusMessage(err?.message || "Could not launch payment checkout.");
      setCheckoutLoading(false);
    }
  }, [currentUser, intendedDestination, isPremium, navigate, paymentState, selectedProvider]);

  const handleRetryVerifyPending = async () => {
    const pending = recentPayments.find((p) => p.status === "pending");
    if (!pending) return;
    setPaymentState("verifying");
    try {
      const res = await verifyCheckoutPayment({
        reference: pending.reference,
        sessionId: pending.providerTransactionId || undefined,
      });
      if (res.status === "succeeded") {
        await refreshMembership();
        const target = res.redirectAfter || consumeIntendedDestination() || "/dashboard";
        setVerifiedRedirectTarget(target);
        setPaymentState("succeeded");
        setStatusMessage("Lifetime Premium verified and active!");
      } else if (res.status === "failed") {
        setPaymentState("failed");
        setStatusMessage(res.error || "Payment failed. Please start a fresh checkout.");
      } else if (res.status === "cancelled") {
        setPaymentState("cancelled");
        setStatusMessage("Checkout cancelled.");
      } else {
        setPaymentState("pending");
        setStatusMessage("Payment is still pending with the payment provider.");
      }
    } catch (err: any) {
      setPaymentState("failed");
      setStatusMessage(err?.message || "Could not verify payment.");
    }
  };

  const currencySymbol = getCurrencySymbol(premiumPlan.currency);
  const bothProvidersAvailable =
    Boolean(gatewayConfig?.providers.stripe) && Boolean(gatewayConfig?.providers.paystack);

  const vitraPlans: VitraPlan[] = useMemo(
    () => [
      {
        id: freePlan.id,
        name: freePlan.name,
        price: 0,
        metaLabel: "Free forever · No card required",
        tagline: freePlan.tagline,
        featuresLabel: "Includes:",
        features: freePlan.features,
        popular: false,
        ctaLabel: currentUser
          ? isPremium
            ? "Included with Account"
            : "Continue on Free Plan"
          : "Get Started Free",
      },
      {
        id: premiumPlan.id,
        name: premiumPlan.name,
        price: premiumPlan.priceAmount,
        metaLabel: "One-time payment · Lifetime access",
        tagline: premiumPlan.tagline,
        featuresLabel: "Everything in Free, Plus:",
        features: premiumPlan.features,
        popular: true,
        badgeText: "LIFETIME ACCESS",
        isLifetime: true,
        isCurrentActive: isPremium,
        loading: checkoutLoading,
        loadingLabel: "Opening Secure Checkout...",
        disabled: paymentState === "verifying",
        ctaLabel: isPremium
          ? isLifetime
            ? "Lifetime Active — Continue"
            : "Admin Access Active"
          : "Unlock Lifetime Premium",
      },
    ],
    [
      freePlan,
      premiumPlan,
      currentUser,
      isPremium,
      isLifetime,
      checkoutLoading,
      paymentState,
    ]
  );

  const handlePlanSelect = useCallback(
    (plan: VitraPlan) => {
      if (plan.id === freePlan.id) {
        navigate(currentUser ? "/dashboard" : "/signup");
        return;
      }
      handleStartUpgrade();
    },
    [freePlan.id, currentUser, navigate, handleStartUpgrade]
  );

  const headerContent = (
    <div className="space-y-8">
      {/* Centered Headline & Subtitle */}
      <header className="text-center space-y-3 max-w-2xl mx-auto">
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
          {isPremium ? "Your Lifetime Membership Is Active" : "Unlock Full Pathivo Access"}
        </h1>
        <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
          One simple one-time payment for lifetime access. No monthly fees, no renewals, and no hidden subscriptions.
        </p>
      </header>

      {/* Verification / Failure / Pending / Cancelled Feedback Banners */}
      {paymentState !== "idle" && (
        <div
          className={`max-w-3xl mx-auto rounded-2xl p-4 sm:p-5 border backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            paymentState === "succeeded"
              ? "bg-emerald-950/65 border-emerald-500/45 text-emerald-100"
              : paymentState === "verifying" || paymentState === "pending"
              ? "bg-black/60 border-[#D4F636]/45 text-zinc-100"
              : paymentState === "cancelled"
              ? "bg-black/60 border-white/20 text-zinc-200"
              : "bg-rose-950/65 border-rose-500/45 text-rose-100"
          }`}
        >
          <div className="flex items-start gap-3">
            {paymentState === "verifying" && <Loader2 className="w-5 h-5 text-[#D4F636] animate-spin shrink-0 mt-0.5" />}
            {paymentState === "succeeded" && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />}
            {paymentState === "pending" && <Clock className="w-5 h-5 text-[#D4F636] shrink-0 mt-0.5" />}
            {(paymentState === "failed" || paymentState === "cancelled") && (
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="text-sm font-bold">{statusMessage}</p>
              {paymentState === "pending" && (
                <p className="text-xs text-zinc-400">
                  Your account remains on Free Starter until provider verification completes.
                </p>
              )}
            </div>
          </div>

          {paymentState === "succeeded" && verifiedRedirectTarget && (
            <button
              type="button"
              onClick={() => navigate(verifiedRedirectTarget, { replace: true })}
              className="px-4 py-2 rounded-full bg-[#D4F636] text-black font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Continue &rarr;
            </button>
          )}

          {paymentState === "pending" && (
            <button
              type="button"
              onClick={handleRetryVerifyPending}
              className="px-4 py-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check Status</span>
            </button>
          )}

          {paymentState === "failed" && (
            <button
              type="button"
              onClick={handleStartUpgrade}
              disabled={checkoutLoading}
              className="px-4 py-2 rounded-full bg-[#D4F636] hover:bg-[#c2e42b] text-black font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Retry Payment
            </button>
          )}
        </div>
      )}
    </div>
  );

  const controlsContent =
    bothProvidersAvailable && !isPremium ? (
      <div
        role="group"
        aria-label="Choose payment method"
        className="inline-flex items-center gap-1.5 p-1.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/15"
      >
        <button
          type="button"
          onClick={() => setSelectedProvider("stripe")}
          className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
            selectedProvider === "stripe"
              ? "bg-[#D4F636] text-black"
              : "text-zinc-300 hover:text-white"
          }`}
        >
          Card / Stripe
        </button>
        <button
          type="button"
          onClick={() => setSelectedProvider("paystack")}
          className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
            selectedProvider === "paystack"
              ? "bg-[#D4F636] text-black"
              : "text-zinc-300 hover:text-white"
          }`}
        >
          Paystack / MoMo
        </button>
      </div>
    ) : null;

  const footerContent =
    currentUser && recentPayments.length > 0 ? (
      <div className="pt-2">
        {/* Learner Payment History (Own records via RLS) */}
        <section className="max-w-[906px] mx-auto rounded-2xl bg-black/50 backdrop-blur-xl border border-white/15 p-5 sm:p-6 space-y-3">
          <h2 className="text-sm font-bold text-white">Your Payment Records</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 text-zinc-400">
                  <th className="py-2 pr-4 font-semibold">Reference</th>
                  <th className="py-2 px-4 font-semibold">Amount</th>
                  <th className="py-2 px-4 font-semibold">Provider</th>
                  <th className="py-2 px-4 font-semibold">Status</th>
                  <th className="py-2 pl-4 text-right font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 tabular-nums">
                {recentPayments.map((pay) => (
                  <tr key={pay.id} className="text-zinc-200">
                    <td className="py-2.5 pr-4 font-mono text-white">{pay.reference}</td>
                    <td className="py-2.5 px-4 font-bold text-white">
                      {formatCurrencyAmount(pay.amount, pay.currency)}
                    </td>
                    <td className="py-2.5 px-4 capitalize">{pay.provider}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`font-semibold capitalize ${
                          pay.status === "succeeded"
                            ? "text-[#D4F636]"
                            : pay.status === "pending"
                            ? "text-amber-300"
                            : "text-rose-400"
                        }`}
                      >
                        {pay.status}
                      </span>
                    </td>
                    <td className="py-2.5 pl-4 text-right text-zinc-400">
                      {new Date(pay.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    ) : null;

  return (
    <VitraPricing
      plans={vitraPlans}
      currencySymbol={currencySymbol}
      tilt={9}
      water={false}
      onSelect={handlePlanSelect}
      headerContent={headerContent}
      controlsContent={controlsContent}
      footerContent={footerContent}
    />
  );
};
