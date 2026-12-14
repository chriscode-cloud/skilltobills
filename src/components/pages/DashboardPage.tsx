import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Clock, CheckCircle2, MessageSquare, ArrowRight, HelpCircle, FolderOpen, Briefcase, Sparkles, Lock } from "lucide-react";
import { AuthUser } from "../../lib/auth";
import { Course, Lesson } from "../lms/types";
import { findCourseBySlugOrId } from "../lms/courseUtils";
import { usePageMeta } from "../../hooks/usePageMeta";
import { useMembership } from "../../hooks/useMembership";
import { formatCurrencyAmount } from "../../lib/membership";
import { getUserProgressCache, syncUserProgress, getContinueLesson, EVENT_PROGRESS_SYNCED } from "../../lib/progressSync";


function parseDurationToSeconds(durationStr?: string): number {
  if (!durationStr) return 0;
  const trimmed = durationStr.trim().toLowerCase();
  if (trimmed.includes(":")) {
    const parts = trimmed.split(":").map((n) => parseInt(n, 10));
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  const numMatch = trimmed.match(/(\d+(?:\.\d+)?)/);
  if (numMatch) {
    const val = parseFloat(numMatch[1]);
    if (trimmed.includes("hour") || trimmed.includes("hr")) return Math.round(val * 3600);
    return Math.round(val * 60);
  }
  return 0;
}

function formatModuleDuration(lessons: Lesson[]): string {
  const totalSec = lessons.reduce((sum, l) => sum + parseDurationToSeconds(l.duration), 0);
  const mins = Math.max(1, Math.round(totalSec / 60));
  return `${mins} min`;
}

function formatTotalCourseDuration(lessons: Lesson[]): string {
  const totalSec = lessons.reduce((sum, l) => sum + parseDurationToSeconds(l.duration), 0);
  const totalMins = Math.max(1, Math.round(totalSec / 60));
  if (totalMins >= 60) {
    const hrs = (totalMins / 60).toFixed(1).replace(/\.0$/, "");
    return `${hrs} hours`;
  }
  return `${totalMins} min`;
}

function cleanModuleTitle(rawTitle: string, index: number): string {
  const stripped = rawTitle.replace(/^(Module|Phase|Week|Part)\s*\d+\s*[:.-]\s*/i, "").trim();
  return `${index + 1}. ${stripped || rawTitle}`;
}

interface DashboardPageProps {
  currentUser: AuthUser;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ currentUser }) => {
  usePageMeta("Student Dashboard", "Track your curriculum progress and continue learning.", {
    noIndex: true,
  });

  const { isPremium, isLifetime, premiumPlan } = useMembership();

  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(() => {
    return getUserProgressCache().completedLessonIds;
  });
  const [lastActiveLessonId, setLastActiveLessonId] = useState<string | null>(() => {
    return getUserProgressCache().lastActiveLessonId || null;
  });

  useEffect(() => {
    let isMounted = true;

    syncUserProgress(currentUser).then((res) => {
      if (isMounted) {
        setCompletedLessonIds(res.completedLessonIds);
        setLastActiveLessonId(res.lastActiveLessonId || null);
      }
    });

    const handleProgressSynced = (e: any) => {
      if (e.detail?.completedLessonIds) {
        setCompletedLessonIds(e.detail.completedLessonIds);
      }
      if (e.detail?.lastActiveLessonId) {
        setLastActiveLessonId(e.detail.lastActiveLessonId);
      }
    };

    const handleActivityUpdated = () => {
      syncUserProgress(currentUser).then((res) => {
        if (isMounted) {
          setCompletedLessonIds(res.completedLessonIds);
          setLastActiveLessonId(res.lastActiveLessonId || null);
        }
      });
    };

    window.addEventListener(EVENT_PROGRESS_SYNCED, handleProgressSynced);
    window.addEventListener("pathivo_activity_updated", handleActivityUpdated);

    return () => {
      isMounted = false;
      window.removeEventListener(EVENT_PROGRESS_SYNCED, handleProgressSynced);
      window.removeEventListener("pathivo_activity_updated", handleActivityUpdated);
    };
  }, [currentUser]);

  const primaryCourse: Course = findCourseBySlugOrId(currentUser.track);
  const allLessons = useMemo(
    () => primaryCourse.modules.flatMap((m) => m.lessons),
    [primaryCourse]
  );

  const completedInPrimary = useMemo(
    () => allLessons.filter((l) => completedLessonIds.includes(l.id)),
    [allLessons, completedLessonIds]
  );

  const primaryPercentage =
    allLessons.length > 0
      ? Math.round((completedInPrimary.length / allLessons.length) * 100)
      : 0;

  const totalCourseDuration = useMemo(
    () => formatTotalCourseDuration(allLessons),
    [allLessons]
  );

  const nextLesson = getContinueLesson(primaryCourse.slug, completedLessonIds, lastActiveLessonId);
  const userDisplayName = currentUser.name || currentUser.email?.split("@")[0] || "Creator";
  const firstName = userDisplayName.split(" ")[0];
  const userInitial = firstName.charAt(0).toUpperCase();
  const formattedPrice = formatCurrencyAmount(premiumPlan.priceAmount, premiumPlan.currency);

  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference - (ringCircumference * primaryPercentage) / 100;

  return (
    <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
      {/* Greeting Header & Track Metadata Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight text-balance">
            Hello, {firstName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            Welcome to Pathivo Creator Academy. Pick up right where you left off.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-zinc-300 tabular-nums shrink-0">
          <span className="inline-flex items-center gap-1.5 bg-white dark:bg-[#131317] border border-slate-200/90 dark:border-zinc-800 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
            <BookOpen className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            <span>{allLessons.length} lessons</span>
          </span>
          <span className="inline-flex items-center gap-1.5 bg-white dark:bg-[#131317] border border-slate-200/90 dark:border-zinc-800 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
            <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            <span>{totalCourseDuration}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 bg-white dark:bg-[#131317] border border-slate-200/90 dark:border-zinc-800 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            <span>
              {completedInPrimary.length}/{allLessons.length} done &middot; {primaryPercentage}%
            </span>
          </span>
        </div>
      </div>

      {/* Main 12-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left 8 Columns: Active Track Card + Yellow-Header Module Roadmap */}
        <div className="lg:col-span-8 space-y-7 min-w-0">
          {/* Active Track Progress Card */}
          <section className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-6 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-center gap-5 min-w-0">
                <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                  <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      className="stroke-slate-200 dark:stroke-zinc-800"
                      strokeWidth="5"
                      fill="transparent"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      stroke="#D4F636"
                      strokeWidth="5"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                      fill="transparent"
                      className="transition-all duration-700"
                    />
                  </svg>
                  <span className="absolute text-xs font-extrabold text-slate-950 dark:text-white tabular-nums">
                    {primaryPercentage}%
                  </span>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                    Active Focus Track
                  </p>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white tracking-tight text-balance">
                    {primaryCourse.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                    {completedInPrimary.length} of {allLessons.length} lessons complete &middot; {totalCourseDuration}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                <Link
                  to={`/learn/${primaryCourse.slug}`}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border dark:border-zinc-800 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                >
                  View Syllabus
                </Link>
                <Link
                  to={`/learn/${primaryCourse.slug}/${nextLesson.id}`}
                  className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c2e42b] text-white dark:text-black font-bold text-xs transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>{completedInPrimary.length > 0 ? "Continue Learning" : "Start Track"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400">
                <span className="truncate pr-4">
                  Up next: <strong className="font-semibold text-slate-950 dark:text-white">{nextLesson.title}</strong>
                </span>
                <span className="font-semibold text-slate-950 dark:text-[#D4F636] tabular-nums shrink-0">
                  {primaryPercentage}%
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D4F636] rounded-full transition-all duration-500"
                  style={{ width: `${primaryPercentage}%` }}
                />
              </div>
            </div>
          </section>

          {/* Curriculum Module Roadmap (Yellow Header + White Body) */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-lg font-extrabold text-slate-950 dark:text-white tracking-tight">
                Curriculum Roadmap
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                {primaryCourse.modules.length} modules &middot; {allLessons.length} lessons
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {primaryCourse.modules.map((mod, idx) => {
                const modCompleted = mod.lessons.filter((l) => completedLessonIds.includes(l.id)).length;
                const firstTargetLesson =
                  mod.lessons.find((l) => !completedLessonIds.includes(l.id)) || mod.lessons[0];
                const modDuration = formatModuleDuration(mod.lessons);

                return (
                  <Link
                    key={mod.id}
                    to={firstTargetLesson ? `/learn/${primaryCourse.slug}/${firstTargetLesson.id}` : `/learn/${primaryCourse.slug}`}
                    className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-zinc-800 bg-white flex flex-col justify-between hover:shadow-md transition-all group"
                  >
                    <div className="bg-[#D4F636] group-hover:bg-[#c2e42b] px-5 py-4 space-y-2 transition-colors">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 tabular-nums">
                        <span>{mod.lessons.length} lessons</span>
                        <span>{modDuration}</span>
                      </div>
                      <h3 className="text-base font-bold text-slate-950 leading-snug">
                        {cleanModuleTitle(mod.title, idx)}
                      </h3>
                    </div>

                    <div className="bg-white px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-900 tabular-nums">
                      <span>
                        {modCompleted} of {mod.lessons.length} completed
                      </span>
                      <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                        <span>{modCompleted === mod.lessons.length ? "Review" : "Open"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 4 Columns: Learner Summary & Community */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Student Profile Card */}
          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-2xl p-5 space-y-5 shadow-2xs transition-colors">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                {currentUser.avatar ? (
                  <img
                    src={currentUser.avatar}
                    alt={userDisplayName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[#09090B] dark:bg-[#D4F636] text-[#D4F636] dark:text-black font-bold text-base flex items-center justify-center shrink-0">
                    {userInitial}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-950 dark:text-white text-sm sm:text-base truncate">
                    {userDisplayName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    {currentUser.email}
                  </p>
                </div>
              </div>

              <Link
                to="/settings/profile"
                className="text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                Edit
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 rounded-xl p-4 text-center">
                <div className="text-2xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                  {completedInPrimary.length}
                </div>
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mt-1">
                  Lessons done
                </div>
              </div>

              <div className="bg-[#F7FCE6] dark:bg-[#161B0A] border border-[#D4F636]/75 dark:border-[#D4F636]/35 rounded-xl p-4 text-center">
                <div className="text-2xl font-extrabold text-slate-950 dark:text-[#D4F636] tabular-nums">
                  {primaryPercentage}%
                </div>
                <div className="text-xs font-medium text-slate-700 dark:text-zinc-300 mt-1">
                  Completion
                </div>
              </div>
            </div>
            <div className="pt-1 flex items-center justify-between gap-3 border-t border-slate-100 dark:border-zinc-800/80">
              <div className="text-xs">
                <span className="text-slate-500 dark:text-zinc-400">Membership: </span>
                <strong className={isPremium ? "text-slate-950 dark:text-[#D4F636]" : "text-slate-900 dark:text-white"}>
                  {isPremium ? (isLifetime ? "Lifetime Premium" : "Premium") : "Free Starter"}
                </strong>
              </div>
              {!isPremium && (
                <Link
                  to="/upgrade"
                  className="text-xs font-bold text-black bg-[#D4F636] hover:bg-[#c2e42b] px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Upgrade &middot; {formattedPrice}
                </Link>
              )}
            </div>
          </div>

          {/* Creator Community Card */}
          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xs transition-colors">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D4F636]/25 dark:bg-[#D4F636]/15 text-slate-950 dark:text-[#D4F636] flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                    Creator Community
                  </h3>
                  {!isPremium && <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-[#D4F636] shrink-0" />}
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Connect with peers, share workflow renders, and get critique inside the private Pathivo community.
                </p>
              </div>
            </div>

            <Link
              to="/community"
              className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border dark:border-zinc-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <span>{isPremium ? "Enter Community" : "Preview Community"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Resources & Opportunities Hub Links */}
          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/resources"
              className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 rounded-2xl p-4 space-y-2 transition-colors group"
            >
              <div className="flex items-center justify-between">
                <FolderOpen className="w-4 h-4 text-slate-700 dark:text-[#D4F636]" />
                {!isPremium && <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-[#D4F636]" />}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-950 dark:text-white group-hover:underline">Resources</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Prompts &amp; templates</p>
              </div>
            </Link>

            <Link
              to="/opportunities"
              className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 rounded-2xl p-4 space-y-2 transition-colors group"
            >
              <div className="flex items-center justify-between">
                <Briefcase className="w-4 h-4 text-slate-700 dark:text-[#D4F636]" />
                {!isPremium && <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-[#D4F636]" />}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-950 dark:text-white group-hover:underline">Opportunities</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">Brand briefs &amp; gigs</p>
              </div>
            </Link>
          </div>

          {!isPremium && (
            <Link
              to="/upgrade"
              className="block rounded-2xl bg-[#09090B] text-white border border-[#D4F636]/40 p-4 hover:border-[#D4F636] transition-colors"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-[#D4F636] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Lifetime Premium</span>
                  </p>
                  <p className="text-xs text-zinc-300 truncate">
                    One-time {formattedPrice} &middot; Unlock full kits &amp; community
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#D4F636] shrink-0" />
              </div>
            </Link>
          )}

          {/* Feedback Card */}
          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-2xl p-5 flex items-center justify-between gap-3 shadow-2xs transition-colors">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-950 dark:text-white">Academy Feedback</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                Tell us what workflows to add next
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("pathivo_open_feedback"))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-100 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
