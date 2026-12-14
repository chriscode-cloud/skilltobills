import { supabase, isSupabaseConfigured, verifyCallerIsAdmin } from "./supabase";
import { AuthUser, isUserAdmin } from "./auth";

export type MembershipTier = "free" | "premium";
export type MembershipStatus = "active" | "revoked";
export type PaymentStatus = "pending" | "succeeded" | "failed" | "cancelled";

export interface MembershipPlan {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  priceAmount: number;
  currency: string;
  isLifetime: boolean;
  active: boolean;
  specialOfferText: string | null;
  features: string[];
  updatedAt?: string;
}

export interface UserMembership {
  id?: string;
  userId: string;
  planId: string;
  tier: MembershipTier;
  status: MembershipStatus;
  isLifetime: boolean;
  activatedAt: string | null;
  activatedByPaymentId?: string | null;
  notes?: string | null;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  planId: string | null;
  provider: "stripe" | "paystack" | "admin_manual";
  reference: string;
  providerTransactionId?: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  redirectAfter?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
}

export interface TrackAccessRule {
  trackSlug: string;
  accessTier: MembershipTier;
  freeLessonLimit: number;
}

export interface LessonAccessRule {
  lessonId: string;
  trackSlug: string;
  materialsTier: MembershipTier;
  quizTier: MembershipTier;
  isFreePreview: boolean;
}

export interface ResourceItem {
  id: string;
  title: string;
  description: string;
  category: string;
  resourceType: "template" | "prompt_pack" | "toolkit" | "guide";
  url: string | null;
  trackSlug?: string | null;
  accessTier: MembershipTier;
}

export interface OpportunityItem {
  id: string;
  title: string;
  company: string;
  category: "bounty" | "retainer" | "sponsorship" | "collaboration";
  compensation: string;
  location: string;
  description: string;
  applyUrl: string | null;
  accessTier: MembershipTier;
}

export interface CommunityAccessPayload {
  hasAccess: boolean;
  communityName: string;
  welcomeMessage?: string;
  inviteUrl: string | null;
  channels: { name: string; topic: string }[];
}

export interface PaymentGatewayCapabilities {
  providers: { stripe: boolean; paystack: boolean };
  defaultProvider: "stripe" | "paystack" | null;
  serviceRoleConfigured: boolean;
  ready: boolean;
}

export const EVENT_MEMBERSHIP_UPDATED = "pathivo_membership_updated";

const REDIRECT_SESSION_KEY = "pathivo_redirect";
const REDIRECT_LOCAL_KEY = "pathivo_target_after_auth";

export const DEFAULT_FREE_PLAN: MembershipPlan = {
  id: "plan-free",
  slug: "free",
  name: "Free Starter",
  tagline: "For exploring creator workflows and foundational lessons.",
  priceAmount: 0,
  currency: "USD",
  isLifetime: false,
  active: true,
  specialOfferText: null,
  features: [
    "Access to starter curated tracks and lessons",
    "Embedded YouTube video playback across lessons",
    "Starter lesson notes and progress tracking",
    "Cross-device learning progress sync",
  ],
};

export const DEFAULT_PREMIUM_PLAN: MembershipPlan = {
  id: "plan-lifetime-premium",
  slug: "premium-lifetime",
  name: "Lifetime Premium",
  tagline: "One-time payment. Full academy library, community, and opportunities forever.",
  priceAmount: 29,
  currency: "USD",
  isLifetime: true,
  active: true,
  specialOfferText: "Pay once, keep Lifetime Premium forever — no recurring subscriptions",
  features: [
    "Full curated curriculum notes, prompts, and templates",
    "Interactive lesson quizzes & completion roadmaps",
    "Private Pathivo Creator Community access",
    "Full Creator Learning Resources & prompt packs",
    "Curated Creator Opportunities & brand briefs",
    "All future Lifetime Premium feature releases",
  ],
};

export const DEFAULT_TRACK_RULES: Record<string, TrackAccessRule> = {
  "ai-virtual-influencers": { trackSlug: "ai-virtual-influencers", accessTier: "free", freeLessonLimit: 3 },
  "youtube-automation": { trackSlug: "youtube-automation", accessTier: "premium", freeLessonLimit: 1 },
  "content-clipping": { trackSlug: "content-clipping", accessTier: "premium", freeLessonLimit: 1 },
  "live-streaming": { trackSlug: "live-streaming", accessTier: "premium", freeLessonLimit: 1 },
};

