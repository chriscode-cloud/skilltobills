import React, { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Play,
  Menu,
  X,
  Sparkles,
  BookOpen,
  Check,
  HelpCircle,
  MessageSquare,
  Search,
  Share2,
  Clock,
  LayoutGrid,
  GraduationCap,
  Settings,
  ExternalLink,
  Calendar,
  Sun,
  Moon,
  Lock,
  FolderOpen,
  Briefcase,
} from "lucide-react";
import { Course, Lesson } from "./types";
import { AuthUser } from "../../lib/auth";
import { usePageMeta } from "../../hooks/usePageMeta";
import { useTheme } from "../../hooks/useTheme";
import { useMembership } from "../../hooks/useMembership";
import { PremiumLockCard } from "../membership/UpgradePage";
import { findCourseBySlugOrId, getSafeEmbedUrl } from "./courseUtils";
import { LearnerFeedbackPopup } from "../feedback/LearnerFeedbackPopup";
import { StructuredLessonContent } from "./StructuredLessonContent";
import { BrandLogo } from "../BrandLogo";
import {
  recordLessonOpen,
  recordLessonComplete,
  recordLessonIncomplete,
} from "../../lib/superbase/courses";
import { getUserProgressCache, syncUserProgress, EVENT_PROGRESS_SYNCED } from "../../lib/progressSync";

const ENFORCE_SEQUENTIAL_UNLOCKING = false;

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

interface LessonPlayerPageProps {
  currentUser?: AuthUser | null;
}

