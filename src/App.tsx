/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useParams
} from "react-router-dom";
import { PublicShell } from "./components/navigation/PublicShell";
import { AppShell } from "./components/navigation/AppShell";
import { HeroSection } from "./components/HeroSection";
import { PathwaysSection } from "./components/PathwaysSection";
import { TransformationSection } from "./components/TransformationSection";
import { LatestSection } from "./components/LatestSection";
import { ProgramPage } from "./components/ProgramPage";
import { BlogPage } from "./components/BlogPage";
import { SupportPage } from "./components/pages/SupportPage";
import { LegalPage } from "./components/pages/LegalPage";
import { NotFoundPage } from "./components/pages/NotFoundPage";
import { AuthPage } from "./components/auth/AuthPage";
import { OnboardingPage } from "./components/onboarding/OnboardingPage";
import { DashboardPage } from "./components/pages/DashboardPage";
import { MyProgrammesPage } from "./components/lms/MyProgrammesPage";
import { ProgrammeOverviewPage } from "./components/lms/ProgrammeOverviewPage";
import { LessonPlayerPage } from "./components/lms/LessonPlayerPage";
import { SettingsPages } from "./components/settings/SettingsPages";
import { AdminDashboard } from "./components/AdminDashboard";
import { AdminGuard } from "./components/admin/AdminGuard";
import { COURSE_TRACKS, CourseTrack, BLOG_ARTICLES } from "./data/contentData";
import { getStoredUser, clearStoredUser, setStoredUser, AuthUser, isUserAdmin } from "./lib/auth";
import { syncUserProgress, initCrossDeviceProgressSync } from "./lib/progressSync";
import { supabase, isSupabaseConfigured } from "./lib/supabase";
import { usePageMeta } from "./hooks/usePageMeta";
import { truncateMeta } from "./lib/seo";
import { Loader2 } from "lucide-react";
import { MotionConfig } from "framer-motion";
import { MembershipProvider } from "./hooks/useMembership";
import { UpgradePage } from "./components/membership/UpgradePage";
import { CommunityPage } from "./components/pages/CommunityPage";
import { ResourcesPage } from "./components/pages/ResourcesPage";
import { OpportunitiesPage } from "./components/pages/OpportunitiesPage";
import { saveIntendedDestination, consumeIntendedDestination } from "./lib/membership";

// Vercel platform SDK stripped in compliance with migration constraints
const Analytics = () => null;

// --- Route Guard: Require Authenticated Student ---
const RequireAuth: React.FC<{
  currentUser: AuthUser | null;
  authChecked: boolean;
  children: React.ReactNode;
}> = ({ currentUser, authChecked, children }) => {
  const location = useLocation();
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center text-white space-y-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#D4F636]" />
        <p className="text-xs text-zinc-400 font-mono">Verifying session...</p>
      </div>
    );
  }
  if (!currentUser) {
    saveIntendedDestination(`${location.pathname}${location.search}`);
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (!currentUser.onboardingCompleted && !isUserAdmin(currentUser) && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }
  return <>{children}</>;
};

// --- Route Guard: Redirect Logged-In Users ---
const RedirectIfAuth: React.FC<{
  currentUser: AuthUser | null;
  authChecked: boolean;
  children: React.ReactNode;
}> = ({ currentUser, authChecked, children }) => {
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center text-white space-y-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#D4F636]" />
        <p className="text-xs text-zinc-400 font-mono">Checking session...</p>
      </div>
    );
  }
  if (currentUser) {
    if (!currentUser.onboardingCompleted && !isUserAdmin(currentUser)) {
      return <Navigate to="/onboarding" replace />;
    }
    const target = consumeIntendedDestination() || "/dashboard";
    return <Navigate to={target} replace />;
  }
  return <>{children}</>;
};