// Public non-secret preview metadata shown to Free users so they understand what Premium unlocks
export const LOCKED_RESOURCES_PREVIEW: ResourceItem[] = [
  {
    id: "res-character-board-template",
    title: "Canva 1920x1080 Multi-Angle Character Board Template",
    description: "Ready-to-duplicate layout for organizing front, side, and 3/4 reference sheets to lock facial geometry.",
    category: "Character Design",
    resourceType: "template",
    url: null,
    trackSlug: "ai-virtual-influencers",
    accessTier: "premium",
  },
  {
    id: "res-prompt-vault-2026",
    title: "Photorealistic AI Influencer Prompt & Scene Swap Vault",
    description: "25 structured lighting, camera-lens, and dual-reference scene swap prompt blueprints for Claude & Flow.",
    category: "Prompt Engineering",
    resourceType: "prompt_pack",
    url: null,
    trackSlug: "ai-virtual-influencers",
    accessTier: "premium",
  },
  {
    id: "res-ugc-brand-pitch-kit",
    title: "UGC Brand Outreach & Rate Card Kit",
    description: "Inbound deal filtering checklist, 15-20% retainer rate sheet structure, and cold brand email scripts.",
    category: "Monetization",
    resourceType: "toolkit",
    url: null,
    trackSlug: "ai-virtual-influencers",
    accessTier: "premium",
  },
  {
    id: "res-youtube-high-rpm-matrix",
    title: "High-RPM Faceless Niche & Retention Script Matrix",
    description: "Curated breakdown of finance, AI, and documentary CPM benchmarks paired with hook retention outlines.",
    category: "YouTube Automation",
    resourceType: "toolkit",
    url: null,
    trackSlug: "youtube-automation",
    accessTier: "premium",
  },
];

export const LOCKED_OPPORTUNITIES_PREVIEW: OpportunityItem[] = [
  {
    id: "opp-ai-ugc-retainer",
    title: "AI Product Reel & Lifestyle Ad Creator",
    company: "Direct-to-Consumer Skincare Partner",
    category: "retainer",
    compensation: "$600 – $1,200 / campaign",
    location: "Remote (Global)",
    description: "Produce 8 vertical AI-assisted UGC reels showcasing seasonal skincare routines with consistent brand aesthetic.",
    applyUrl: null,
    accessTier: "premium",
  },
  {
    id: "opp-podcast-clip-retainer",
    title: "Weekly Long-Form Podcast Short-Form Clipper",
    company: "Founder Stories Network",
    category: "retainer",
    compensation: "$500 / month + view bonus",
    location: "Remote (US / EU / Global)",
    description: "Cut 15 vertical TikTok, Reels, and Shorts weekly with dynamic retention pacing and clean typographic captions.",
    applyUrl: null,
    accessTier: "premium",
  },
  {
    id: "opp-faceless-script-partner",
    title: "Documentary Script & Retention Editor Collaboration",
    company: "Horizon Media Labs",
    category: "bounty",
    compensation: "$180 per 10-min video",
    location: "Remote (Global)",
    description: "Collaborate on high-retention faceless YouTube documentary packages covering emerging AI hardware and creator business.",
    applyUrl: null,
    accessTier: "premium",
  },
];

