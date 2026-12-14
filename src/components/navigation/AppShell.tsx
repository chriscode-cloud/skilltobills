import React, { useState, useEffect, useMemo, useRef } from "react";
import { Outlet, useNavigate, useLocation, Link } from "react-router-dom";
import {
  Search,
  X,
  HelpCircle,
  Menu,
  LayoutGrid,
  BookOpen,
  GraduationCap,
  MessageSquare,
  FolderOpen,
  Briefcase,
  Sparkles,
  Lock,
  Settings,
  ShieldCheck,
  LogOut,
  Play,
  Sun,
  Moon,
} from "lucide-react";
import { AuthUser, isUserAdmin } from "../../lib/auth";
import { LmsSidebar, LmsNavTab } from "../lms/LmsSidebar";
import { LearnerFeedbackPopup } from "../feedback/LearnerFeedbackPopup";
import { findCourseBySlugOrId } from "../lms/courseUtils";
import { LMS_COURSES } from "../lms/lmsData";
import { getUserProgressCache, EVENT_PROGRESS_SYNCED } from "../../lib/progressSync";
import { BrandLogo } from "../BrandLogo";
import { useTheme } from "../../hooks/useTheme";
import { useMembership } from "../../hooks/useMembership";

interface AppShellProps {
  currentUser: AuthUser;
  onLogout: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({ currentUser, onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const { isDark, toggleTheme } = useTheme();
  const { isPremium } = useMembership();

  // Determine active track from URL or user profile
  const rawTrackSlug = location.pathname.startsWith("/learn/")
    ? location.pathname.replace("/learn/", "").split("/")[0]
    : currentUser.track || "ai-virtual-influencers";

  const activeCourse = findCourseBySlugOrId(rawTrackSlug) || LMS_COURSES[0];

  const [trackCompletedCount, setTrackCompletedCount] = useState(0);
  const [totalCompletedCount, setTotalCompletedCount] = useState(0);
  const [showAutoFeedback, setShowAutoFeedback] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    const updateCounts = (ids?: string[]) => {
      try {
        const completedIds: string[] = ids || getUserProgressCache().completedLessonIds;
        setTotalCompletedCount(completedIds.length);
        const courseLessonIds = activeCourse.modules.flatMap((m) => m.lessons.map((l) => l.id));
        const count = completedIds.filter((id) => courseLessonIds.includes(id)).length;
        setTrackCompletedCount(count);
      } catch {
        // ignore
      }
    };

    updateCounts();

    const handleSynced = (e: any) => {
      if (e.detail?.completedLessonIds) {
        updateCounts(e.detail.completedLessonIds);
      }
    };

    window.addEventListener(EVENT_PROGRESS_SYNCED, handleSynced);
    return () => {
      window.removeEventListener(EVENT_PROGRESS_SYNCED, handleSynced);
    };
  }, [location.pathname, activeCourse.id]);