// --- Landing Page View ---
const HomePage: React.FC<{ currentUser: AuthUser | null }> = ({ currentUser }) => {
  usePageMeta(
    "Pathivo – Creator Economy Skills & Digital Income",
    "Master AI influencers, content clipping, live streaming, and faceless YouTube workflows with hands-on creator playbooks on Pathivo.",
    { canonicalPath: "/" }
  );
  const navigate = useNavigate();

  return (
    <>
      <HeroSection
        onSignUpClick={() => navigate(currentUser ? "/dashboard" : "/signup")}
      />
      <PathwaysSection
        onSelectTrack={(track) => {
          const trackSlugMap: Record<string, string> = {
            "ai-influencer": "ai-virtual-influencers",
            "content-creation": "content-clipping",
            "live-streaming": "live-streaming",
            "youtube-automation": "youtube-automation",
          };
          const slug = trackSlugMap[track.id] || "ai-virtual-influencers";
          navigate(`/programmes/${slug}`);
        }}
      />
      <TransformationSection />
      <LatestSection
        onSelectArticle={(article) => navigate(`/blog/${article.id}`)}
        onVisitBlog={() => navigate("/blog")}
      />
    </>
  );
};

// --- Program Detail Wrapper ---
const ProgramPageWrapper: React.FC<{ currentUser: AuthUser | null }> = ({ currentUser }) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const slugTrackMap: Record<string, string> = {
    "ai-virtual-influencers": "ai-influencer",
    "content-clipping": "content-creation",
    "live-streaming": "live-streaming",
    "youtube-automation": "youtube-automation",
    "clipping-mastery": "content-creation",
    "stream-engineer": "live-streaming",
  };

  const trackId = (slug && slugTrackMap[slug]) || slug || "ai-influencer";
  const track = COURSE_TRACKS.find((t) => t.id === trackId) || COURSE_TRACKS[0];

  usePageMeta(`${track.title} | Pathivo`, truncateMeta(track.description), {
    canonicalPath: `/programmes/${slug || "ai-virtual-influencers"}`,
    ogImage: track.image,
  });

  const handleEnroll = async (title: string) => {
    if (!currentUser) {
      saveIntendedDestination(`/learn/${slug || "ai-virtual-influencers"}`);
      navigate("/signup");
      return;
    }

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from("enrollments").upsert({
          user_id: currentUser.id,
          course_id: track.id,
          enrolled_at: new Date().toISOString(),
          status: "active",
        });
      } catch {
        // offline
      }
    }

    navigate(`/learn/${slug || "ai-virtual-influencers"}`);
  };

  return (
    <ProgramPage
      track={track}
      onBack={() => navigate("/programmes")}
      onEnrollSuccess={handleEnroll}
    />
  );
};

// --- Blog Page Wrapper ---
const BlogPageWrapper: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const selectedArticle = slug ? BLOG_ARTICLES.find((a) => a.id === slug) || null : null;
  usePageMeta(
    selectedArticle ? `${selectedArticle.title} | Pathivo` : "The Latest – Creator Playbooks & Insights | Pathivo",
    selectedArticle
      ? truncateMeta(selectedArticle.summary)
      : "Field notes, creator economy case studies, AI influencer workflows, and actionable growth systems from Pathivo.",
    {
      canonicalPath: selectedArticle ? `/blog/${selectedArticle.id}` : "/blog",
      ogType: selectedArticle ? "article" : "website",
      ogImage: selectedArticle?.image,
    }
  );

  return (
    <BlogPage
      initialSelectedArticle={selectedArticle}
      onBackToHome={() => navigate("/blog")}
      onSelectArticle={(article) => navigate(`/blog/${article.id}`)}
    />
  );
};

