import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Play, Sparkles, BookOpen, Lock } from "lucide-react";
import { AuthUser } from "../../lib/auth";
import { getUserEnrolledCourses } from "./courseUtils";
import { usePageMeta } from "../../hooks/usePageMeta";
import { useMembership } from "../../hooks/useMembership";
import { PremiumLockCard } from "../membership/UpgradePage";
import { getUserProgressCache, syncUserProgress, EVENT_PROGRESS_SYNCED } from "../../lib/progressSync";

interface MyProgrammesPageProps {
  currentUser?: AuthUser | null;
}

export const MyProgrammesPage: React.FC<MyProgrammesPageProps> = ({ currentUser }) => {
  usePageMeta("My Learning Programmes", "Your enrolled track, active modules, and lesson completion status.", {
    noIndex: true,
  });

  const { isPremium, canAccessTrack } = useMembership();

  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(() => {
    return getUserProgressCache().completedLessonIds;
  });

  useEffect(() => {
    let isMounted = true;
    syncUserProgress(currentUser).then((res) => {
      if (isMounted) {
        setCompletedLessonIds(res.completedLessonIds);
      }
    });

    const handleSynced = (e: any) => {
      if (e.detail?.completedLessonIds) {
        setCompletedLessonIds(e.detail.completedLessonIds);
      }
    };

    window.addEventListener(EVENT_PROGRESS_SYNCED, handleSynced);
    return () => {
      isMounted = false;
      window.removeEventListener(EVENT_PROGRESS_SYNCED, handleSynced);
    };
  }, [currentUser]);

  const enrolledCourses = getUserEnrolledCourses(currentUser);

  return (
    <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-7 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight text-balance">
          My Enrolled Programme
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1">
          Your primary focus track selected during onboarding.
        </p>
      </div>

      <div className="space-y-6">
        {enrolledCourses.length === 0 ? (
          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-8 text-center space-y-4 shadow-2xs">
            <div className="w-12 h-12 rounded-2xl bg-[#FACC15] text-slate-950 flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-slate-950 dark:text-white">No Focus Track Selected</h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
              You have not chosen your primary learning track yet. Complete onboarding to unlock your customized curriculum.
            </p>
            <div className="pt-2 flex justify-center">
              <Link
                to="/onboarding"
                className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c2e42b] text-white dark:text-black font-bold text-xs transition-colors"
              >
                Start Onboarding &rarr;
              </Link>
            </div>
          </div>
        ) : (
          enrolledCourses.map((course) => {
            const allLessons = course.modules.flatMap((m) => m.lessons);
            const completedCount = allLessons.filter((l) =>
              completedLessonIds.includes(l.id)
            ).length;
            const percentage = allLessons.length > 0
              ? Math.round((completedCount / allLessons.length) * 100)
              : 0;

            const nextLesson = allLessons.find((l) => !completedLessonIds.includes(l.id)) || allLessons[0];
            const trackIncludedInFree = canAccessTrack(course.slug);

            return (
              <div
                key={course.id}
                className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-3 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 font-medium tabular-nums">
                    <BookOpen className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                    <span>{course.modules.length} modules</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{allLessons.length} lessons</span>
                    <span aria-hidden="true">&middot;</span>
                    {isPremium ? (
                      <span className="text-slate-900 dark:text-[#D4F636] font-semibold">Full Access</span>
                    ) : trackIncludedInFree ? (
                      <span className="text-slate-700 dark:text-zinc-300 font-semibold">Starter Track Included</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-[#D4F636] font-semibold">
                        <Lock className="w-3 h-3" />
                        <span>Preview Videos · Full Kits Premium</span>
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tracking-tight">
                    {course.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {course.description}
                  </p>

                  {/* Progress bar */}
                  <div className="pt-2 max-w-md">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 mb-1.5 tabular-nums">
                      <span>{completedCount} of {allLessons.length} lessons completed</span>
                      <span className="font-bold text-slate-950 dark:text-[#D4F636]">{percentage}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#D4F636] transition-all rounded-full"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <Link
                    to={`/learn/${course.slug}`}
                    className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border dark:border-zinc-800 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                  >
                    View Syllabus
                  </Link>
                  <Link
                    to={`/learn/${course.slug}/${nextLesson.id}`}
                    className="py-2.5 px-5 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c2e42b] text-white dark:text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{percentage > 0 ? "Resume Learning" : "Start Track"}</span>
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      {!isPremium && (
        <PremiumLockCard
          compact
          intendedPath="/learn"
          title="Unlock the complete Pathivo creator library with one lifetime payment"
          description="Keep watching starter lessons free anytime. Upgrade once to unlock every lesson toolkit, prompt pack, quiz, Creator Community channel, Learning Resources vault, and Opportunities board."
        />
      )}
    </div>
  );
};
