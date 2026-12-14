import React, { useEffect, useState, useMemo } from "react";
import { FolderOpen, ExternalLink, Lock, Search, Loader2 } from "lucide-react";
import { AuthUser } from "../../lib/auth";
import { useMembership } from "../../hooks/useMembership";
import { usePageMeta } from "../../hooks/usePageMeta";
import {
  fetchPermittedResources,
  LOCKED_RESOURCES_PREVIEW,
  ResourceItem,
} from "../../lib/membership";
import { PremiumLockCard } from "../membership/UpgradePage";

interface ResourcesPageProps {
  currentUser: AuthUser;
}

export const ResourcesPage: React.FC<ResourcesPageProps> = ({ currentUser }) => {
  usePageMeta("Learning Resources", "Curated Pathivo templates, prompt vaults, and monetization kits.", {
    noIndex: true,
  });

  const { isPremium, redirectToUpgrade } = useMembership();
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPermittedResources().then((items) => {
      if (active) {
        setResources(items);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser.id, isPremium]);

  // Combine RLS-returned permitted items with safe non-secret locked preview items for Free members
  const displayItems = useMemo(() => {
    const existingIds = new Set(resources.map((r) => r.id));
    if (isPremium) {
      return resources.length > 0 ? resources : LOCKED_RESOURCES_PREVIEW;
    }
    const lockedToShow = LOCKED_RESOURCES_PREVIEW.filter((item) => !existingIds.has(item.id));
    return [...resources, ...lockedToShow];
  }, [resources, isPremium]);

  const categories = useMemo(
    () => ["all", ...Array.from(new Set(displayItems.map((i) => i.category)))],
    [displayItems]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayItems.filter((item) => {
      const catMatch = categoryFilter === "all" || item.category === categoryFilter;
      const queryMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catMatch && queryMatch;
    });
  }, [displayItems, searchQuery, categoryFilter]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
          Creator Learning Resources
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1">
          Templates, prompt blueprints, rate-card toolkits, and execution checklists built for your tracks.
        </p>
      </div>

      {!isPremium && (
        <PremiumLockCard
          compact
          title="Unlock the Complete Resources Vault"
          description="Free accounts include starter checklists. Upgrade once to unlock every prompt vault, character board template, and outreach kit."
          intendedPath="/resources"
        />
      )}

      {/* Search & Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="flex items-center bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 mr-2 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates, prompts, kits..."
            className="w-full bg-transparent text-xs sm:text-sm text-slate-950 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 outline-none"
          />
        </label>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? "bg-[#09090B] dark:bg-[#D4F636] text-white dark:text-black"
                  : "bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white"
              }`}
            >
              {cat === "all" ? "All Categories" : cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-10 flex items-center justify-center gap-3 text-xs text-slate-500 dark:text-zinc-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#D4F636]" />
          <span>Loading curated resources...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-10 text-center text-sm text-slate-500 dark:text-zinc-400">
          No resources match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((res) => {
            const isLocked = res.accessTier === "premium" && !isPremium;
            return (
              <div
                key={res.id}
                className="rounded-2xl bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
                    <span className="font-semibold">{res.category}</span>
                    <span className="font-medium capitalize">
                      {isLocked ? "Premium" : res.accessTier === "free" ? "Free Starter" : "Included"}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-950 dark:text-white leading-snug">
                    {res.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {res.description}
                  </p>
                </div>

                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => redirectToUpgrade("/resources")}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-[#D4F636]" />
                    <span>Upgrade to Access</span>
                  </button>
                ) : res.url ? (
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c2e42b] text-white dark:text-black text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Open Resource</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