// --- Legacy Hash Interceptor & Session Sync ---
function HashAndSessionManager({
  setCurrentUser,
  setAuthChecked,
}: {
  setCurrentUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  setAuthChecked: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    const hydrateVerifiedUser = async (verifiedUser: any): Promise<AuthUser> => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", verifiedUser.id)
        .maybeSingle();

      const rawMeta = verifiedUser.user_metadata || {};
      const userEmail = (verifiedUser.email || profile?.email || "").toLowerCase().trim();
      const dbRole: "student" | "instructor" | "admin" =
        profile?.role === "admin" ? "admin" : profile?.role === "instructor" ? "instructor" : "student";
      const isCompleted = dbRole === "admin" ? true : profile ? Boolean(profile.onboarding_completed) : false;

      if (!profile) {
        try {
          await supabase.from("profiles").upsert(
            {
              id: verifiedUser.id,
              email: userEmail,
              name: rawMeta.full_name || rawMeta.name || userEmail.split("@")[0] || "Creator",
              track: "ai-virtual-influencers",
              onboarding_completed: false,
              avatar_url: rawMeta.avatar_url || rawMeta.picture,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "id" }
          );
        } catch {
          // ignore
        }
      }

      const userTrack =
        dbRole === "admin"
          ? "ai-virtual-influencers"
          : profile?.track &&
            profile.track !== "none" &&
            profile.track !== "content-creation" &&
            profile.track !== "content-clipping"
          ? profile.track
          : "ai-virtual-influencers";

      return {
        id: verifiedUser.id,
        email: userEmail,
        name: profile?.name || rawMeta.full_name || rawMeta.name || userEmail.split("@")[0] || "Creator",
        role: dbRole,
        onboardingCompleted: isCompleted,
        track: userTrack,
        avatar: profile?.avatar_url || rawMeta.avatar_url || rawMeta.picture,
        createdAt: verifiedUser.created_at || new Date().toISOString(),
      };
    };

    const handleAuthRedirect = async () => {
      // 1. Check for error returned in hash or search (?error=... or #error=...)
      if (window.location.hash.includes("error=") || window.location.search.includes("error=")) {
        try {
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
          const searchParams = new URLSearchParams(window.location.search);
          const errorDesc =
            hashParams.get("error_description") ||
            searchParams.get("error_description") ||
            hashParams.get("error") ||
            searchParams.get("error");

          if (errorDesc) {
            console.warn("Auth redirect error encountered:", errorDesc);
            window.history.replaceState(null, "", window.location.pathname);
            sessionStorage.setItem("pathivo_auth_error", errorDesc);
            setAuthChecked(true);
            navigate("/login", { replace: true });
            return;
          }
        } catch {
          // ignore
        }
      }

      // 2. Process OAuth / Magic Link hash tokens strictly via Supabase server verification
      if (window.location.hash.includes("access_token")) {
        try {
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
          const accessToken = hashParams.get("access_token");
          const refreshToken = hashParams.get("refresh_token") || "";

          if (accessToken && isSupabaseConfigured && supabase) {
            let verifiedUser: any = null;

            if (refreshToken) {
              const { data, error } = await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });
              if (!error && data?.user) {
                verifiedUser = data.user;
              }
            } else {
              // Validate access token cryptographically against Supabase Auth server
              const { data, error } = await supabase.auth.getUser(accessToken);
              if (!error && data?.user) {
                verifiedUser = data.user;
              }
            }

            window.history.replaceState(null, "", window.location.pathname);

            if (verifiedUser) {
              const authUser = await hydrateVerifiedUser(verifiedUser);
              setStoredUser(authUser);
              setCurrentUser(authUser);
              setAuthChecked(true);
              syncUserProgress(authUser).catch(() => {});
              if (authUser.onboardingCompleted || isUserAdmin(authUser)) {
                const target = consumeIntendedDestination() || "/dashboard";
                navigate(target, { replace: true });
              } else {
                navigate("/onboarding", { replace: true });
              }
              return;
            }
          }
        } catch (e) {
          console.warn("Failed verifying hash access_token:", e);
        }

        // Token failed verification: reject and clear URL hash
        window.history.replaceState(null, "", window.location.pathname);
        clearStoredUser();
        setCurrentUser(null);
        setAuthChecked(true);
        sessionStorage.setItem("pathivo_auth_error", "Invalid or expired authentication link.");
        navigate("/login", { replace: true });
        return;
      }

      // 3. Process PKCE authentication code (?code=...) from Supabase magic link
      const searchParams = new URLSearchParams(window.location.search);
      const code = searchParams.get("code");
      if (code && isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (!error && data?.session?.user) {
            const authUser = await hydrateVerifiedUser(data.session.user);
            setStoredUser(authUser);
            setCurrentUser(authUser);
            setAuthChecked(true);
            syncUserProgress(authUser).catch(() => {});
            window.history.replaceState(null, "", window.location.pathname);
            if (authUser.onboardingCompleted || isUserAdmin(authUser)) {
              const target = consumeIntendedDestination() || "/dashboard";
              navigate(target, { replace: true });
            } else {
              navigate("/onboarding", { replace: true });
            }
            return;
          }
        } catch (e) {
          console.warn("Failed exchanging PKCE code for session:", e);
        }
      }

      // 4. Process OTP token_hash (?token_hash=...&type=...)
      const tokenHash = searchParams.get("token_hash");
      const otpType = searchParams.get("type");
      if (tokenHash && isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: (otpType as any) || "magiclink",
          });
          if (!error && data?.session?.user) {
            const authUser = await hydrateVerifiedUser(data.session.user);
            setStoredUser(authUser);
            setCurrentUser(authUser);
            setAuthChecked(true);
            syncUserProgress(authUser).catch(() => {});
            window.history.replaceState(null, "", window.location.pathname);
            if (authUser.onboardingCompleted || isUserAdmin(authUser)) {
              const target = consumeIntendedDestination() || "/dashboard";
              navigate(target, { replace: true });
            } else {
              navigate("/onboarding", { replace: true });
            }
            return;
          }
        } catch (e) {
          console.warn("Failed verifying token_hash:", e);
        }
      }

      // 5. Map legacy hash URLs to clean paths (#dashboard -> /dashboard, #admin -> /admin)
      const hash = window.location.hash;
      if (hash) {
        if (hash.startsWith("#program/")) {
          const id = hash.replace("#program/", "");
          navigate(`/programmes/${id}`, { replace: true });
        } else if (hash.startsWith("#blog/")) {
          const id = hash.replace("#blog/", "");
          navigate(`/blog/${id}`, { replace: true });
        } else if (hash === "#blog") {
          navigate("/blog", { replace: true });
        } else if (hash.startsWith("#academy/")) {
          const slug = hash.replace("#academy/", "");
          navigate(`/learn/${slug}`, { replace: true });
        } else if (hash === "#academy" || hash === "#classroom" || hash === "#lms" || hash === "#dashboard") {
          navigate("/dashboard", { replace: true });
        } else if (hash === "#login") {
          navigate("/login", { replace: true });
        } else if (hash === "#join") {
          navigate("/signup", { replace: true });
        } else if (hash === "#terms") {
          navigate("/terms", { replace: true });
        } else if (hash === "#privacy") {
          navigate("/privacy", { replace: true });
        } else if (hash === "#admin") {
          navigate("/admin", { replace: true });
        }
      }
    };

    handleAuthRedirect();
  }, [navigate, setCurrentUser, setAuthChecked]);

  return null;
}