export function formatCurrencyAmount(amount: number, currency: string = "USD"): string {
  const safeCurrency = (currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: safeCurrency,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${safeCurrency} ${amount.toFixed(2)}`;
  }
}

export function sanitizeInternalPath(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }
  if (trimmed.startsWith("/login") || trimmed.startsWith("/signup") || trimmed.startsWith("/onboarding")) {
    return null;
  }
  return trimmed;
}

export function saveIntendedDestination(path: string | null | undefined): void {
  const safe = sanitizeInternalPath(path);
  if (!safe) return;
  try {
    sessionStorage.setItem(REDIRECT_SESSION_KEY, safe);
    localStorage.setItem(REDIRECT_LOCAL_KEY, safe);
  } catch {
    // ignore
  }
}

export function peekIntendedDestination(): string | null {
  try {
    const sess = sanitizeInternalPath(sessionStorage.getItem(REDIRECT_SESSION_KEY));
    if (sess) return sess;
    const loc = sanitizeInternalPath(localStorage.getItem(REDIRECT_LOCAL_KEY));
    if (loc) return loc;
  } catch {
    // ignore
  }
  return null;
}

export function consumeIntendedDestination(): string | null {
  const target = peekIntendedDestination();
  try {
    sessionStorage.removeItem(REDIRECT_SESSION_KEY);
    sessionStorage.removeItem("skill2bills_redirect");
    localStorage.removeItem(REDIRECT_LOCAL_KEY);
    localStorage.removeItem("skill2bills_target_after_auth");
  } catch {
    // ignore
  }
  return target;
}

export async function fetchMembershipPlans(): Promise<MembershipPlan[]> {
  if (!isSupabaseConfigured || !supabase) {
    return [DEFAULT_FREE_PLAN, DEFAULT_PREMIUM_PLAN];
  }
  try {
    const { data, error } = await supabase
      .from("membership_plans")
      .select("*")
      .eq("active", true)
      .order("price_amount", { ascending: true });

    if (error || !data || data.length === 0) {
      return [DEFAULT_FREE_PLAN, DEFAULT_PREMIUM_PLAN];
    }

    return data.map((row: any) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      tagline: row.tagline || "",
      priceAmount: Number(row.price_amount ?? 0),
      currency: String(row.currency || "USD").toUpperCase(),
      isLifetime: Boolean(row.is_lifetime),
      active: Boolean(row.active),
      specialOfferText: row.special_offer_text || null,
      features: Array.isArray(row.features_json) ? row.features_json : [],
      updatedAt: row.updated_at,
    }));
  } catch {
    return [DEFAULT_FREE_PLAN, DEFAULT_PREMIUM_PLAN];
  }
}

export async function fetchUserMembership(user: AuthUser | null): Promise<UserMembership | null> {
  if (!user) return null;

  const freeDefault: UserMembership = {
    userId: user.id,
    planId: "plan-free",
    tier: "free",
    status: "active",
    isLifetime: false,
    activatedAt: null,
  };

  if (!isSupabaseConfigured || !supabase) {
    return freeDefault;
  }

  try {
    const { data, error } = await supabase
      .from("memberships")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!error && data) {
      return {
        id: data.id,
        userId: data.user_id,
        planId: data.plan_id || "plan-free",
        tier: data.tier === "premium" && data.status === "active" ? "premium" : "free",
        status: data.status === "revoked" ? "revoked" : "active",
        isLifetime: Boolean(data.is_lifetime) && data.tier === "premium" && data.status === "active",
        activatedAt: data.activated_at || null,
        activatedByPaymentId: data.activated_by_payment_id || null,
        notes: data.notes || null,
      };
    }

    // Safely ensure a Free membership row exists via server RPC (never elevates to Premium)
    const { data: ensured } = await supabase.rpc("ensure_free_membership");
    if (ensured) {
      return {
        id: ensured.id,
        userId: ensured.user_id,
        planId: ensured.plan_id || "plan-free",
        tier: ensured.tier === "premium" && ensured.status === "active" ? "premium" : "free",
        status: ensured.status === "revoked" ? "revoked" : "active",
        isLifetime: Boolean(ensured.is_lifetime),
        activatedAt: ensured.activated_at || null,
      };
    }
  } catch {
    // Fail closed to Free on connectivity errors
  }

  return freeDefault;
}

export async function fetchTrackAccessRules(): Promise<Record<string, TrackAccessRule>> {
  if (!isSupabaseConfigured || !supabase) return DEFAULT_TRACK_RULES;
  try {
    const { data, error } = await supabase.from("track_access_rules").select("*");
    if (error || !data || data.length === 0) return DEFAULT_TRACK_RULES;
    const map: Record<string, TrackAccessRule> = { ...DEFAULT_TRACK_RULES };
    data.forEach((r: any) => {
      map[r.track_slug] = {
        trackSlug: r.track_slug,
        accessTier: r.access_tier === "premium" ? "premium" : "free",
        freeLessonLimit: typeof r.free_lesson_limit === "number" ? r.free_lesson_limit : 3,
      };
    });
    return map;
  } catch {
    return DEFAULT_TRACK_RULES;
  }
}

export async function fetchLessonAccessRules(): Promise<Record<string, LessonAccessRule>> {
  if (!isSupabaseConfigured || !supabase) return {};
  try {
    const { data, error } = await supabase.from("lesson_access_rules").select("*");
    if (error || !data) return {};
    const map: Record<string, LessonAccessRule> = {};
    data.forEach((r: any) => {
      map[r.lesson_id] = {
        lessonId: r.lesson_id,
        trackSlug: r.track_slug,
        materialsTier: r.materials_tier === "free" ? "free" : "premium",
        quizTier: r.quiz_tier === "free" ? "free" : "premium",
        isFreePreview: Boolean(r.is_free_preview),
      };
    });
    return map;
  } catch {
    return {};
  }
}

export async function fetchCommunityAccess(isPremiumUser: boolean): Promise<CommunityAccessPayload> {
  const lockedFallback: CommunityAccessPayload = {
    hasAccess: false,
    communityName: "Pathivo Private Creator Community",
    inviteUrl: null,
    channels: [],
  };

  if (!isSupabaseConfigured || !supabase) {
    return lockedFallback;
  }

  try {
    const { data, error } = await supabase.rpc("get_community_access");
    if (!error && data) {
      return {
        hasAccess: Boolean(data.has_access),
        communityName: data.community_name || "Pathivo Private Creator Community",
        welcomeMessage: data.welcome_message || "",
        inviteUrl: data.has_access ? data.invite_url || null : null,
        channels: Array.isArray(data.channels) ? data.channels : [],
      };
    }
  } catch {
    // ignore
  }

  // Never leak invite URL if not verified premium
  return {
    ...lockedFallback,
    hasAccess: isPremiumUser,
  };
}

export async function fetchPermittedResources(): Promise<ResourceItem[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    const { data, error } = await supabase
      .from("resources")
      .select("*")
      .eq("is_published", true)
      .order("access_tier", { ascending: true })
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data.map((r: any) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      resourceType: r.resource_type,
      url: r.url,
      trackSlug: r.track_slug,
      accessTier: r.access_tier === "free" ? "free" : "premium",
    }));
  } catch {
    return [];
  }
}

export async function fetchPermittedOpportunities(): Promise<OpportunityItem[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    const { data, error } = await supabase
      .from("opportunities")
      .select("*")
      .eq("is_published", true)
      .order("access_tier", { ascending: true })
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data.map((o: any) => ({
      id: o.id,
      title: o.title,
      company: o.company,
      category: o.category,
      compensation: o.compensation,
      location: o.location,
      description: o.description,
      applyUrl: o.apply_url,
      accessTier: o.access_tier === "free" ? "free" : "premium",
    }));
  } catch {
    return [];
  }
}

export async function fetchUserPayments(userId: string): Promise<PaymentRecord[]> {
  if (!isSupabaseConfigured || !supabase || !userId) return [];
  try {
    const { data, error } = await supabase
      .from("payments")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data.map((p: any) => ({
      id: p.id,
      userId: p.user_id,
      planId: p.plan_id,
      provider: p.provider,
      reference: p.reference,
      providerTransactionId: p.provider_transaction_id,
      amount: Number(p.amount ?? 0),
      currency: String(p.currency || "USD").toUpperCase(),
      status: p.status,
      redirectAfter: p.redirect_after,
      verifiedAt: p.verified_at,
      createdAt: p.created_at,
    }));
  } catch {
    return [];
  }
}

async function getAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function fetchPaymentGatewayConfig(): Promise<PaymentGatewayCapabilities> {
  try {
    const res = await fetch("/api/payments/config");
    if (!res.ok) throw new Error("Failed");
    return await res.json();
  } catch {
    return {
      providers: { stripe: false, paystack: false },
      defaultProvider: null,
      serviceRoleConfigured: false,
      ready: false,
    };
  }
}

export async function createLifetimeCheckoutSession(params?: {
  provider?: "stripe" | "paystack";
  redirectAfter?: string;
}): Promise<{ checkoutUrl: string; reference: string; provider: string }> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error("Please sign in to upgrade your membership.");
  }

  const res = await fetch("/api/payments/create-checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      provider: params?.provider,
      redirectAfter: params?.redirectAfter || "/dashboard",
    }),
  });

  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload?.error || "Could not start payment checkout.");
  }
  return payload;
}

export async function verifyCheckoutPayment(params: {
  reference: string;
  sessionId?: string;
}): Promise<{
  status: PaymentStatus;
  redirectAfter?: string;
  error?: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error("Please sign in to verify your payment.");
  }

  const res = await fetch("/api/payments/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  const payload = await res.json();
  if (!res.ok && !payload?.status) {
    throw new Error(payload?.error || "Payment verification failed.");
  }
  return payload;
}

export async function cancelPendingPayment(reference: string): Promise<void> {
  try {
    const token = await getAccessToken();
    if (!token || !reference) return;
    await fetch("/api/payments/cancel", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reference }),
    });
  } catch {
    // ignore
  }
}

// --- Admin Management Operations (Guarded by verifyCallerIsAdmin + Supabase RLS/RPCs) ---

export interface AdminMembershipRow {
  userId: string;
  email: string;
  name: string;
  role: string;
  tier: MembershipTier;
  status: MembershipStatus;
  isLifetime: boolean;
  activatedAt: string | null;
  updatedAt: string;
}

export async function adminGetAllMemberships(): Promise<AdminMembershipRow[]> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin || !isSupabaseConfigured || !supabase) return [];

  try {
    const { data, error } = await supabase.rpc("admin_get_memberships");
    if (!error && Array.isArray(data)) {
      return data.map((row: any) => ({
        userId: row.user_id,
        email: row.email,
        name: row.name,
        role: row.role,
        tier: row.tier === "premium" ? "premium" : "free",
        status: row.status === "revoked" ? "revoked" : "active",
        isLifetime: Boolean(row.is_lifetime),
        activatedAt: row.activated_at,
        updatedAt: row.updated_at,
      }));
    }
  } catch {
    // fallback if RPC not installed yet
  }
  return [];
}

export async function adminGetAllPayments(): Promise<PaymentRecord[]> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin || !isSupabaseConfigured || !supabase) return [];

  try {
    const { data, error } = await supabase
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data.map((p: any) => ({
      id: p.id,
      userId: p.user_id,
      userEmail: p.metadata?.email || undefined,
      planId: p.plan_id,
      provider: p.provider,
      reference: p.reference,
      providerTransactionId: p.provider_transaction_id,
      amount: Number(p.amount ?? 0),
      currency: String(p.currency || "USD").toUpperCase(),
      status: p.status,
      redirectAfter: p.redirect_after,
      verifiedAt: p.verified_at,
      createdAt: p.created_at,
    }));
  } catch {
    return [];
  }
}

export async function adminSetUserMembership(
  targetUserId: string,
  newTier: MembershipTier,
  note?: string
): Promise<void> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin || !isSupabaseConfigured || !supabase) {
    throw new Error("Unauthorized: Administrator access required.");
  }

  const { error } = await supabase.rpc("admin_set_user_membership", {
    target_user_id: targetUserId,
    new_tier: newTier,
    note: note || `Admin updated membership to ${newTier}`,
  });

  if (error) {
    throw new Error(error.message || "Failed to update membership.");
  }

  window.dispatchEvent(new Event(EVENT_MEMBERSHIP_UPDATED));
}

export async function adminUpdatePremiumPlan(input: {
  priceAmount: number;
  currency: string;
  specialOfferText?: string;
}): Promise<void> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin || !isSupabaseConfigured || !supabase) {
    throw new Error("Unauthorized: Administrator access required.");
  }

  if (!Number.isFinite(input.priceAmount) || input.priceAmount <= 0) {
    throw new Error("Price must be greater than zero.");
  }

  const { error } = await supabase
    .from("membership_plans")
    .update({
      price_amount: Number(input.priceAmount.toFixed(2)),
      currency: input.currency.trim().toUpperCase(),
      special_offer_text: input.specialOfferText?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", "plan-lifetime-premium");

  if (error) {
    throw new Error(error.message || "Failed to update Lifetime Premium pricing.");
  }

  window.dispatchEvent(new Event(EVENT_MEMBERSHIP_UPDATED));
}

export async function adminUpdateTrackAccessRule(
  trackSlug: string,
  accessTier: MembershipTier,
  freeLessonLimit: number
): Promise<void> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin || !isSupabaseConfigured || !supabase) {
    throw new Error("Unauthorized: Administrator access required.");
  }

  const { error } = await supabase.from("track_access_rules").upsert(
    {
      track_slug: trackSlug,
      access_tier: accessTier,
      free_lesson_limit: Math.max(0, Math.floor(freeLessonLimit)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "track_slug" }
  );

  if (error) {
    throw new Error(error.message || "Failed to update track access rule.");
  }

  window.dispatchEvent(new Event(EVENT_MEMBERSHIP_UPDATED));
}

export function isAdminOrEffectivePremium(
  user: AuthUser | null | undefined,
  membership: UserMembership | null
): boolean {
  if (!user) return false;
  if (isUserAdmin(user)) return true;
  return Boolean(membership && membership.tier === "premium" && membership.status === "active");
}
