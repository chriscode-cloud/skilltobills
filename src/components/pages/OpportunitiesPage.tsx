import React, { useEffect, useState, useMemo } from "react";
import { Briefcase, MapPin, ExternalLink, Lock, Loader2 } from "lucide-react";
import { AuthUser } from "../../lib/auth";
import { useMembership } from "../../hooks/useMembership";
import { usePageMeta } from "../../hooks/usePageMeta";
import {
  fetchPermittedOpportunities,
  LOCKED_OPPORTUNITIES_PREVIEW,
  OpportunityItem,
} from "../../lib/membership";
import { PremiumLockCard } from "../membership/UpgradePage";

interface OpportunitiesPageProps {
  currentUser: AuthUser;
}

export const OpportunitiesPage: React.FC<OpportunitiesPageProps> = ({ currentUser }) => {
  usePageMeta("Creator Opportunities", "Curated creator retainers, production bounties, and brand collaborations.", {
    noIndex: true,
  });

  const { isPremium, redirectToUpgrade } = useMembership();
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("all");

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPermittedOpportunities().then((items) => {
      if (active) {
        setOpportunities(items);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser.id, isPremium]);

  const displayItems = useMemo(() => {
    const existingIds = new Set(opportunities.map((o) => o.id));
    if (isPremium) {
      return opportunities.length > 0 ? opportunities : LOCKED_OPPORTUNITIES_PREVIEW;
    }
    const lockedToShow = LOCKED_OPPORTUNITIES_PREVIEW.filter((o) => !existingIds.has(o.id));
    return [...opportunities, ...lockedToShow];
  }, [opportunities, isPremium]);

  const filteredItems = useMemo(() => {
    if (categoryFilter === "all") return displayItems;
    return displayItems.filter((item) => item.category === categoryFilter);
  }, [displayItems, categoryFilter]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
            Creator Opportunities
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1">
            Curated freelance clipping retainers, AI UGC collaborations, and faceless script gigs.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {["all", "retainer", "bounty", "collaboration", "sponsorship"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? "bg-[#09090B] dark:bg-[#D4F636] text-white dark:text-black"
                  : "bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white"
              }`}
            >
              {cat === "all" ? "All Briefs" : cat}
            </button>
          ))}
        </div>
      </div>

      {!isPremium && (
        <PremiumLockCard
          compact
          title="Unlock All Creator Briefs & Retainer Leads"
          description="Free members can browse open showcase briefs. Lifetime Premium unlocks direct application links and paid creator opportunities."
          intendedPath="/opportunities"
        />
      )}

      {loading ? (
        <div className="rounded-3xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-10 flex items-center justify-center gap-3 text-xs text-slate-500 dark:text-zinc-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#D4F636]" />
          <span>Loading opportunities board...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-10 text-center text-sm text-slate-500 dark:text-zinc-400">
          No opportunities available in this category yet.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((opp) => {
            const isLocked = opp.accessTier === "premium" && !isPremium;
            return (
              <div
                key={opp.id}
                className="rounded-2xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200">{opp.company}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="capitalize">{opp.category}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {opp.location}
                    </span>
                  </div>

                  <h2 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                    {opp.title}
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {opp.description}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
                  <span className="text-sm font-extrabold text-slate-950 dark:text-[#D4F636] tabular-nums">
                    {opp.compensation}
                  </span>

                  {isLocked ? (
                    <button
                      type="button"
                      onClick={() => redirectToUpgrade("/opportunities")}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-[#D4F636]" />
                      <span>Unlock Brief</span>
                    </button>
                  ) : opp.applyUrl ? (
                    <a
                      href={opp.applyUrl}
                      target={opp.applyUrl.startsWith("http") ? "_blank" : undefined}
                      rel={opp.applyUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                      className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c2e42b] text-white dark:text-black text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>View &amp; Apply</span>
                      {opp.applyUrl.startsWith("http") && <ExternalLink className="w-3.5 h-3.5" />}
                    </a>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
