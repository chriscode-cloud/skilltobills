import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Play, CheckCircle2, BookOpen, Clock, ChevronDown, ChevronUp, Lock } from "lucide-react";
import { AuthUser } from "../../lib/auth";
import { usePageMeta } from "../../hooks/usePageMeta";
import { useMembership } from "../../hooks/useMembership";
import { PremiumLockCard } from "../membership/UpgradePage";
import { findCourseBySlugOrId } from "./courseUtils";
import { getUserProgressCache, syncUserProgress, getContinueLesson, EVENT_PROGRESS_SYNCED } from "../../lib/progressSync";

interface ProgrammeOverviewPageProps {
  currentUser?: AuthUser | null;
}

export const ProgrammeOverviewPage: React.FC<ProgrammeOverviewPageProps> = ({ currentUser }) => {
  const { programme } = useParams<{ programme: string }>();

  const course = findCourseBySlugOrId(programme);
  usePageMeta(course.title, course.description, { noIndex: true });

  const { isPremium, isLessonFreePreview, canAccessTrack } = useMembership();

  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(() => {
    return getUserProgressCache().completedLessonIds;
  });
  const [lastActiveLessonId, setLastActiveLessonId] = useState<string | null>(() => {
    return getUserProgressCache().lastActiveLessonId || null;
  });
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    course.modules.forEach((m) => {
      initial[m.id] = true;
    });
    return initial;
  });

  useEffect(() => {
    const initial: Record<string, boolean> = {};
    course.modules.forEach((m) => {
      initial[m.id] = true;
    });
    setExpandedModules(initial);
  }, [course.id]);

  useEffect(() => {
    let isMounted = true;
    syncUserProgress(currentUser).then((res) => {
      if (isMounted) {
        setCompletedLessonIds(res.completedLessonIds);
        setLastActiveLessonId(res.lastActiveLessonId);
      }
    });

    const handleSynced = (e: any) => {
      if (e.detail?.completedLessonIds) {
        setCompletedLessonIds(e.detail.completedLessonIds);
      }
      if (e.detail?.lastActiveLessonId) {
        setLastActiveLessonId(e.detail.lastActiveLessonId);
      }
    };

    window.addEventListener(EVENT_PROGRESS_SYNCED, handleSynced);
    return () => {
      isMounted = false;
      window.removeEventListener(EVENT_PROGRESS_SYNCED, handleSynced);
    };
  }, [currentUser]);

  const toggleModule = (modId: string) => {
    setExpandedModules((prev) => ({
      ...prev,
      [modId]: !prev[modId],
    }));
  };

  const allLessons = course.modules.flatMap((m) => m.lessons);
  const nextLesson = getContinueLesson(course.slug, completedLessonIds, lastActiveLessonId);
  const totalCompleted = allLessons.filter((l) => completedLessonIds.includes(l.id)).length;
  const totalPercentage = allLessons.length > 0 ? Math.round((totalCompleted / allLessons.length) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-8 animate-fade-in">
      <Link
        to="/learn"
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to My Programmes</span>
      </Link>

      {/* Header Banner */}
      <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-10 shadow-2xs space-y-4 transition-colors">
        {course.isComingSoon && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-medium flex items-center gap-3">
            <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{course.comingSoonMessage || "This track is currently under production and launching soon!"}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 font-medium tabular-nums">
          <span>{course.badge}</span>
          <span aria-hidden="true">&middot;</span>
          <span>
            {totalCompleted} of {allLessons.length} lessons finished ({totalPercentage}%)
          </span>
          <span aria-hidden="true">&middot;</span>
          {isPremium ? (
            <span className="text-slate-900 dark:text-[#D4F636] font-semibold">Lifetime Premium Active</span>
          ) : canAccessTrack(course.slug) ? (
            <span>Free Starter Preview Included</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-[#D4F636] font-semibold">
              <Lock className="w-3 h-3" />
              <span>Free Video Previews &middot; Premium Toolkits</span>
            </span>
          )}
        </div>

        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white tracking-tight text-balance">
          {course.title}
        </h1>
        <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-3xl leading-relaxed">
          {course.description}
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          {course.isComingSoon ? (
            <Link
              to="/learn/ai-virtual-influencers"
              className="py-3 px-6 rounded-xl bg-[#D4F636] hover:bg-[#c2e42b] text-black font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Explore AI Influencer Masterclass &rarr;</span>
            </Link>
          ) : (
            <Link
              to={`/learn/${course.slug}/${nextLesson.id}`}
              className="py-3 px-6 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c2e42b] text-white dark:text-black font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{totalCompleted > 0 ? "Resume Learning" : "Start First Lesson"}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Modules List (Yellow Header + White Dropdown) */}
      <div className="space-y-5">
        <h2 className="text-xl font-extrabold text-slate-950 dark:text-white tracking-tight flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-slate-700 dark:text-[#D4F636]" />
          <span>Curriculum Modules</span>
        </h2>

        <div className="space-y-4">
          {course.modules.map((mod, modIdx) => {
            const modLessons = mod.lessons;
            const modCompleted = modLessons.filter((l) => completedLessonIds.includes(l.id)).length;
            const isExpanded = expandedModules[mod.id] ?? true;

            return (
              <div
                key={mod.id}
                className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-zinc-800 bg-white shadow-2xs"
              >
                {/* Yellow Card Header */}
                <button
                  type="button"
                  onClick={() => toggleModule(mod.id)}
                  aria-expanded={isExpanded}
                  className="w-full bg-[#D4F636] hover:bg-[#c2e42b] px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#09090B] text-[#FACC15] flex items-center justify-center text-xs font-extrabold tabular-nums shrink-0">
                      {modIdx + 1}
                    </span>
                    <h3 className="font-bold text-base text-slate-950 truncate">{mod.title}</h3>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {modCompleted} / {modLessons.length} done
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-950" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-950" />
                    )}
                  </div>
                </button>

                {/* White Dropdown */}
                {isExpanded && (
                  <div className="bg-white divide-y divide-slate-100">
                    {modLessons.map((les) => {
                      const isDone = completedLessonIds.includes(les.id);
                      const globalIdx = allLessons.findIndex((item) => item.id === les.id);
                      const hasFreeExtras = isLessonFreePreview(course.slug, les.id, globalIdx);
                      const showKitLock = !isPremium && !hasFreeExtras;

                      return (
                        <Link
                          key={les.id}
                          to={`/learn/${course.slug}/${les.id}`}
                          className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-slate-50 transition-colors group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 pr-4">
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                isDone
                                  ? "bg-[#D4F636] text-slate-950"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </div>
                            <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-slate-950 truncate">
                              {les.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {showKitLock && (
                              <span
                                title="Free lesson video · Materials & quiz unlocked with Lifetime Premium"
                                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-500"
                              >
                                <Lock className="w-3 h-3 text-amber-600" />
                                <span>Premium kit</span>
                              </span>
                            )}
                            {les.duration && (
                              <span className="text-xs text-slate-500 tabular-nums flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {les.duration}
                              </span>
                            )}
                            <Play className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-950 transition-colors" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {!isPremium && (
        <PremiumLockCard
          compact
          intendedPath={`/learn/${course.slug}`}
          title={`Unlock all ${course.title} materials, prompts, and quizzes`}
          description="Embedded lesson videos remain free to watch. Upgrade once for Lifetime Premium to unlock full downloadable toolkits, assessments, Community, Resources, and Opportunities."
        />
      )}
    </div>
  );
};
