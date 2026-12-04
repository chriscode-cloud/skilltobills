import { supabase, isSupabaseConfigured, Profile } from "./supabase";

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  role?: "student" | "instructor" | "admin";
  onboardingCompleted?: boolean;
  username?: string;
  avatar?: string;
  bio?: string;
  links?: Record<string, string>;
  emailNotifications?: boolean;
  track?: string;
  goal?: string;
  timeCommitment?: string;
  experienceLevel?: string;
  createdAt: string;
}

export const ADMIN_EMAILS = [
  "christianaboagye06@gmail.com",
  "christianaaboagye06@gmail.com",
];

export const AUTH_STORAGE_KEY = "pathivo_user";

/**
 * Retrieve cached user from localStorage (never auto-elevates privileges)
 */
export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    let raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      const legacyKeys = ["skill2bills_auth_user_v2", "skill2bills_auth_user_v1"];
      for (const legacyKey of legacyKeys) {
        const legacyRaw = localStorage.getItem(legacyKey);
        if (legacyRaw) {
          raw = legacyRaw;
          localStorage.setItem(AUTH_STORAGE_KEY, legacyRaw);
          localStorage.removeItem(legacyKey);
          break;
        }
      }
    }
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.email || !parsed.id) return null;

    const normalizedRole: "student" | "instructor" | "admin" =
      parsed.role === "admin" ? "admin" : parsed.role === "instructor" ? "instructor" : "student";

    parsed.role = normalizedRole;

    // Normalize legacy track names to current primary programme
    if (!parsed.track || parsed.track === "none" || parsed.track === "content-creation" || parsed.track === "content-clipping") {
      parsed.track = "ai-virtual-influencers";
    }

    return parsed;
  } catch {
    return null;
  }
}

/**
 * Update cached user state and broadcast event
 */
export function setStoredUser(user: AuthUser): void {
  try {
    const normalizedUser: AuthUser = {
      ...user,
      role: user.role === "admin" ? "admin" : user.role === "instructor" ? "instructor" : "student",
      track:
        !user.track || user.track === "none" || user.track === "content-creation" || user.track === "content-clipping"
          ? "ai-virtual-influencers"
          : user.track,
    };

    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(normalizedUser));
    window.dispatchEvent(new CustomEvent("pathivo_auth_changed", { detail: normalizedUser }));

    // Sync non-role profile metadata for the verified user
    saveUserProfileToDatabase(normalizedUser).catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Clear cached user state and progress caches (log out)
 */
export function clearStoredUser(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem("skill2bills_auth_user_v2");
    localStorage.removeItem("skill2bills_auth_user_v1");
    localStorage.removeItem("pathivo_lms_progress_v2");
    localStorage.removeItem("skill2bills_lms_progress_v2");
    localStorage.removeItem("pathivo_creator_leads");
    localStorage.removeItem("skill2bill_creator_leads");
    localStorage.removeItem("pathivo_creator_profile");
    localStorage.removeItem("skill2bill_creator_profile");
    localStorage.removeItem("pathivo_registered_emails");
    localStorage.removeItem("skill2bills_registered_emails");
    localStorage.removeItem("pathivo_all_learner_progress");
    localStorage.removeItem("skill2bills_all_learner_progress");

    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith("pathivo_user_progress_") || key.startsWith("skill2bills_user_progress_"))) {
        localStorage.removeItem(key);
      }
    }

    sessionStorage.removeItem("pathivo_redirect");
    sessionStorage.removeItem("skill2bills_redirect");
    window.dispatchEvent(new CustomEvent("pathivo_auth_changed", { detail: null }));
    window.dispatchEvent(
      new CustomEvent("pathivo_progress_synced", {
        detail: { completedLessonIds: [], lastActiveLessonId: null, continueLessonId: "les-ai-1" },
      })
    );
  } catch {
    // ignore
  }
}

/**
 * Persists non-privileged profile metadata for the currently authenticated user.
 * Role assignment is enforced strictly server-side in PostgreSQL triggers and RLS.
 */
