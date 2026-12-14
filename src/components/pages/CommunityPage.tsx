import React, { useEffect, useState } from "react";
import { MessageSquare, ExternalLink, Users, ShieldCheck, Lock, Loader2 } from "lucide-react";
import { AuthUser } from "../../lib/auth";
import { useMembership } from "../../hooks/useMembership";
import { usePageMeta } from "../../hooks/usePageMeta";
import { fetchCommunityAccess, CommunityAccessPayload } from "../../lib/membership";
import { PremiumLockCard } from "../membership/UpgradePage";

interface CommunityPageProps {
  currentUser: AuthUser;
}

export const CommunityPage: React.FC<CommunityPageProps> = ({ currentUser }) => {
  usePageMeta("Creator Community", "Private Pathivo peer feedback, critique rooms, and creator collaboration.", {
    noIndex: true,
  });

  const { isPremium, loading: membershipLoading } = useMembership();
  const [communityData, setCommunityData] = useState<CommunityAccessPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchCommunityAccess(isPremium).then((res) => {
      if (active) {
        setCommunityData(res);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isPremium, currentUser.id]);

  const hasVerifiedAccess = isPremium && Boolean(communityData?.hasAccess);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
            Pathivo Creator Community
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1">
            Private Discord channels for render feedback, workflow breakdowns, and accountability sprints.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
            hasVerifiedAccess
              ? "bg-[#F7FCE6] dark:bg-[#161B0A] border-[#D4F636]/70 dark:border-[#D4F636]/40 text-slate-950 dark:text-[#D4F636]"
              : "bg-slate-100 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300"
          }`}
        >
          {hasVerifiedAccess ? <ShieldCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          <span>{hasVerifiedAccess ? "Lifetime Premium Access" : "Premium Members Only"}</span>
        </span>
      </div>

      {loading || membershipLoading ? (
        <div className="rounded-3xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-10 flex items-center justify-center gap-3 text-xs text-slate-500 dark:text-zinc-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#D4F636]" />
          <span>Verifying community access...</span>
        </div>
      ) : hasVerifiedAccess && communityData?.inviteUrl ? (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-6 sm:p-8 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-[#D4F636]">
                <MessageSquare className="w-4 h-4" />
                <span>{communityData.communityName}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tracking-tight">
                Your Private Community Invite Is Ready
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                {communityData.welcomeMessage ||
                  "Join active Pathivo creators to share renders, review hooks, and stay connected during builds."}
              </p>
            </div>

            <a
              href={communityData.inviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3.5 rounded-full bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c2e42b] text-white dark:text-black font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Enter Private Discord</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(communityData.channels.length > 0
              ? communityData.channels
              : [
                  { name: "#ai-character-critiques", topic: "Share reference sheets and get feedback on facial consistency" },
                  { name: "#clipping-breakdowns", topic: "Retention hooks, pacing reviews, and campaign wins" },
                  { name: "#opportunities-alerts", topic: "Real-time notifications when new creator briefs drop" },
                  { name: "#accountability-wins", topic: "Weekly sprint check-ins and shipped portfolio pieces" },
                ]
            ).map((ch) => (
              <div
                key={ch.name}
                className="rounded-2xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-5 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                  <Users className="w-4 h-4 text-slate-600 dark:text-[#D4F636]" />
                  <span>{ch.name}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{ch.topic}</p>
              </div>
            ))}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <PremiumLockCard
            title="Join the Private Pathivo Creator Community"
            description="Unlock private Discord invite access, peer portfolio critiques, weekly accountability sprints, and direct workflow discussions with fellow builders."
            intendedPath="/community"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { title: "Character & Edit Critiques", desc: "Share work-in-progress renders and short-form edits for constructive peer review." },
              { title: "Weekly Execution Sprints", desc: "Stay consistent with weekly shipping goals across all creator pathways." },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">{item.title}</h3>
                  <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