// --- Main App Content (Router-Agnostic for Browser + Prerender) ---
export function AppRoutes() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(!isSupabaseConfigured || !supabase);

  useEffect(() => {
    const handleAuthChanged = () => {
      setCurrentUser(getStoredUser());
    };
    window.addEventListener("pathivo_auth_changed", handleAuthChanged);

    let authUnsubscribe: (() => void) | undefined;
    let isMounted = true;

    const verifyInitialSession = async () => {
      if (!isSupabaseConfigured || !supabase) {
        clearStoredUser();
        if (isMounted) {
          setCurrentUser(null);
          setAuthChecked(true);
        }
        return;
      }

      // Skip overwriting while hash/code redirect is in flight (HashAndSessionManager handles it)
      const hasRedirectTokens =
        window.location.hash.includes("access_token") ||
        window.location.search.includes("code=") ||
        window.location.search.includes("token_hash=");

      if (hasRedirectTokens) {
        return;
      }

      try {
        const { data, error } = await supabase.auth.getUser();
        const verifiedUser = data?.user;

        if (error || !verifiedUser) {
          clearStoredUser();
          if (isMounted) {
            setCurrentUser(null);
            setAuthChecked(true);
          }
          return;
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", verifiedUser.id)
          .maybeSingle();

        const rawMeta = verifiedUser.user_metadata || {};
        const userEmail = (verifiedUser.email || profile?.email || "").toLowerCase().trim();
        const dbRole: "student" | "instructor" | "admin" =
          profile?.role === "admin" ? "admin" : profile?.role === "instructor" ? "instructor" : "student";
        const isCompleted = dbRole === "admin" ? true : profile ? Boolean(profile.onboarding_completed) : false;
        const userTrack =
          dbRole === "admin"
            ? "ai-virtual-influencers"
            : profile?.track &&
              profile.track !== "none" &&
              profile.track !== "content-creation" &&
              profile.track !== "content-clipping"
            ? profile.track
            : "ai-virtual-influencers";

        const verifiedAuthUser: AuthUser = {
          id: verifiedUser.id,
          email: userEmail,
          name: profile?.name || rawMeta.full_name || rawMeta.name || userEmail.split("@")[0] || "Creator",
          role: dbRole,
          onboardingCompleted: isCompleted,
          track: userTrack,
          avatar: profile?.avatar_url || rawMeta.avatar_url || rawMeta.picture,
          createdAt: verifiedUser.created_at || new Date().toISOString(),
        };

        if (isMounted) {
          setStoredUser(verifiedAuthUser);
          setCurrentUser(verifiedAuthUser);
          setAuthChecked(true);
        }
      } catch {
        clearStoredUser();
        if (isMounted) {
          setCurrentUser(null);
          setAuthChecked(true);
        }
      }
    };

    verifyInitialSession();

    if (isSupabaseConfigured && supabase) {
      try {
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange(async (event, session) => {
          if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") && session?.user) {
            // Re-validate session user via auth.getUser() before trusting roles or state
            const { data: userRes, error: userErr } = await supabase.auth.getUser();
            const verifiedUser = userRes?.user;
            if (userErr || !verifiedUser) {
              clearStoredUser();
              if (isMounted) {
                setCurrentUser(null);
                setAuthChecked(true);
              }
              return;
            }

            const { data: profile } = await supabase
              .from("profiles")
              .select("*")
              .eq("id", verifiedUser.id)
              .maybeSingle();

            const rawMeta = verifiedUser.user_metadata || {};
            const userEmail = (verifiedUser.email || profile?.email || "").toLowerCase().trim();
            const userRole: "student" | "instructor" | "admin" =
              profile?.role === "admin" ? "admin" : profile?.role === "instructor" ? "instructor" : "student";

            if (!profile) {
              try {
                await supabase.from("profiles").upsert({
                  id: verifiedUser.id,
                  email: userEmail,
                  name: rawMeta.full_name || rawMeta.name || userEmail.split("@")[0] || "Creator",
                  track: "ai-virtual-influencers",
                  onboarding_completed: false,
                  avatar_url: rawMeta.avatar_url || rawMeta.picture,
                  created_at: new Date().toISOString(),
                });
              } catch (e) {
                console.warn("Failed to create profile row on sign-in:", e);
              }
            }

            const isCompleted = userRole === "admin" ? true : profile ? Boolean(profile.onboarding_completed) : false;
            const userTrack =
              userRole === "admin"
                ? "ai-virtual-influencers"
                : profile?.track && profile.track !== "none" && profile.track !== "content-creation" && profile.track !== "content-clipping"
                ? profile.track
                : "ai-virtual-influencers";

            const authUser: AuthUser = {
              id: verifiedUser.id,
              email: userEmail,
              name: profile?.name || rawMeta.full_name || rawMeta.name || userEmail.split("@")[0] || "Creator",
              role: userRole,
              onboardingCompleted: isCompleted,
              track: userTrack,
              avatar: profile?.avatar_url || rawMeta.avatar_url || rawMeta.picture,
              createdAt: verifiedUser.created_at,
            };

            setStoredUser(authUser);
            setCurrentUser(authUser);
            setAuthChecked(true);
            syncUserProgress(authUser).catch(() => {});

            if (window.location.hash.includes("access_token") || window.location.search.includes("code=")) {
              window.history.replaceState(null, "", window.location.pathname);
            }

            if (!isCompleted && userRole !== "admin") {
              if (window.location.pathname !== "/onboarding") {
                window.location.assign("/onboarding");
              }
            } else if (window.location.pathname === "/login" || window.location.pathname === "/signup") {
              const target = consumeIntendedDestination() || "/dashboard";
              window.location.assign(target);
            }
          } else if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session?.user)) {
            clearStoredUser();
            if (isMounted) {
              setCurrentUser(null);
              setAuthChecked(true);
            }
          }
        });
        authUnsubscribe = () => subscription.unsubscribe();
      } catch {
        if (isMounted) setAuthChecked(true);
      }
    }

    return () => {
      isMounted = false;
      window.removeEventListener("pathivo_auth_changed", handleAuthChanged);
      if (authUnsubscribe) authUnsubscribe();
    };
  }, []);

  // Background cloud progress sync whenever currentUser changes or mounts
  useEffect(() => {
    if (currentUser) {
      syncUserProgress(currentUser).catch(() => {});
    }
  }, [currentUser?.id, currentUser?.email]);

  // Reciprocal cross-device listener (re-syncs on phone unlock / tab focus / visibility)
  useEffect(() => {
    const cleanup = initCrossDeviceProgressSync(() => getStoredUser());
    return () => cleanup();
  }, []);

  const handleLogout = async () => {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // ignore
      }
    }
    clearStoredUser();
    setCurrentUser(null);
    window.location.assign("/login");
  };

  return (
    <MotionConfig reducedMotion="user">
      <MembershipProvider currentUser={currentUser}>
        <HashAndSessionManager setCurrentUser={setCurrentUser} setAuthChecked={setAuthChecked} />

        <Routes>
          {/* PUBLIC SHELL ROUTES */}
          <Route element={<PublicShell currentUser={currentUser} onLogout={handleLogout} />}>
            <Route path="/" element={<HomePage currentUser={currentUser} />} />
            <Route path="/programmes" element={<Navigate to="/#pathways" replace />} />
            <Route path="/programmes/:slug" element={<ProgramPageWrapper currentUser={currentUser} />} />
            <Route path="/pricing" element={<UpgradePage currentUser={currentUser} />} />
            <Route path="/upgrade" element={<UpgradePage currentUser={currentUser} />} />
            <Route path="/blog" element={<BlogPageWrapper />} />
            <Route path="/blog/:slug" element={<BlogPageWrapper />} />
            <Route path="/support" element={<SupportPage currentUser={currentUser} />} />
            <Route path="/terms" element={<LegalPage type="terms" />} />
            <Route path="/privacy" element={<LegalPage type="privacy" />} />
            <Route path="/earnings-disclaimer" element={<LegalPage type="earnings" />} />
          </Route>

          {/* AUTH ROUTES (Redirects to intended destination or dashboard if already authenticated) */}
          <Route path="/auth" element={<Navigate to="/login" replace />} />
          <Route path="/authpage" element={<Navigate to="/login" replace />} />
          <Route
            path="/login"
            element={
              <RedirectIfAuth currentUser={currentUser} authChecked={authChecked}>
                <AuthPage initialMode="login" />
              </RedirectIfAuth>
            }
          />
          <Route
            path="/signup"
            element={
              <RedirectIfAuth currentUser={currentUser} authChecked={authChecked}>
                <AuthPage initialMode="signup" />
              </RedirectIfAuth>
            }
          />

          {/* ONBOARDING ROUTE */}
          <Route
            path="/onboarding"
            element={
              !authChecked ? (
                <div className="min-h-screen bg-black flex flex-col items-center justify-center text-white space-y-3">
                  <Loader2 className="w-7 h-7 animate-spin text-[#D4F636]" />
                  <p className="text-xs text-zinc-400 font-mono">Verifying session...</p>
                </div>
              ) : currentUser ? (
                <OnboardingPage currentUser={currentUser} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* APP SHELL ROUTES (Guarded for Logged-In Students) */}
          <Route
            element={
              <RequireAuth currentUser={currentUser} authChecked={authChecked}>
                <AppShell currentUser={currentUser!} onLogout={handleLogout} />
              </RequireAuth>
            }
          >
            <Route path="/dashboard" element={<DashboardPage currentUser={currentUser!} />} />
            <Route path="/learn" element={<MyProgrammesPage currentUser={currentUser!} />} />
            <Route path="/learn/:programme" element={<ProgrammeOverviewPage currentUser={currentUser!} />} />
            <Route path="/community" element={<CommunityPage currentUser={currentUser!} />} />
            <Route path="/resources" element={<ResourcesPage currentUser={currentUser!} />} />
            <Route path="/opportunities" element={<OpportunitiesPage currentUser={currentUser!} />} />
            <Route path="/settings" element={<Navigate to="/settings/profile" replace />} />
            <Route path="/settings/*" element={<SettingsPages currentUser={currentUser!} />} />
          </Route>

          {/* STANDALONE LESSON PLAYER VIEW (Full screen curriculum stage) */}
          <Route
            path="/learn/:programme/:lesson"
            element={
              <RequireAuth currentUser={currentUser} authChecked={authChecked}>
                <LessonPlayerPage currentUser={currentUser} />
              </RequireAuth>
            }
          />

          {/* ADMIN ROUTES (Guarded by Server-Verified Role) */}
          <Route
            path="/admin/*"
            element={
              <AdminGuard currentUser={currentUser}>
                <AdminDashboard onBackToWebsite={() => window.location.assign("/dashboard")} />
              </AdminGuard>
            }
          />

          {/* 404 FALLBACK */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <Analytics />
      </MembershipProvider>
    </MotionConfig>
  );
}

// --- Main Browser Entry Root ---
export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
