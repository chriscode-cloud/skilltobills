import React from "react";
import { Link } from "react-router-dom";
import {
  LayoutGrid,
  BookOpen,
  GraduationCap,
  MessageSquare,
  FolderOpen,
  Briefcase,
  Sparkles,
  Lock,
  Settings,
  LogOut,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "../BrandLogo";
import { useMembership } from "../../hooks/useMembership";

export type LmsNavTab =
  | "dashboard"
  | "course"
  | "programmes"
  | "community"
  | "resources"
  | "opportunities"
  | "upgrade"
  | "settings";

interface LmsSidebarProps {
  currentTab: LmsNavTab;
  activeCourseSlug: string;
  onOpenFeedback: () => void;
  onLogout?: () => void;
  isAdmin?: boolean;
}

export const LmsSidebar: React.FC<LmsSidebarProps> = ({
  currentTab,
  activeCourseSlug,
  onOpenFeedback,
  onLogout,
  isAdmin = false,
}) => {
  const { isPremium } = useMembership();

  return (
    <aside className="hidden md:flex w-[72px] bg-white dark:bg-[#0D0D10] border-r border-slate-200/80 dark:border-zinc-800/80 flex-col items-center justify-between py-5 shrink-0 sticky top-0 h-screen z-30 font-sans transition-colors">
      <div className="flex flex-col items-center gap-6">
        <Link
          to="/"
          title="Pathivo Homepage"
          aria-label="Pathivo Homepage"
          className="w-11 h-11 rounded-2xl bg-[#09090B] border border-black/10 dark:border-zinc-800 flex items-center justify-center hover:scale-105 transition-transform shadow-2xs overflow-hidden"
        >
          <BrandLogo className="w-10 h-10" />
        </Link>

        <nav className="flex flex-col items-center gap-2" aria-label="Academy navigation">
          <Link
            to="/dashboard"
            title="Dashboard"
            aria-label="Dashboard"
            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
              currentTab === "dashboard"
                ? "bg-[#D4F636] text-black shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
          </Link>

          <Link
            to={`/learn/${activeCourseSlug}`}
            title="Active Curriculum"
            aria-label="Active Curriculum"
            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
              currentTab === "course"
                ? "bg-[#D4F636] text-black shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
            }`}
          >
            <BookOpen className="w-5 h-5" />
          </Link>

          <Link
            to="/learn"
            title="My Programmes"
            aria-label="My Programmes"
            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
              currentTab === "programmes"
                ? "bg-[#D4F636] text-black shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
            }`}
          >
            <GraduationCap className="w-5 h-5" />
          </Link>

          <Link
            to="/community"
            title={isPremium ? "Creator Community" : "Creator Community (Lifetime Premium)"}
            aria-label="Creator Community"
            className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
              currentTab === "community"
                ? "bg-[#D4F636] text-black shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            {!isPremium && (
              <Lock className="w-2.5 h-2.5 absolute bottom-1.5 right-1.5 text-amber-500 dark:text-[#D4F636]" />
            )}
          </Link>

          <Link
            to="/resources"
            title={isPremium ? "Learning Resources" : "Learning Resources (Lifetime Premium)"}
            aria-label="Learning Resources"
            className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
              currentTab === "resources"
                ? "bg-[#D4F636] text-black shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
            }`}
          >
            <FolderOpen className="w-5 h-5" />
            {!isPremium && (
              <Lock className="w-2.5 h-2.5 absolute bottom-1.5 right-1.5 text-amber-500 dark:text-[#D4F636]" />
            )}
          </Link>

          <Link
            to="/opportunities"
            title={isPremium ? "Creator Opportunities" : "Creator Opportunities (Lifetime Premium)"}
            aria-label="Creator Opportunities"
            className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
              currentTab === "opportunities"
                ? "bg-[#D4F636] text-black shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
            }`}
          >
            <Briefcase className="w-5 h-5" />
            {!isPremium && (
              <Lock className="w-2.5 h-2.5 absolute bottom-1.5 right-1.5 text-amber-500 dark:text-[#D4F636]" />
            )}
          </Link>

          {!isPremium && (
            <Link
              to="/upgrade"
              title="Upgrade to Lifetime Premium"
              aria-label="Upgrade to Lifetime Premium"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                currentTab === "upgrade"
                  ? "bg-[#D4F636] text-black shadow-2xs"
                  : "bg-[#D4F636]/15 text-slate-900 dark:text-[#D4F636] hover:bg-[#D4F636] hover:text-black"
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </Link>
          )}

          <Link
            to="/settings/profile"
            title="Account Settings"
            aria-label="Account Settings"
            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
              currentTab === "settings"
                ? "bg-[#D4F636] text-black shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
            }`}
          >
            <Settings className="w-5 h-5" />
          </Link>

          {isAdmin && (
            <Link
              to="/admin"
              title="Admin Portal"
              aria-label="Admin Portal"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-900 hover:bg-[#D4F636] hover:text-black dark:hover:bg-[#D4F636] dark:hover:text-black transition-colors"
            >
              <ShieldCheck className="w-5 h-5" />
            </Link>
          )}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onOpenFeedback}
          title="Share Academy Feedback"
          aria-label="Share Academy Feedback"
          className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-5 h-5" />
        </button>

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
          </button>
        )}
      </div>
    </aside>
  );
};
