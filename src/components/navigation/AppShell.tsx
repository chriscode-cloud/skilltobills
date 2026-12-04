import React from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { AuthUser, isUserAdmin } from "../../lib/auth";
import { LmsSidebar } from "../lms/LmsSidebar";
import { LearnerFeedbackPopup } from "../feedback/LearnerFeedbackPopup";
import { findCourseBySlugOrId } from "../lms/courseUtils";
import { LMS_COURSES } from "../lms/lmsData";
import { getUserProgressCache, EVENT_PROGRESS_SYNCED } from "../../lib/progressSync";

interface AppShellProps {
  currentUser: AuthUser;
  onLogout: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({ currentUser, onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();

  // Determine active track from URL or user profile
  const rawTrackSlug = location.pathname.startsWith("/learn/")
    ? location.pathname.replace("/learn/", "").split("/")[0]
    : currentUser.track || "ai-virtual-influencers";

  const activeCourse = findCourseBySlugOrId(rawTrackSlug) || LMS_COURSES[0];

  const [trackCompletedCount, setTrackCompletedCount] = React.useState(0);
  const [totalCompletedCount, setTotalCompletedCount] = React.useState(0);
  const [showAutoFeedback, setShowAutoFeedback] = React.useState(false);

  React.useEffect(() => {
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

  // Automated pop up in dashboard / syllabus if learner has completed 2+ lessons
  React.useEffect(() => {
    const hasSubmitted =
      localStorage.getItem(`pathivo_feedback_${activeCourse.slug}`) ||
      localStorage.getItem("pathivo_feedback_submitted_v2") ||
      localStorage.getItem(`skill2bills_feedback_${activeCourse.slug}`) ||
      localStorage.getItem("skill2bills_feedback_submitted_v2");
    const hasDismissedInSession = sessionStorage.getItem(`pathivo_dismissed_${activeCourse.slug}`);
    if ((trackCompletedCount >= 2 || totalCompletedCount >= 2) && !hasSubmitted && !hasDismissedInSession) {
      const timer = setTimeout(() => {
        setShowAutoFeedback(true);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [trackCompletedCount, totalCompletedCount, activeCourse.slug]);

  // Manual feedback modal opener from sidebar or dashboard
  React.useEffect(() => {
    const handleOpenFeedback = () => setShowAutoFeedback(true);
    window.addEventListener("pathivo_open_feedback", handleOpenFeedback);
    return () => window.removeEventListener("pathivo_open_feedback", handleOpenFeedback);
  }, []);

  const currentTab: "dashboard" | "course" | "resources" | "community" | "settings" =
    location.pathname.startsWith("/learn")
      ? "course"
      : location.pathname.startsWith("/settings")
      ? "settings"
      : location.pathname === "/resources"
      ? "resources"
      : "dashboard";

  const handleSelectTab = (tab: "dashboard" | "course" | "resources" | "community" | "settings") => {
    const userTrack = currentUser.track || "ai-virtual-influencers";
    if (tab === "dashboard") navigate("/dashboard");
    else if (tab === "course") navigate(`/learn/${userTrack}`);
    else if (tab === "settings") navigate("/settings/profile");
    else if (tab === "resources") navigate(`/learn/${userTrack}`);
  };

  const handleUserLogout = async () => {
    await onLogout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col font-sans selection:bg-[#D4F636] selection:text-black">
      <div className="flex-1 flex flex-col md:flex-row min-w-0">
        <LmsSidebar
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          onExit={() => navigate("/")}
          onLogout={handleUserLogout}
          userEmail={currentUser.email}
          isAdmin={isUserAdmin(currentUser)}
        />
        <main className="flex-1 min-w-0 overflow-y-auto bg-black min-h-screen relative">
          <Outlet />
        </main>
      </div>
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
