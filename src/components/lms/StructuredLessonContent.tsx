import React, { useState } from "react";
import { Download, ExternalLink, Copy, Check, FileText, Sparkles } from "lucide-react";
import { LessonResource } from "./types";

export interface ParsedItem {
  title?: string;
  text: string;
  isSubBullet?: boolean;
}

export interface ParsedStepSection {
  title: string;
  items: ParsedItem[];
}

export interface ParsedResourceItem {
  title: string;
  text: string;
}

export interface ParsedLessonData {
  coreConcept: string;
  mainTitle?: string;
  sections: ParsedStepSection[];
  strategicRules: string[];
  resourceAllocations: ParsedResourceItem[];
}

export function parseStructuredLesson(rawContent: string): ParsedLessonData {
  const lines = (rawContent || "").replace(/\r\n/g, "\n").split("\n");

  let coreConcept = "";
  let mainTitle: string | undefined = undefined;
  const sections: ParsedStepSection[] = [];
  const strategicRules: string[] = [];
  const resourceAllocations: ParsedResourceItem[] = [];

  let currentSection: ParsedStepSection | null = null;
  let inCoreConcept = false;
  let inResourceAllocation = false;

  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.toLowerCase().startsWith("core concept overview")) {
      inCoreConcept = true;
      i++;
      break;
    }
    if (line.length > 0) {
      inCoreConcept = true;
      break;
    }
    i++;
  }

  if (inCoreConcept) {
    const coreConceptLines: string[] = [];
    while (i < lines.length) {
      const line = lines[i].trim();

      const isMajorSection =
        /^(key takeaways|step-by-step|step by step|essential resources|why \d+%|resource & credit)/i.test(line) ||
        /^(\d+\.|\bstep\s+\d+:?)/i.test(line) ||
        /^strategic rule\s*:/i.test(line);

      if (isMajorSection && coreConceptLines.length > 0) {
        break;
      }

      if (line.length > 0) {
        coreConceptLines.push(line);
      }
      i++;
    }
    coreConcept = coreConceptLines.join(" ");
  }

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    if (/^strategic rule\s*:/i.test(line)) {
      const ruleText = line.replace(/^strategic rule\s*:\s*/i, "").trim();
      if (ruleText) {
        strategicRules.push(ruleText);
      }
      i++;
      continue;
    }

    if (/^resource & credit allocation/i.test(line)) {
      inResourceAllocation = true;
      i++;
      continue;
    }

    if (inResourceAllocation) {
      if (/^(key takeaways|step-by-step|\d+\.)/i.test(line)) {
        inResourceAllocation = false;
      } else {
        const cleanBullet = line.replace(/^[-•*]\s*/, "").trim();
        const colonIdx = cleanBullet.indexOf(":");
        if (colonIdx > 0 && colonIdx < 45) {
          resourceAllocations.push({
            title: cleanBullet.slice(0, colonIdx).replace(/\*\*/g, "").trim(),
            text: cleanBullet.slice(colonIdx + 1).replace(/\*\*/g, "").trim(),
          });
        } else if (cleanBullet) {
          resourceAllocations.push({
            title: "Allocation Detail",
            text: cleanBullet,
          });
        }
        i++;
        continue;
      }
    }

    if (
      /^(key takeaways|step-by-step summary|step-by-step execution guide|step-by-step guide|chapter breakdown)/i.test(
        line
      ) &&
      !/^\d+\./.test(line)
    ) {
      mainTitle = line;
      i++;
      continue;
    }

    if (/^(\d+\.\s+|step\s+\d+:)/i.test(line)) {
      currentSection = {
        title: line,
        items: [],
      };
      sections.push(currentSection);
      i++;
      continue;
    }

    if (/^[-•*]/.test(line) || /^\s+[-•*]/.test(rawLine)) {
      const isSubBullet = /^\s{2,}/.test(rawLine) || rawLine.startsWith("\t");
      const cleanBullet = line.replace(/^[-•*]\s*/, "").trim();

      let itemTitle: string | undefined = undefined;
      let itemText = cleanBullet;

      const colonMatch = cleanBullet.match(
        /^(\*\*([^*]+)\*\*|([A-Za-z0-9\s/&()'-]+?)):\s*(.+)$/
      );
      if (colonMatch) {
        itemTitle = (colonMatch[2] || colonMatch[3]).trim();
        itemText = colonMatch[4].trim();
      }

      if (!currentSection) {
        currentSection = {
          title: "Key Takeaways",
          items: [],
        };
        sections.push(currentSection);
      }

      currentSection.items.push({
        title: itemTitle,
        text: itemText,
        isSubBullet,
      });
      i++;
      continue;
    }

    const plainColonMatch = line.match(
      /^(\*\*([^*]+)\*\*|([A-Za-z0-9\s/&()'-]+?)):\s*(.+)$/
    );
    if (plainColonMatch && plainColonMatch[1].length < 75 && !line.startsWith("http")) {
      const itemTitle = (plainColonMatch[2] || plainColonMatch[3]).trim();
      const itemText = plainColonMatch[4].trim();

      if (!currentSection) {
        currentSection = {
          title: "Key Takeaways",
          items: [],
        };
        sections.push(currentSection);
      }

      currentSection.items.push({
        title: itemTitle,
        text: itemText,
        isSubBullet: false,
      });
      i++;
      continue;
    }

    if (currentSection) {
      currentSection.items.push({
        text: line,
      });
    } else {
      currentSection = {
        title: "Key Takeaways",
        items: [{ text: line }],
      };
      sections.push(currentSection);
    }

    i++;
  }

  return {
    coreConcept,
    mainTitle:
      mainTitle ||
      (sections.length > 0 ? "Key Takeaways & Chapter Breakdown" : undefined),
    sections,
    strategicRules,
    resourceAllocations,
  };
}

interface StructuredLessonContentProps {
  content: string;
  resources?: LessonResource[];
  mode?: "description" | "materials";
  onSwitchToDescription?: () => void;
}

export const StructuredLessonContent: React.FC<StructuredLessonContentProps> = ({
  content,
  resources,
  mode = "description",
  onSwitchToDescription,
}) => {
  const parsed = parseStructuredLesson(content);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopyPrompt = (idx: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  if (mode === "materials") {
    const hasAllocations = parsed.resourceAllocations.length > 0;
    const hasResources = Boolean(resources && resources.length > 0);

    if (!hasAllocations && !hasResources) {
      return (
        <div className="py-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 flex items-center justify-center mx-auto">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No Separate Attachments</h3>
            <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
              All steps, tools, and guidance for this lesson are included in the lesson overview.
            </p>
          </div>
          {onSwitchToDescription && (
            <button
              type="button"
              onClick={onSwitchToDescription}
              className="mt-2 px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c3e626] text-white dark:text-black text-xs font-semibold transition-colors cursor-pointer"
            >
              Read Lesson Description
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-7">
        {hasResources && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-950 dark:text-white tracking-tight">
              Lesson Materials &amp; Resources
            </h3>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {resources!.map((res, rIdx) => {
                if (res.content) {
                  return (
                    <div
                      key={rIdx}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-800 space-y-3 sm:col-span-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-[#D4F636] text-black flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-950 dark:text-white">{res.name}</p>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 capitalize">{res.type}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyPrompt(rIdx, res.content!)}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedIdx === rIdx ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-3.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800 text-xs text-slate-700 dark:text-zinc-300 font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                        {res.content}
                      </pre>
                    </div>
                  );
                }

                const hasValidUrl = Boolean(res.url && res.url.trim() && res.url.trim() !== "#");
                const isExternal = Boolean(res.url && res.url.startsWith("http"));
                if (!hasValidUrl) {
                  return (
                    <div
                      key={rIdx}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {res.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 capitalize">
                            {res.type}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <a
                    key={rIdx}
                    href={res.url}
                    target={isExternal ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    download={res.type === "download" ? true : undefined}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 hover:bg-white dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 transition-all flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 group-hover:bg-[#D4F636] group-hover:border-[#D4F636] flex items-center justify-center text-slate-700 dark:text-zinc-200 group-hover:text-black transition-colors shrink-0">
                        {res.type === "download" ? (
                          <Download className="w-4 h-4" />
                        ) : (
                          <ExternalLink className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {res.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 capitalize">
                          {res.type}
                        </p>
                      </div>
                    </div>
                    <span className="text-slate-400 dark:text-zinc-500 group-hover:text-slate-900 dark:group-hover:text-white text-sm transition-colors shrink-0">
                      &rarr;
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {hasAllocations && (
          <div className="space-y-3.5 pt-2">
            <h3 className="text-base font-bold text-slate-950 dark:text-white tracking-tight">
              Resource &amp; Credit Allocation
            </h3>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {parsed.resourceAllocations.map((alloc, aIdx) => (
                <div
                  key={aIdx}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-800 space-y-1"
                >
                  <span className="text-xs font-bold text-slate-950 dark:text-white block">
                    {alloc.title}
                  </span>
                  <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{alloc.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-7 max-w-3xl">
      {parsed.coreConcept && (
        <div className="space-y-3">
          <p className="text-[15px] sm:text-base text-slate-700 dark:text-zinc-300 leading-[1.7]">
            {parsed.coreConcept}
          </p>
        </div>
      )}

      {parsed.sections.length > 0 && (
        <div className="space-y-6 pt-1">
          {parsed.mainTitle && (
            <h3 className="text-lg font-bold text-slate-950 dark:text-white tracking-tight">
              {parsed.mainTitle}
            </h3>
          )}

          <div className="space-y-6">
            {parsed.sections.map((sec, sIdx) => (
              <div key={sIdx} className="space-y-3">
                <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {sec.title}
                </h4>
                <div className="space-y-2.5">
                  {sec.items.map((item, iIdx) => (
                    <div
                      key={iIdx}
                      className={`flex gap-3 text-[15px] text-slate-700 dark:text-zinc-300 ${
                        item.isSubBullet ? "ml-6" : ""
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#09090B] dark:bg-[#D4F636] mt-2.5 shrink-0"
                      />
                      <p className="leading-[1.65]">
                        {item.title ? (
                          <strong className="font-semibold text-slate-950 dark:text-white">
                            {item.title}:{" "}
                          </strong>
                        ) : null}
                        <span>{item.text}</span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {parsed.strategicRules.map((rule, rIdx) => (
        <div
          key={rIdx}
          className="p-4 sm:p-5 rounded-2xl bg-[#F7FCE6] dark:bg-[#161B0A] border border-[#D4F636]/75 dark:border-[#D4F636]/35 text-sm text-slate-800 dark:text-lime-100 leading-relaxed"
        >
          <strong className="font-bold text-slate-950 dark:text-[#D4F636]">Strategic Rule: </strong>
          {rule}
        </div>
      ))}
    </div>
  );
};