export async function saveUserProfileToDatabase(user: AuthUser): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  try {
    const { data: authData } = await supabase.auth.getUser();
    const verifiedUser = authData?.user;
    if (!verifiedUser || verifiedUser.id !== user.id) {
      return;
    }

    await supabase.from("profiles").upsert(
      {
        id: verifiedUser.id,
        email: (verifiedUser.email || user.email).toLowerCase().trim(),
        name: user.name || (verifiedUser.email || user.email).split("@")[0],
        onboarding_completed: Boolean(user.onboardingCompleted),
        track: user.track || "ai-virtual-influencers",
        goal: user.goal,
        time_commitment: user.timeCommitment,
        experience_level: user.experienceLevel,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  } catch (err) {
    console.warn("Could not save profile directly to DB table:", err);
  }
}

/**
 * Validates active session against Supabase Auth and fetches authoritative DB role
 */
export async function getLiveSession(): Promise<AuthUser | null> {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.getUser();
    const verifiedUser = data?.user;
    if (error || !verifiedUser) {
      clearStoredUser();
      return null;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", verifiedUser.id)
      .maybeSingle();

    const userEmail = (verifiedUser.email || profile?.email || "").toLowerCase().trim();
    const rawMeta = verifiedUser.user_metadata || {};
    const dbRole: "student" | "instructor" | "admin" =
      profile?.role === "admin" ? "admin" : profile?.role === "instructor" ? "instructor" : "student";

    const liveUser: AuthUser = {
      id: verifiedUser.id,
      email: userEmail,
      name: profile?.name || rawMeta.full_name || rawMeta.name || userEmail.split("@")[0] || "Creator",
      role: dbRole,
      onboardingCompleted: dbRole === "admin" ? true : Boolean(profile?.onboarding_completed),
      track:
        dbRole === "admin"
          ? "ai-virtual-influencers"
          : profile?.track && profile.track !== "none" && profile.track !== "content-creation" && profile.track !== "content-clipping"
          ? profile.track
          : "ai-virtual-influencers",
      avatar: profile?.avatar_url || rawMeta.avatar_url || rawMeta.picture,
      createdAt: verifiedUser.created_at || new Date().toISOString(),
    };

    return liveUser;
  } catch {
    return null;
  }
}

/**
 * Check if active user has verified admin role
 */
export function isUserAdmin(user: AuthUser | null): boolean {
  return Boolean(user && user.role === "admin");
}

/**
 * Quick synchronous check against cached state (UI hints only; routes verify live sessions)
 */
export function isAuthenticated(): boolean {
  return Boolean(getStoredUser());
}

export const EMAIL_RATE_LIMIT_KEY = "pathivo_email_rate_limit_until";

/**
 * Checks if the 3-hour email rate limit window is currently active.
 */
export function isEmailRateLimited(): boolean {
  try {
    const raw = localStorage.getItem(EMAIL_RATE_LIMIT_KEY);
    if (!raw) return false;
    const expiresAt = Number(raw);
    if (isNaN(expiresAt)) return false;
    if (Date.now() > expiresAt) {
      localStorage.removeItem(EMAIL_RATE_LIMIT_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Flags the 3-hour email rate limit as active (e.g. when Supabase rate limit is triggered)
 */
export function setEmailRateLimited(hours = 3): void {
  try {
    const until = Date.now() + hours * 3600 * 1000;
    localStorage.setItem(EMAIL_RATE_LIMIT_KEY, String(until));
    window.dispatchEvent(
      new CustomEvent("pathivo_rate_limit_changed", {
        detail: { active: true, until },
      })
    );
  } catch {}
}

/**
 * Clears any email rate limit flag
 */
export function clearEmailRateLimited(): void {
  try {
    localStorage.removeItem(EMAIL_RATE_LIMIT_KEY);
    window.dispatchEvent(
      new CustomEvent("pathivo_rate_limit_changed", {
        detail: { active: false },
      })
    );
  } catch {}
}