export const LessonPlayerPage: React.FC<LessonPlayerPageProps> = ({ currentUser }) => {
  const { programme, lesson: lessonParam } = useParams<{ programme: string; lesson: string }>();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { isDark, toggleTheme } = useTheme();
  const { isPremium, canAccessLessonExtras } = useMembership();

  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(() => {
    return getUserProgressCache().completedLessonIds;
  });

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"description" | "materials" | "test">("description");
  const [searchQuery, setSearchQuery] = useState("");
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const course: Course = findCourseBySlugOrId(programme);

  const allLessonsWithModule = useMemo(
    () =>
      course.modules.flatMap((m) =>
        m.lessons.map((l) => ({ ...l, moduleTitle: m.title, moduleId: m.id }))
      ),
    [course]
  );

  const activeIndex = allLessonsWithModule.findIndex((l) => l.id === lessonParam);
  const currentLesson = activeIndex !== -1 ? allLessonsWithModule[activeIndex] : allLessonsWithModule[0];
  const prevLesson = activeIndex > 0 ? allLessonsWithModule[activeIndex - 1] : null;
  const nextLesson = activeIndex + 1 < allLessonsWithModule.length ? allLessonsWithModule[activeIndex + 1] : null;

  const trackCompletedCount = useMemo(
    () => allLessonsWithModule.filter((l) => completedLessonIds.includes(l.id)).length,
    [allLessonsWithModule, completedLessonIds]
  );

  const totalProgressPct =
    allLessonsWithModule.length > 0
      ? Math.round((trackCompletedCount / allLessonsWithModule.length) * 100)
      : 0;

  const totalCourseDuration = useMemo(
    () => formatTotalCourseDuration(allLessonsWithModule),
    [allLessonsWithModule]
  );

  // Accordion expand state: open current lesson's module by default
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (currentLesson?.moduleId) {
      initial[currentLesson.moduleId] = true;
    } else if (course.modules[0]) {
      initial[course.modules[0].id] = true;
    }
    return initial;
  });

  useEffect(() => {
    if (currentLesson?.moduleId) {
      setExpandedModules((prev) => ({
        ...prev,
        [currentLesson.moduleId]: true,
      }));
    }
  }, [currentLesson?.moduleId]);

  const toggleModule = (modId: string) => {
    setExpandedModules((prev) => ({
      ...prev,
      [modId]: !prev[modId],
    }));
  };

  // Keyboard shortcut Cmd/Ctrl + K to focus lesson search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const [showFeedbackModal, setShowFeedbackModal] = useState(false);

  useEffect(() => {
    const hasSubmitted =
      localStorage.getItem(`pathivo_feedback_${course.slug}`) ||
      localStorage.getItem("pathivo_feedback_submitted_v2");
    const hasDismissedInSession = sessionStorage.getItem(`pathivo_dismissed_${course.slug}`);
    if ((trackCompletedCount >= 2 || completedLessonIds.length >= 2) && !hasSubmitted && !hasDismissedInSession) {
      const timer = setTimeout(() => {
        setShowFeedbackModal(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [trackCompletedCount, completedLessonIds.length, course.slug]);

  usePageMeta(`${currentLesson.title} | ${course.title}`, undefined, { noIndex: true });

  useEffect(() => {
    let isMounted = true;
    syncUserProgress(currentUser).then((res) => {
      if (isMounted && res.completedLessonIds) {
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

  useEffect(() => {
    setQuizAnswer(null);
    setQuizSubmitted(false);
    setActiveTab("description");
    window.scrollTo({ top: 0, behavior: "instant" });

    if (currentLesson?.id) {
      recordLessonOpen(currentLesson.id, course.slug, currentUser).catch(() => {});
    }
  }, [currentLesson.id, course.slug, currentUser]);

  const isCompleted = completedLessonIds.includes(currentLesson.id);

  const handleToggleComplete = async () => {
    let nextCompleted: string[];
    if (isCompleted) {
      nextCompleted = completedLessonIds.filter((id) => id !== currentLesson.id);
      await recordLessonIncomplete(currentLesson.id, course.slug, currentUser).catch(() => {});
    } else {
      nextCompleted = [...completedLessonIds, currentLesson.id];
      await recordLessonComplete(currentLesson.id, course.slug, currentUser).catch(() => {});

      const nextTrackCount = allLessonsWithModule.filter((l) => nextCompleted.includes(l.id)).length;
      if (nextTrackCount >= 2 || nextCompleted.length >= 2) {
        const hasSubmitted =
          localStorage.getItem(`pathivo_feedback_${course.slug}`) ||
          localStorage.getItem("pathivo_feedback_submitted_v2");
        const hasDismissedInSession = sessionStorage.getItem(`pathivo_dismissed_${course.slug}`);
        if (!hasSubmitted && !hasDismissedInSession) {
          setShowFeedbackModal(true);
        }
      }
    }

    setCompletedLessonIds(nextCompleted);
    localStorage.setItem(
      "pathivo_lms_progress_v2",
      JSON.stringify({ completedLessonIds: nextCompleted, lastActiveLessonId: currentLesson.id })
    );
  };

  const handleShareLesson = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const isLessonLocked = (idx: number) => {
    if (!ENFORCE_SEQUENTIAL_UNLOCKING || idx === 0) return false;
    const previousLesson = allLessonsWithModule[idx - 1];
    return !completedLessonIds.includes(previousLesson.id);
  };

  const safeVideoUrl = getSafeEmbedUrl(currentLesson.videoUrl);

  // Filter curriculum modules by search query
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (!normalizedQuery) return course.modules;
    return course.modules
      .map((mod) => {
        const modMatches = mod.title.toLowerCase().includes(normalizedQuery);
        const matchingLessons = modMatches
          ? mod.lessons
          : mod.lessons.filter((l) => l.title.toLowerCase().includes(normalizedQuery));
        return { ...mod, lessons: matchingLessons };
      })
      .filter((mod) => mod.lessons.length > 0);
  }, [course.modules, normalizedQuery]);

  // Materials count for tab label
  const materialsCount = useMemo(() => {
    const base = currentLesson.resources?.length || 0;
    if (currentLesson.id === "les-ai-2") return base + 6;
    if (currentLesson.id === "les-ai-3") return base + 4;
    if (currentLesson.id === "les-ai-4") return base + 5;
    if (currentLesson.id === "les-ai-9") return base + 2;
    return base;
  }, [currentLesson.id, currentLesson.resources]);

  const userDisplayName =
    currentUser?.name || currentUser?.email?.split("@")[0] || "Creator";
  const userInitial = userDisplayName.charAt(0).toUpperCase();
  const safeLessonIndex = activeIndex >= 0 ? activeIndex : 0;
  const materialsAllowed = canAccessLessonExtras(course.slug, currentLesson.id, safeLessonIndex, "materials");
  const quizAllowed = canAccessLessonExtras(course.slug, currentLesson.id, safeLessonIndex, "quiz");

  // Custom Description renderers for rich bespoke lessons (light-mode editorial styling)
  const renderDescriptionBody = () => {
    if (currentLesson.id === "les-ai-1") {
      return (
        <div className="space-y-7 max-w-3xl">
          <p className="text-[15px] sm:text-base text-slate-700 dark:text-zinc-300 leading-[1.7]">
            This foundational lesson explores the rapid evolution of virtual creators and breaks down how modern generative models allow creators to build 24/7 scalable AI influencers. Rather than treating an AI persona as simple viral content, successful creators treat them as automated digital assets that solve specific audience problems and capture leads.
          </p>

          <div className="space-y-5 pt-2">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              Key Takeaways &amp; Chapter Breakdown
            </h3>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                1. The Technological Paradigm Shift
              </h4>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 space-y-1">
                  <span className="text-sm font-bold text-slate-950 dark:text-white block">Model Breakthroughs</span>
                  <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                    Recent generative updates have eliminated legacy issues like robotic speech, unnatural lip-sync, and uncanny facial expressions.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200/80 dark:border-zinc-800 space-y-1">
                  <span className="text-sm font-bold text-slate-950 dark:text-white block">Scalability</span>
                  <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                    AI influencers operate as digital extensions that can publish daily across platforms (Instagram, TikTok, YouTube Shorts) with zero physical filming.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                2. Real-World Case Studies &amp; Personas
              </h4>
              <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Lifestyle &amp; Wealth Personas: </strong>
                    High-engagement profiles (e.g., Omar Wisman, Jing Chen) leverage aspirational storytelling to sell courses, software, or digital products via bio links.
                  </p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Niche Habit &amp; Transformation Personas: </strong>
                    Accounts focused on physical fitness or self-improvement drive multi-million view virality by tapping into dramatic transformation arcs.
                  </p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Archetype Niches: </strong>
                    Storytelling and wisdom-driven accounts (e.g., philosophical or spiritual personas) generate massive organic reach by creating emotional connections.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                3. The 3 Archetypes of AI Influencers
              </h4>
              <div className="space-y-3 text-[15px] text-slate-700 dark:text-zinc-300">
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-950 dark:text-white">Archetype 1: Entertainment</p>
                    <p className="text-sm text-slate-600 dark:text-zinc-400">Focus: Memes, funny clips, viral stories &middot; Reach: Very High &middot; Monetization: Low</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-950 dark:text-white">Archetype 2: Aesthetic / Lifestyle</p>
                    <p className="text-sm text-slate-600 dark:text-zinc-400">Focus: Visual models, fashion, aesthetic renders &middot; Reach: High &middot; Monetization: Moderate</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-950 dark:text-white">Archetype 3: Problem-Solving (Recommended)</p>
                    <p className="text-sm text-slate-700 dark:text-zinc-300 font-medium">Focus: Targeted advice (dating, finance, fitness, habits) &middot; Reach: Targeted/Niche &middot; Monetization: Extremely High</p>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F7FCE6] dark:bg-[#161B0A] border border-[#D4F636]/75 dark:border-[#D4F636]/35 text-sm text-slate-800 dark:text-lime-100 leading-relaxed mt-3">
                <strong className="font-bold text-slate-950 dark:text-[#D4F636]">Strategic Rule: </strong>
                Always build around a Problem-Solving Archetype. High-intent views that solve a specific problem are significantly more valuable than generic viral views.
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              Why 99% of AI Influencers Fail
            </h3>
            <div className="space-y-2.5">
              <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 text-sm text-slate-700 dark:text-rose-100 leading-relaxed">
                <strong className="font-semibold text-slate-950 dark:text-white">Generic Quality: </strong>
                Relying on default prompts results in generic faces, unnatural vocal cadences, and recycled scripts that viewers scroll past immediately.
              </div>
              <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 text-sm text-slate-700 dark:text-rose-100 leading-relaxed">
                <strong className="font-semibold text-slate-950 dark:text-white">Lack of Direction: </strong>
                Posting random, disconnected topics instead of sticking to a tight niche persona destroys audience retention and platform authority.
              </div>
              <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 text-sm text-slate-700 dark:text-rose-100 leading-relaxed">
                <strong className="font-semibold text-slate-950 dark:text-white">Chasing Views Instead of Systems: </strong>
                Treating the page as &ldquo;content-first&rdquo; rather than a structured conversion funnel with a clear CTA results in zero revenue.
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (currentLesson.id === "les-ai-2") {
      return (
        <div className="space-y-7 max-w-3xl">
          <p className="text-[15px] sm:text-base text-slate-700 dark:text-zinc-300 leading-[1.7]">
            A photorealistic face is no longer enough to build a profitable virtual creator. Today, winning AI influencers are built around a distinct personality, a dedicated niche, and content that consistently solves a real-world problem for a specific target audience. Establishing two core anchor photos—a face close-up and a full-body shot—locks in 100% character consistency across every future post.
          </p>

          <div className="space-y-5 pt-2">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              Key Takeaways &amp; Step-by-Step Breakdown
            </h3>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                1. The Modern AI Influencer Paradigm Shift
              </h4>
              <div className="space-y-2.5">
                <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 text-sm text-slate-700 dark:text-rose-100">
                  <strong className="font-semibold text-rose-800 dark:text-rose-300">The Old Formula (Obsolete): </strong>
                  Generating an attractive face, posting random aesthetic photos, and hoping for viral attention.
                </div>
                <div className="p-4 rounded-2xl bg-[#F7FCE6] dark:bg-[#161B0A] border border-[#D4F636]/75 dark:border-[#D4F636]/35 text-sm text-slate-800 dark:text-lime-100">
                  <strong className="font-semibold text-slate-950 dark:text-[#D4F636]">The New Formula (High-Converting): </strong>
                  Pairing a recognizable character identity with problem-solving content (educational or specialized niche) that gives viewers immediate value.
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                2. Niche Selection &amp; Competitor Research
              </h4>
              <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Educational &amp; Problem-Solving Niches (Recommended): </strong>
                    Health, fitness, wealth, finance, relationships, and self-improvement. They offer higher conversion rates and multiple monetization channels.
                  </p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Entertainment Niches: </strong>
                    Storytelling, scary stories, comedy, travel, and history. High view potential, but harder to monetize directly.
                  </p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Competitor Outlier Research: </strong>
                    Study top accounts in your target niche. Analyze their profile structure, bio call-outs, and outlier videos that generated 5x–10x their average views.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                3. Base Character Design &amp; Prompt Extraction
              </h4>
              <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Visual Inspiration (Pinterest): </strong>
                    Search for real human archetypes fitting your concept and examine lighting, clothing texture, skin detail, and age characteristics.
                  </p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">LLM Prompt Extraction (ChatGPT / Claude): </strong>
                    Upload your reference inspiration image and instruct the model to extract facial structure, skin texture, lighting parameters, and lens details into a master prompt.
                  </p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Generating the First Face Anchor: </strong>
                    Input the generated master prompt into Midjourney, OpenArt AI, or Flux and render a 1:1 square close-up face shot on a neutral background.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                4. Establishing 100% Character Consistency
              </h4>
              <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <div className="leading-[1.65]">
                    <p>
                      <strong className="font-semibold text-slate-950 dark:text-white">The Two-Anchor System: </strong>
                      Prevent facial drift across generations with two foundational reference images:
                    </p>
                    <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">Anchor 1: High-resolution close-up face shot.</p>
                    <p className="text-sm text-slate-600 dark:text-zinc-400">Anchor 2: Full-body shot using Anchor 1 as the visual face reference.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]">
                    <strong className="font-semibold text-slate-950 dark:text-white">Generating Lifestyle Variations: </strong>
                    Use both anchor images together to generate 5–10 close-up and waist-up variations in different settings while preserving facial geometry.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                5. 4-Step Social Account Setup &amp; Bio Optimization
              </h4>
              <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Step 1: Profile Picture: </strong>Clear, realistic close-up shot of your character smiling warmly.</p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Step 2: Searchable Name Field: </strong>Use a human handle (@julian.wellness) and put your exact topic in the Name field.</p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Step 3: Targeted Bio Hook: </strong>Call out your exact target audience in line one.</p>
                </div>
                <div className="flex gap-3">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                  <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Step 4: DM Trigger Automation &amp; Compliance: </strong>End your bio with a keyword DM CTA and enable the platform AI Creator disclosure label.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (currentLesson.id === "les-ai-3") {
      return (
        <div className="space-y-7 max-w-3xl">
          <p className="text-[15px] sm:text-base text-slate-700 dark:text-zinc-300 leading-[1.7]">
            Publishing AI content requires adherence to evolving international regulations, disclosure mandates, and intellectual property standards. Understanding watermarking rules, creator disclosures, and legal boundaries prevents account penalties, copyright disputes, and regulatory enforcement.
          </p>

          <div className="space-y-5 pt-2">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              Key Takeaways &amp; Step-by-Step Breakdown
            </h3>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">1. AI Content Marking &amp; Watermarking Laws</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Mandatory AI Labelling: </strong>Regulatory bodies (including the EU AI Act) mandate that AI-generated visual, audio, and text media carry detectable markers or digital watermarks.</p>
              </div>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Provenance Standards: </strong>Platforms and creators integrate C2PA/CR metadata or visual overlays to distinguish synthetic media from authentic footage.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">2. Disclosure &amp; Platform Compliance</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Native Toggles: </strong>Always activate platform-native AI disclosure tags (YouTube, Meta, TikTok) before publishing.</p>
              </div>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Clear Consumer Disclosures: </strong>Sponsored AI posts or synthetic brand ambassadors must feature explicit disclosures (#AIgenerated, #ad) prominently.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">3. Copyright &amp; Rights of Publicity</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">IP Restrictions: </strong>Avoid cloning real human voices, faces, or likenesses without explicit written consent.</p>
              </div>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Commercial Authorization: </strong>Ensure all training assets, prompts, and software used possess commercial distribution rights.</p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (currentLesson.id === "les-ai-4") {
      return (
        <div className="space-y-7 max-w-3xl">
          <p className="text-[15px] sm:text-base text-slate-700 dark:text-zinc-300 leading-[1.7]">
            The core process of creating a consistent AI influencer revolves around generating a multi-angle character board to serve as a persistent reference image, paired with scene swapping and free 4K upscaling to generate unlimited photorealistic content.
          </p>

          <div className="space-y-5 pt-2">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              Step-by-Step Summary
            </h3>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">1. Style &amp; Prompt Extraction (Pinterest Method)</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]">Find a reference image on Pinterest that reflects your desired character aesthetic.</p>
              </div>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]">Upload the image to Claude to generate an in-depth, structured prompt for image generation.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">2. Base Character &amp; Angle Renders</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]">Open Google Flow and select Nano Banana 2 in image mode set to a 9:16 aspect ratio.</p>
              </div>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]">Generate initial close-up portraits, then set the best render as a reference image to create side profile, back view, facial details, and full-body outfit shots.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">3. Character Board Assembly</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]">Open Canva on a 1920x1080 canvas, arrange all multi-angle renders onto a single-sheet character board, and export the file.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">4. Scene Generation &amp; Swapping</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Text-to-Image: </strong>Upload the character board into Google Flow as a reference image and describe any scene, action, or outfit.</p>
              </div>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Pinterest Scene Swap: </strong>Use your character board as Reference Image 1 and a Pinterest lifestyle photo as Reference Image 2 to swap the person while preserving the background.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">5. Free 4K Upscaling</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]">Download the generated renders and run them through Image Upscaler at 400% ratio for crisp 4K output.</p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (currentLesson.id === "les-ai-9") {
      return (
        <div className="space-y-7 max-w-3xl">
          <p className="text-[15px] sm:text-base text-slate-700 dark:text-zinc-300 leading-[1.7]">
            Master the complete workflow for transferring motion from reference videos onto your AI character using node-based platforms like Weevi AI and Cling Motion Control. This pipeline enables precise choreography, natural gesture transfer, and professional-grade rigging without traditional motion capture suits.
          </p>

          <div className="space-y-5 pt-2">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              Step-by-Step Execution Guide
            </h3>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">1. Asset Preparation &amp; Platform Setup</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Character Asset: </strong>Generate a full-body AI image with a clean, uncluttered background.</p>
              </div>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Access Weevi AI &amp; Canvas Setup: </strong>Sign in with Figma (150 free monthly credits), open a project canvas, and add the Cling Motion Control node.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">2. Asset Loading &amp; Node Routing</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Upload &amp; Wire: </strong>Drop your static full-body image and reference video (&lt; 10s) onto the canvas, then wire Video Input and Image Input terminals into the Cling node.</p>
              </div>
            </div>

            <div className="space-y-2.5 text-[15px] text-slate-700 dark:text-zinc-300">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">3. Parameter Configuration &amp; Execution</h4>
              <div className="flex gap-3">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0" />
                <p className="leading-[1.65]"><strong className="font-semibold text-slate-950 dark:text-white">Configure &amp; Render: </strong>Select Kling 2.6 or 3.0, set Character Orientation to Video, toggle Keep Original Sound ON if needed, and click Run Model.</p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <StructuredLessonContent
        content={currentLesson.bodyContent}
        resources={currentLesson.resources}
        mode="description"
      />
    );
  };

  // Custom Materials renderers for bespoke lessons + StructuredLessonContent for all others
  const renderMaterialsBody = () => {
    if (!materialsAllowed) {
      return (
        <PremiumLockCard
          compact
          intendedPath={`/learn/${course.slug}/${currentLesson.id}`}
          title="Unlock Lesson Materials, Toolkits & Prompt Packs"
          description="You can watch all embedded lesson videos anytime on the Free Starter plan. Upgrade once for Lifetime Premium to unlock downloadable templates, tool stacks, and structured worksheets across every lesson."
        />
      );
    }

    if (currentLesson.id === "les-ai-2") {
      const tools = [
        { name: "ChatGPT", group: "LLM Prompt Extraction", url: "https://chatgpt.com" },
        { name: "Claude AI", group: "LLM Prompt Extraction", url: "https://claude.ai" },
        { name: "OpenArt AI", group: "Image & Character Engine", url: "https://openart.ai" },
        { name: "Midjourney", group: "Image & Character Engine", url: "https://www.midjourney.com" },
        { name: "Higgsfield AI", group: "Image & Character Engine", url: "https://higgsfield.ai" },
        { name: "Pinterest", group: "Visual Research & Inspiration", url: "https://www.pinterest.com" },
      ];
      return (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Recommended Toolstack &amp; Prompting Suite
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {tools.map((tool) => (
                <a
                  key={tool.name}
                  href={tool.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 hover:bg-white dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 transition-all flex items-center justify-between gap-3 group"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-950 dark:text-white">{tool.name}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">{tool.group}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 dark:text-zinc-500 group-hover:text-slate-900 dark:group-hover:text-white shrink-0" />
                </a>
              ))}
            </div>
          </div>
          {currentLesson.resources && currentLesson.resources.length > 0 && (
            <StructuredLessonContent
              content={currentLesson.bodyContent}
              resources={currentLesson.resources}
              mode="materials"
            />
          )}
        </div>
      );
    }

    if (currentLesson.id === "les-ai-3") {
      const policies = [
        { name: "EU AI Act", desc: "Official updates, regulations, and implementation standards.", url: "https://artificialintelligenceact.eu" },
        { name: "FTC Guidelines", desc: "Social media disclosure policies and consumer standards.", url: "https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking" },
        { name: "YouTube AI Policy", desc: "Rules regarding synthetic content labelling and safety guidelines.", url: "https://support.google.com/youtube/answer/14342130" },
        { name: "TikTok AI Policy", desc: "Community rules and synthetic content tagging details.", url: "https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content-on-tiktok" },
      ];
      return (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Essential Compliance &amp; Policy Links
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {policies.map((item) => (
                <a
                  key={item.name}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 hover:bg-white dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 transition-all flex flex-col justify-between gap-2 group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-950 dark:text-white">{item.name}</span>
                    <ExternalLink className="w-4 h-4 text-slate-400 dark:text-zinc-500 group-hover:text-slate-900 dark:group-hover:text-white shrink-0" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{item.desc}</p>
                </a>
              ))}
            </div>
          </div>
          {currentLesson.resources && currentLesson.resources.length > 0 && (
            <StructuredLessonContent
              content={currentLesson.bodyContent}
              resources={currentLesson.resources}
              mode="materials"
            />
          )}
        </div>
      );
    }

    if (currentLesson.id === "les-ai-4") {
      const stack = [
        { name: "Claude", desc: "Prompt extraction from reference photos", url: "https://claude.ai" },
        { name: "Google Flow", desc: "Character anchor & scene generation", url: "https://flow.google.com" },
        { name: "Canva", desc: "1920x1080 character board assembly", url: "https://www.canva.com" },
        { name: "Pinterest", desc: "Lifestyle scene inspiration", url: "https://www.pinterest.com" },
        { name: "Image Upscaler", desc: "400% free 4K upscaling pipeline", url: "https://imageupscaler.com" },
      ];
      return (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Recommended Toolstack
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {stack.map((item) => (
                <a
                  key={item.name}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 hover:bg-white dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 transition-all flex items-center justify-between gap-3 group"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-950 dark:text-white">{item.name}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">{item.desc}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 dark:text-zinc-500 group-hover:text-slate-900 dark:group-hover:text-white shrink-0" />
                </a>
              ))}
            </div>
          </div>
          {currentLesson.resources && currentLesson.resources.length > 0 && (
            <StructuredLessonContent
              content={currentLesson.bodyContent}
              resources={currentLesson.resources}
              mode="materials"
            />
          )}
        </div>
      );
    }

    if (currentLesson.id === "les-ai-9") {
      return (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-950 dark:text-white">
              Resource &amp; Credit Allocation
            </h3>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-800 space-y-1">
                <span className="text-xs font-bold text-slate-950 dark:text-white block">Cost Per Generation</span>
                <p className="text-sm text-slate-600 dark:text-zinc-400">Each motion-controlled render consumes 50 credits.</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-800 space-y-1">
                <span className="text-xs font-bold text-slate-950 dark:text-white block">Monthly Allowance</span>
                <p className="text-sm text-slate-600 dark:text-zinc-400">150 credits per account provides 3 full motion renders per month.</p>
              </div>
            </div>
          </div>
          {currentLesson.resources && currentLesson.resources.length > 0 && (
            <StructuredLessonContent
              content={currentLesson.bodyContent}
              resources={currentLesson.resources}
              mode="materials"
            />
          )}
        </div>
      );
    }

    return (
      <StructuredLessonContent
        content={currentLesson.bodyContent}
        resources={currentLesson.resources}
        mode="materials"
        onSwitchToDescription={() => setActiveTab("description")}
      />
    );
  };

  // Quiz / Test Tab body
  const renderTestBody = () => {
    if (!quizAllowed) {
      return (
        <PremiumLockCard
          compact
          intendedPath={`/learn/${course.slug}/${currentLesson.id}`}
          title="Unlock Knowledge Checks & Mastery Quizzes"
          description="Interactive lesson assessments, practical quizzes, and full track exercises are included with Lifetime Premium."
        />
      );
    }

    if (!currentLesson.quiz) {
      return (
        <div className="py-6 space-y-4 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-zinc-100">
            <HelpCircle className="w-4 h-4 text-slate-700 dark:text-[#D4F636]" />
            <span>Practical Lesson Check</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            This module does not have a multiple-choice quiz. Review the workflow steps in the Description tab, apply them to your creator project, and mark this lesson complete when ready.
          </p>
          <button
            type="button"
            onClick={handleToggleComplete}
            className={`py-2.5 px-5 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
              isCompleted
                ? "bg-[#D4F636] text-black border border-[#c3e626]"
                : "bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c3e626] text-white dark:text-black"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isCompleted ? "Lesson Completed" : "Mark Lesson Complete"}</span>
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-5 max-w-2xl">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-zinc-400">
          <HelpCircle className="w-4 h-4 text-slate-900 dark:text-[#D4F636]" />
          <span>Knowledge Check</span>
        </div>
        <h3 className="font-bold text-base sm:text-lg text-slate-950 dark:text-white leading-snug">
          {currentLesson.quiz.question}
        </h3>

        <div className="space-y-2.5">
          {currentLesson.quiz.options.map((opt, optIdx) => {
            const isSelected = quizAnswer === optIdx;
            let optStyle =
              "bg-slate-50 dark:bg-zinc-900/80 border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900 text-slate-700 dark:text-zinc-200";
            if (quizSubmitted) {
              if (optIdx === currentLesson.quiz?.answerIndex) {
                optStyle =
                  "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600 text-emerald-950 dark:text-emerald-200 font-semibold";
              } else if (isSelected) {
                optStyle = "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200";
              }
            } else if (isSelected) {
              optStyle = "bg-[#D4F636]/25 dark:bg-[#161B0A] border-[#09090B] dark:border-[#D4F636] text-slate-950 dark:text-white font-semibold";
            }

            return (
              <button
                key={optIdx}
                type="button"
                disabled={quizSubmitted}
                onClick={() => setQuizAnswer(optIdx)}
                className={`w-full p-3.5 rounded-xl border text-left text-sm transition-colors cursor-pointer flex items-center justify-between gap-3 ${optStyle}`}
              >
                <span>{opt}</span>
                {quizSubmitted && optIdx === currentLesson.quiz?.answerIndex && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {!quizSubmitted ? (
            <button
              type="button"
              disabled={quizAnswer === null}
              onClick={() => setQuizSubmitted(true)}
              className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c3e626] text-white dark:text-black font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Submit Answer
            </button>
          ) : (
            <div className="space-y-1.5">
              <p className="text-sm font-semibold">
                {quizAnswer === currentLesson.quiz.answerIndex ? (
                  <span className="text-emerald-700 dark:text-emerald-400">Correct! Well done.</span>
                ) : (
                  <span className="text-rose-700 dark:text-rose-400">Not quite — review the explanation below:</span>
                )}
              </p>
              {currentLesson.quiz.explanation && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                  {currentLesson.quiz.explanation}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Yellow-Header + White-Dropdown Accordion Module Renderer (used in right rail on desktop + mobile drawer)
  const renderAccordionModules = (onLessonPick?: () => void) => {
    if (filteredModules.length === 0) {
      return (
        <div className="p-6 rounded-2xl bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 text-center space-y-2.5">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">No matching lessons</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No lessons match &ldquo;{searchQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="px-3.5 py-1.5 rounded-lg bg-[#09090B] dark:bg-[#D4F636] text-white dark:text-black text-xs font-semibold cursor-pointer"
          >
            Clear search
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {filteredModules.map((mod) => {
          const originalIdx = course.modules.findIndex((m) => m.id === mod.id);
          const isExpanded = Boolean(normalizedQuery) || Boolean(expandedModules[mod.id]);
          const moduleDuration = formatModuleDuration(mod.lessons);

          return (
            <div
              key={mod.id}
              className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-zinc-800 bg-white shadow-2xs transition-colors"
            >
              <button
                type="button"
                onClick={() => toggleModule(mod.id)}
                className="w-full bg-[#D4F636] hover:bg-[#c2e42b] px-4 py-3.5 flex items-start justify-between gap-3 text-left cursor-pointer transition-colors"
                aria-expanded={isExpanded}
              >
                <span className="text-[15px] font-bold text-slate-950 leading-snug">
                  {cleanModuleTitle(mod.title, originalIdx)}
                </span>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0 pt-0.5">
                  <span>{moduleDuration}</span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-950" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-950" />
                  )}
                </span>
              </button>

              {isExpanded && (
                <div className="bg-white p-2.5 space-y-1">
                  {mod.lessons.map((les) => {
                    const globalIdx = allLessonsWithModule.findIndex((item) => item.id === les.id);
                    const locked = isLessonLocked(globalIdx);
                    const isActive = les.id === currentLesson.id;
                    const isLesCompleted = completedLessonIds.includes(les.id);

                    return (
                      <button
                        key={les.id}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          navigate(`/learn/${course.slug}/${les.id}`);
                          if (onLessonPick) onLessonPick();
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer disabled:opacity-50 ${
                          isActive
                            ? "bg-[#FEF9C3] text-slate-950 font-bold"
                            : "hover:bg-slate-50 text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="shrink-0 flex items-center justify-center w-4 h-4">
                            {isLesCompleted ? (
                              <CheckCircle2 className="w-4 h-4 text-slate-950" />
                            ) : (
                              <Play
                                className={`w-3 h-3 ${
                                  isActive
                                    ? "text-slate-950 fill-current"
                                    : "text-slate-600 fill-current"
                                }`}
                              />
                            )}
                          </span>
                          <span
                            className={`text-[13px] leading-snug truncate ${
                              isActive ? "font-bold text-slate-950" : "font-medium text-slate-800"
                            }`}
                          >
                            {les.title}
                          </span>
                        </div>

                        {les.duration && (
                          <span className="text-xs font-medium text-slate-600 tabular-nums shrink-0">
                            {les.duration}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#09090B] text-slate-900 dark:text-zinc-100 flex font-sans selection:bg-[#D4F636] selection:text-black transition-colors">
      {/* Slim Left Icon Navigation Rail */}
      <aside className="hidden md:flex w-[72px] bg-white dark:bg-[#0D0D10] border-r border-slate-200/80 dark:border-zinc-800 flex-col items-center justify-between py-5 shrink-0 sticky top-0 h-screen z-30 transition-colors">
        <div className="flex flex-col items-center gap-6">
          <Link
            to="/"
            title="Pathivo Homepage"
            className="w-11 h-11 rounded-2xl bg-[#09090B] border border-black/10 dark:border-zinc-800 flex items-center justify-center hover:scale-105 transition-transform shadow-2xs"
          >
            <BrandLogo className="w-6 h-6" />
          </Link>

          <nav className="flex flex-col items-center gap-2" aria-label="LMS navigation">
            <Link
              to="/dashboard"
              title="Dashboard"
              aria-label="Dashboard"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <LayoutGrid className="w-5 h-5" />
            </Link>

            <Link
              to={`/learn/${course.slug}`}
              title="Course Curriculum"
              aria-label="Course Curriculum"
              className="w-11 h-11 rounded-2xl bg-[#D4F636] text-black flex items-center justify-center shadow-2xs"
            >
              <BookOpen className="w-5 h-5" />
            </Link>

            <Link
              to="/learn"
              title="My Programmes"
              aria-label="My Programmes"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <GraduationCap className="w-5 h-5" />
            </Link>

            <Link
              to="/community"
              title={isPremium ? "Creator Community" : "Creator Community (Lifetime Premium)"}
              aria-label="Creator Community"
              className="relative w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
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
              className="relative w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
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
              className="relative w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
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
                className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#D4F636]/15 text-slate-900 dark:text-[#D4F636] hover:bg-[#D4F636] hover:text-black transition-colors"
              >
                <Sparkles className="w-5 h-5" />
              </Link>
            )}

            <Link
              to="/settings/profile"
              title="Account Settings"
              aria-label="Account Settings"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <Settings className="w-5 h-5" />
            </Link>
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setShowFeedbackModal(true)}
          title="Share Lesson Feedback"
          aria-label="Share Lesson Feedback"
          className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-5 h-5" />
        </button>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header */}
        <header className="h-16 bg-white/95 dark:bg-[#0D0D10]/95 backdrop-blur-sm border-b border-slate-200/75 dark:border-zinc-800 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 transition-colors">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {/* Mobile Curriculum Toggle */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 transition-colors cursor-pointer shrink-0"
              aria-label="Open curriculum lessons"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search Lessons Bar */}
            <label className="relative flex items-center w-full max-w-md bg-slate-100/80 dark:bg-zinc-900/90 focus-within:bg-white dark:focus-within:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 focus-within:border-slate-400 dark:focus-within:border-zinc-600 rounded-xl px-3.5 py-2 transition-colors">
              <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 mr-2.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lessons..."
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
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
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
              onClick={() => setShowFeedbackModal(true)}
              title="Send Course Feedback"
              aria-label="Send Course Feedback"
              className="hidden sm:flex w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-200/80 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <Link
              to="/settings/profile"
              className="flex items-center gap-2.5 py-1.5 pl-1.5 pr-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-colors"
            >
              {currentUser?.avatar ? (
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

        {/* Main Workspace Container */}
        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
          {/* Course Title & Metadata Strip */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                to={`/learn/${course.slug}`}
                aria-label="Back to course syllabus"
                className="w-9 h-9 rounded-xl bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </Link>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tracking-tight text-balance truncate">
                {course.title}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-zinc-300 tabular-nums shrink-0">
              <span className="inline-flex items-center gap-1.5 bg-white dark:bg-[#131317] border border-slate-200/90 dark:border-zinc-800 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                <BookOpen className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>{allLessonsWithModule.length} lessons</span>
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white dark:bg-[#131317] border border-slate-200/90 dark:border-zinc-800 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>{totalCourseDuration}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white dark:bg-[#131317] border border-slate-200/90 dark:border-zinc-800 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>
                  {trackCompletedCount}/{allLessonsWithModule.length} done &middot; {totalProgressPct}%
                </span>
              </span>
            </div>
          </div>

          {/* 2-Column Content Stage + Yellow-Header Lesson Accordion */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* LEFT COLUMN: Video Player + Title + Tabs + Prose/Materials/Test */}
            <div className="lg:col-span-8 min-w-0 space-y-5">
              {/* Video Stage */}
              {course.isComingSoon ? (
                <div className="w-full aspect-video rounded-3xl overflow-hidden bg-zinc-950 text-white border border-slate-200 dark:border-zinc-800 shadow-sm p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#D4F636]/15 border border-[#D4F636]/30 flex items-center justify-center text-[#D4F636]">
                    <Sparkles className="w-7 h-7" />
                  </div>
                  <div className="space-y-2 max-w-lg">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#D4F636]">
                      In Production
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                      {course.title} Masterclass Releasing Soon
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                      {course.comingSoonMessage ||
                        "This track is currently under production. Dive into our live AI & Virtual Influencers Masterclass in the meantime!"}
                    </p>
                  </div>
                  <Link
                    to="/learn/ai-virtual-influencers"
                    className="px-6 py-3 rounded-xl bg-[#D4F636] hover:bg-[#c3e626] text-black font-bold text-xs sm:text-sm transition-colors"
                  >
                    Start AI &amp; Virtual Influencers Masterclass &rarr;
                  </Link>
                </div>
              ) : (
                <div className="w-full aspect-video rounded-3xl overflow-hidden bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-sm">
                  <iframe
                    src={safeVideoUrl}
                    title={currentLesson.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                </div>
              )}

              {/* Lesson Title + Complete Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="space-y-0.5 min-w-0">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white tracking-tight text-balance">
                    {currentLesson.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {currentLesson.moduleTitle}
                    {currentLesson.duration ? ` · ${currentLesson.duration}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleToggleComplete}
                  className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                    isCompleted
                      ? "bg-[#D4F636] text-black border border-[#c3e626]"
                      : "bg-[#09090B] hover:bg-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isCompleted ? "Completed" : "Mark as Complete"}</span>
                </button>
              </div>

              {/* Segmented Tabs + Share Lesson Action */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2" role="tablist" aria-label="Lesson sections">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "description"}
                    onClick={() => setActiveTab("description")}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeTab === "description"
                        ? "bg-[#09090B] dark:bg-[#D4F636] text-white dark:text-black font-semibold"
                        : "bg-white dark:bg-[#131317] text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white border border-slate-200 dark:border-zinc-800 font-medium"
                    }`}
                  >
                    Description
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "materials"}
                    onClick={() => setActiveTab("materials")}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      activeTab === "materials"
                        ? "bg-[#09090B] dark:bg-[#D4F636] text-white dark:text-black font-semibold"
                        : "bg-white dark:bg-[#131317] text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white border border-slate-200 dark:border-zinc-800 font-medium"
                    }`}
                  >
                    <span>{materialsCount > 0 ? `Materials (${materialsCount})` : "Materials"}</span>
                    {!materialsAllowed && <Lock className="w-3.5 h-3.5 opacity-80 shrink-0" />}
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "test"}
                    onClick={() => setActiveTab("test")}
                    className={`px-4 py-2 rounded-full text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      activeTab === "test"
                        ? "bg-[#09090B] dark:bg-[#D4F636] text-white dark:text-black font-semibold"
                        : "bg-white dark:bg-[#131317] text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white border border-slate-200 dark:border-zinc-800 font-medium"
                    }`}
                  >
                    <span>Test</span>
                    {!quizAllowed && <Lock className="w-3.5 h-3.5 opacity-80 shrink-0" />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleShareLesson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {shareCopied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Link copied</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" />
                      <span>Share lesson</span>
                    </>
                  )}
                </button>
              </div>

              {/* Active Tab Panel */}
              <section className="bg-white dark:bg-[#131317] rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-5 sm:p-8 shadow-2xs transition-colors">
                {activeTab === "description" && renderDescriptionBody()}
                {activeTab === "materials" && renderMaterialsBody()}
                {activeTab === "test" && renderTestBody()}
              </section>

              {/* Previous / Next Navigation Controls */}
              <div className="pt-2 flex items-center justify-between gap-4">
                {prevLesson ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/learn/${course.slug}/${prevLesson.id}`)}
                    className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#131317] hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 font-semibold text-xs flex items-center gap-2 border border-slate-200 dark:border-zinc-800 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline truncate max-w-[220px]">
                      Previous: {prevLesson.title}
                    </span>
                    <span className="sm:hidden">Previous</span>
                  </button>
                ) : (
                  <div />
                )}

                {nextLesson ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/learn/${course.slug}/${nextLesson.id}`)}
                    className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c3e626] text-white dark:text-black font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span className="hidden sm:inline truncate max-w-[240px]">
                      Next: {nextLesson.title}
                    </span>
                    <span className="sm:hidden">Next Lesson</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate(`/learn/${course.slug}`)}
                    className="px-5 py-2.5 rounded-xl bg-[#D4F636] hover:bg-[#c3e626] text-black font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Finish Track</span>
                  </button>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Yellow-Header + White-Dropdown Accordion Module List */}
            <aside className="hidden lg:block lg:col-span-4 sticky top-24 space-y-4">
              <div className="flex items-baseline justify-between px-1">
                <h2 className="text-xl font-extrabold text-slate-950 dark:text-white tracking-tight tabular-nums">
                  {allLessonsWithModule.length} lessons
                </h2>
                <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                  {trackCompletedCount} completed
                </span>
              </div>

              {renderAccordionModules()}

              {/* Community Card */}
              <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-950 dark:text-white flex items-center gap-1.5">
                    <span>Creator Community</span>
                    {!isPremium && <Lock className="w-3 h-3 text-amber-500 dark:text-[#D4F636] shrink-0" />}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    Ask questions and share progress
                  </p>
                </div>
                <Link
                  to="/community"
                  className="px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c3e626] text-white dark:text-black text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                >
                  {isPremium ? "Enter" : "Preview"}
                </Link>
              </div>
            </aside>
          </div>
        </main>
      </div>

      {/* Mobile Curriculum Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end">
          <div className="w-80 max-w-[88vw] bg-[#F7F8FA] dark:bg-[#09090B] h-full border-l border-slate-200 dark:border-zinc-800 flex flex-col animate-in slide-in-from-right duration-200">
            <div className="p-4 bg-white dark:bg-[#0D0D10] border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-slate-950 dark:text-white tabular-nums truncate">
                {allLessonsWithModule.length} lessons &middot; {trackCompletedCount} done
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {isDark ? <Sun className="w-4 h-4 text-[#D4F636]" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                  aria-label="Close curriculum drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {renderAccordionModules(() => setMobileDrawerOpen(false))}
            </div>
          </div>
        </div>
      )}

      {/* Automated 2-Lesson Feedback Modal */}
      <LearnerFeedbackPopup
        isOpen={showFeedbackModal}
        onClose={() => {
          sessionStorage.setItem(`pathivo_dismissed_${course.slug}`, "true");
          setShowFeedbackModal(false);
        }}
        trackSlug={course.slug}
        trackTitle={course.title}
        completedCount={trackCompletedCount}
        userEmail={currentUser?.email}
      />
    </div>
  );
};
