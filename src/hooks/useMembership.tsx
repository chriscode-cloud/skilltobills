import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AuthUser, isUserAdmin } from "../lib/auth";
import {
  MembershipPlan,
  UserMembership,
  TrackAccessRule,
  LessonAccessRule,
  MembershipTier,
  DEFAULT_FREE_PLAN,
  DEFAULT_PREMIUM_PLAN,
  DEFAULT_TRACK_RULES,
  EVENT_MEMBERSHIP_UPDATED,
  fetchMembershipPlans,
  fetchUserMembership,
  fetchTrackAccessRules,
  fetchLessonAccessRules,
  saveIntendedDestination,
} from "../lib/membership";

interface MembershipContextValue {
  loading: boolean;
  tier: MembershipTier;
  isPremium: boolean;
  isLifetime: boolean;
  membership: UserMembership | null;
  plans: MembershipPlan[];
  freePlan: MembershipPlan;
  premiumPlan: MembershipPlan;
  trackRules: Record<string, TrackAccessRule>;
  lessonRules: Record<string, LessonAccessRule>;
  refreshMembership: () => Promise<void>;
  canAccessTrack: (trackSlug: string) => boolean;
  isLessonFreePreview: (trackSlug: string, lessonId: string, lessonIndex: number) => boolean;
  canAccessLessonExtras: (
    trackSlug: string,
    lessonId: string,
    lessonIndex: number,
    part?: "materials" | "quiz"
  ) => boolean;
  canAccessCommunity: boolean;
  canAccessResources: boolean;
  canAccessOpportunities: boolean;
  redirectToUpgrade: (intendedDestination?: string) => void;
}

const MembershipContext = createContext<MembershipContextValue | null>(null);

export const MembershipProvider: React.FC<{
  currentUser: AuthUser | null;
  children: React.ReactNode;
}> = ({ currentUser, children }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState<boolean>(true);
  const [plans, setPlans] = useState<MembershipPlan[]>([DEFAULT_FREE_PLAN, DEFAULT_PREMIUM_PLAN]);
  const [membership, setMembership] = useState<UserMembership | null>(null);
  const [trackRules, setTrackRules] = useState<Record<string, TrackAccessRule>>(DEFAULT_TRACK_RULES);
  const [lessonRules, setLessonRules] = useState<Record<string, LessonAccessRule>>({});

  const refreshMembership = useCallback(async () => {
    try {
      const [loadedPlans, loadedTracks, loadedLessons, loadedMembership] = await Promise.all([
        fetchMembershipPlans(),
        fetchTrackAccessRules(),
        fetchLessonAccessRules(),
        fetchUserMembership(currentUser),
      ]);
      setPlans(loadedPlans);
      setTrackRules(loadedTracks);
      setLessonRules(loadedLessons);
      setMembership(loadedMembership);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, currentUser?.email]);

  useEffect(() => {
    setLoading(true);
    refreshMembership();
  }, [refreshMembership]);

  useEffect(() => {
    const onUpdated = () => {
      refreshMembership();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible" && currentUser) {
        refreshMembership();
      }
    };
    window.addEventListener(EVENT_MEMBERSHIP_UPDATED, onUpdated);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener(EVENT_MEMBERSHIP_UPDATED, onUpdated);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshMembership, currentUser]);

  const adminOverride = isUserAdmin(currentUser);
  const isPaidPremium = Boolean(
    membership && membership.tier === "premium" && membership.status === "active"
  );
  const isPremium = adminOverride || isPaidPremium;
  const tier: MembershipTier = isPremium ? "premium" : "free";
  const isLifetime = Boolean(membership?.isLifetime && isPaidPremium);

  const freePlan = useMemo(
    () => plans.find((p) => p.slug === "free" || p.id === "plan-free") || DEFAULT_FREE_PLAN,
    [plans]
  );

  const premiumPlan = useMemo(
    () =>
      plans.find((p) => p.slug === "premium-lifetime" || p.id === "plan-lifetime-premium") ||
      DEFAULT_PREMIUM_PLAN,
    [plans]
  );

  const canAccessTrack = useCallback(
    (trackSlug: string) => {
      if (isPremium) return true;
      const rule = trackRules[trackSlug];
      if (!rule) return trackSlug === "ai-virtual-influencers";
      return rule.accessTier === "free";
    },
    [isPremium, trackRules]
  );

  const isLessonFreePreview = useCallback(
    (trackSlug: string, lessonId: string, lessonIndex: number) => {
      const explicitRule = lessonRules[lessonId];
      if (explicitRule) return explicitRule.isFreePreview;
      const trackRule = trackRules[trackSlug] || DEFAULT_TRACK_RULES[trackSlug];
      const limit = trackRule ? trackRule.freeLessonLimit : 3;
      return lessonIndex >= 0 && lessonIndex < limit;
    },
    [lessonRules, trackRules]
  );

  const canAccessLessonExtras = useCallback(
    (trackSlug: string, lessonId: string, lessonIndex: number, part: "materials" | "quiz" = "materials") => {
      if (isPremium) return true;
      const explicitRule = lessonRules[lessonId];
      if (explicitRule) {
        return part === "materials"
          ? explicitRule.materialsTier === "free"
          : explicitRule.quizTier === "free";
      }
      return isLessonFreePreview(trackSlug, lessonId, lessonIndex);
    },
    [isPremium, lessonRules, isLessonFreePreview]
  );

  const redirectToUpgrade = useCallback(
    (intendedDestination?: string) => {
      if (intendedDestination) {
        saveIntendedDestination(intendedDestination);
      }
      navigate("/upgrade");
    },
    [navigate]
  );

  const value = useMemo<MembershipContextValue>(
    () => ({
      loading,
      tier,
      isPremium,
      isLifetime,
      membership,
      plans,
      freePlan,
      premiumPlan,
      trackRules,
      lessonRules,
      refreshMembership,
      canAccessTrack,
      isLessonFreePreview,
      canAccessLessonExtras,
      canAccessCommunity: isPremium,
      canAccessResources: isPremium,
      canAccessOpportunities: isPremium,
      redirectToUpgrade,
    }),
    [
      loading,
      tier,
      isPremium,
      isLifetime,
      membership,
      plans,
      freePlan,
      premiumPlan,
      trackRules,
      lessonRules,
      refreshMembership,
      canAccessTrack,
      isLessonFreePreview,
      canAccessLessonExtras,
      redirectToUpgrade,
    ]
  );

  return <MembershipContext.Provider value={value}>{children}</MembershipContext.Provider>;
};

export function useMembership(): MembershipContextValue {
  const ctx = useContext(MembershipContext);
  if (!ctx) {
    throw new Error("useMembership must be used inside MembershipProvider");
  }
  return ctx;
}