  useEffect(() => {
    const hasSubmitted =
      localStorage.getItem(`pathivo_feedback_${activeCourse.slug}`) ||
      localStorage.getItem("pathivo_feedback_submitted_v2");
    const hasDismissedInSession = sessionStorage.getItem(`pathivo_dismissed_${activeCourse.slug}`);
    if ((trackCompletedCount >= 2 || totalCompletedCount >= 2) && !hasSubmitted && !hasDismissedInSession) {
      const timer = setTimeout(() => {
        setShowAutoFeedback(true);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [trackCompletedCount, totalCompletedCount, activeCourse.slug]);

  useEffect(() => {
    const handleOpenFeedback = () => setShowAutoFeedback(true);
    window.addEventListener("pathivo_open_feedback", handleOpenFeedback);
    return () => window.removeEventListener("pathivo_open_feedback", handleOpenFeedback);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const currentTab: LmsNavTab =
    location.pathname === "/learn"
      ? "programmes"
      : location.pathname.startsWith("/learn/")
      ? "course"
      : location.pathname.startsWith("/community")
      ? "community"
      : location.pathname.startsWith("/resources")
      ? "resources"
      : location.pathname.startsWith("/opportunities")
      ? "opportunities"
      : location.pathname.startsWith("/upgrade")
      ? "upgrade"
      : location.pathname.startsWith("/settings")
      ? "settings"
      : "dashboard";

  const handleUserLogout = async () => {
    await onLogout();
    navigate("/login", { replace: true });
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { id: string; title: string; moduleTitle: string; duration?: string }[] = [];
    for (const mod of activeCourse.modules) {
      for (const les of mod.lessons) {
        if (
          les.title.toLowerCase().includes(q) ||
          mod.title.toLowerCase().includes(q)
        ) {
          results.push({
            id: les.id,
            title: les.title,
            moduleTitle: mod.title,
            duration: les.duration,
          });
        }
      }
    }
    return results.slice(0, 6);
  }, [searchQuery, activeCourse]);

  const userDisplayName =
    currentUser.name || currentUser.email?.split("@")[0] || "Creator";
  const userInitial = userDisplayName.charAt(0).toUpperCase();
  const adminUser = isUserAdmin(currentUser);

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#09090B] text-slate-900 dark:text-zinc-100 flex font-sans selection:bg-[#D4F636] selection:text-black transition-colors">
      {/* Slim Left Icon Rail */}
      <LmsSidebar
        currentTab={currentTab}
        activeCourseSlug={activeCourse.slug}
        onOpenFeedback={() => setShowAutoFeedback(true)}
        onLogout={handleUserLogout}
        isAdmin={adminUser}
      />

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header */}
        <header className="h-16 bg-white/95 dark:bg-[#0D0D10]/95 backdrop-blur-sm border-b border-slate-200/75 dark:border-zinc-800/80 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 transition-colors">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 transition-colors cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Quick-Jump Lesson Search */}
            <div ref={searchWrapperRef} className="relative w-full max-w-md">
              <label className="flex items-center w-full bg-slate-100/80 dark:bg-zinc-900/90 focus-within:bg-white dark:focus-within:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 focus-within:border-slate-400 dark:focus-within:border-[#D4F636]/50 rounded-xl px-3.5 py-2 transition-colors">
                <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 mr-2.5" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder={`Search lessons in ${activeCourse.title}...`}
                  className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer ml-1.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="hidden sm:inline-flex text-[10px] font-mono text-slate-400 dark:text-zinc-500 bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-md px-1.5 py-0.5 ml-2 shrink-0">
                    &#8984;K
                  </span>
                )}
              </label>

              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-lg overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <div className="px-4 py-3.5 text-xs text-slate-500 dark:text-zinc-400">
                      No lessons match &ldquo;{searchQuery.trim()}&rdquo;.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                      {searchResults.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            setSearchQuery("");
                            navigate(`/learn/${activeCourse.slug}/${res.id}`);
                          }}
                          className="w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Play className="w-3.5 h-3.5 text-slate-700 dark:text-[#D4F636] fill-current shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white truncate">
                                {res.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                {res.moduleTitle}
                              </p>
                            </div>
                          </div>
                          {res.duration && (
                            <span className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                              {res.duration}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {isPremium ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#D4F636]/20 dark:bg-[#D4F636]/15 border border-[#D4F636]/40 text-slate-950 dark:text-[#D4F636] text-xs font-bold whitespace-nowrap shrink-0">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Lifetime Premium</span>
              </span>
            ) : (
              <Link
                to="/upgrade"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#D4F636] hover:bg-[#c2e42b] text-black text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Go Premium</span>
                <span className="sm:hidden">Upgrade</span>
              </Link>
            )}

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-200/80 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isDark ? (
                <>
                  <Sun className="w-4 h-4 text-[#D4F636] shrink-0" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-700 shrink-0" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowAutoFeedback(true)}
              title="Share Academy Feedback"
              aria-label="Share Academy Feedback"
              className="hidden sm:flex w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-200/80 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <Link
              to="/settings/profile"
              className="flex items-center gap-2.5 py-1.5 pl-1.5 pr-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
            >
              {currentUser.avatar ? (
                <img
                  src={currentUser.avatar}
                  alt={userDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#09090B] dark:bg-[#D4F636] text-[#D4F636] dark:text-black font-bold text-xs flex items-center justify-center shrink-0">
                  {userInitial}
                </div>
              )}
              <span className="hidden sm:inline text-sm font-semibold text-slate-800 dark:text-zinc-100 truncate max-w-[140px]">
                {userDisplayName}
              </span>
            </Link>
          </div>
        </header>

        {/* Main View Outlet */}
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex">
          <div className="w-72 max-w-[85vw] bg-white dark:bg-[#0D0D10] h-full border-r border-slate-200 dark:border-zinc-800 flex flex-col justify-between p-5">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#09090B] border border-black/10 dark:border-zinc-800 flex items-center justify-center overflow-hidden">
                    <BrandLogo className="w-8 h-8" />
                  </div>
                  <span className="text-base font-extrabold text-slate-950 dark:text-white tracking-tight">
                    Path<span className="dark:text-[#D4F636]">ivo</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="space-y-1" aria-label="Mobile academy navigation">
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    currentTab === "dashboard"
                      ? "bg-[#D4F636] text-black"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <LayoutGrid className="w-4 h-4 shrink-0" />
                  <span>Dashboard</span>
                </Link>

                <Link
                  to={`/learn/${activeCourse.slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    currentTab === "course"
                      ? "bg-[#D4F636] text-black"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Curriculum</span>
                </Link>

                <Link
                  to="/learn"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    currentTab === "programmes"
                      ? "bg-[#D4F636] text-black"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <span>My Programmes</span>
                </Link>

                <Link
                  to="/community"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    currentTab === "community"
                      ? "bg-[#D4F636] text-black"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>Community</span>
                  </span>
                  {!isPremium && <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-[#D4F636]" />}
                </Link>

                <Link
                  to="/resources"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    currentTab === "resources"
                      ? "bg-[#D4F636] text-black"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <FolderOpen className="w-4 h-4 shrink-0" />
                    <span>Resources</span>
                  </span>
                  {!isPremium && <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-[#D4F636]" />}
                </Link>

                <Link
                  to="/opportunities"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    currentTab === "opportunities"
                      ? "bg-[#D4F636] text-black"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Briefcase className="w-4 h-4 shrink-0" />
                    <span>Opportunities</span>
                  </span>
                  {!isPremium && <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-[#D4F636]" />}
                </Link>

                {!isPremium && (
                  <Link
                    to="/upgrade"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold bg-[#D4F636]/20 dark:bg-[#D4F636]/15 text-slate-950 dark:text-[#D4F636] transition-colors"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Lifetime Premium</span>
                  </Link>
                )}

                <Link
                  to="/settings/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    currentTab === "settings"
                      ? "bg-[#D4F636] text-black"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>Settings</span>
                </Link>

                {adminUser && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Admin Portal</span>
                  </Link>
                )}
              </nav>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 space-y-1">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900 cursor-pointer"
              >
                {isDark ? (
                  <>
                    <Sun className="w-4 h-4 text-[#D4F636] shrink-0" />
                    <span>Light mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 shrink-0" />
                    <span>Dark mode</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowAutoFeedback(true);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Feedback</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleUserLogout();
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <LearnerFeedbackPopup
        isOpen={showAutoFeedback}
        onClose={() => {
          sessionStorage.setItem(`pathivo_dismissed_${activeCourse.slug}`, "true");
          setShowAutoFeedback(false);
        }}
        trackSlug={activeCourse.slug}
        trackTitle={activeCourse.title}
        completedCount={trackCompletedCount}
        userEmail={currentUser.email}
      />
    </div>
  );
};
