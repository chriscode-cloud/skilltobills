import React from "react";
import { ArrowUpRight } from "lucide-react";
import { BLOG_ARTICLES, BlogArticle } from "../data/contentData";
import { AnimatedWords, RevealBlock } from "./ui/AnimatedText";

interface LatestSectionProps {
  onSelectArticle: (article: BlogArticle) => void;
  onVisitBlog: () => void;
}

export const LatestSection: React.FC<LatestSectionProps> = ({ onSelectArticle, onVisitBlog }) => {
  return (
    <section
      id="the-latest"
      className="bg-[#F7F7F5] pt-20 sm:pt-28 pb-12 sm:pb-16 px-4 sm:px-8 lg:px-16"
    >
      <div className="max-w-7xl mx-auto">
        {/* Header Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-14 gap-4">
          <div>
            <AnimatedWords
              as="h2"
              trigger="scroll"
              staggerMs={65}
              text="The Latest"
              accentPhrase="Latest"
              accentBarClassName="bg-[#D4F636]"
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-950"
            />
          </div>

          <RevealBlock trigger="scroll" delayMs={100}>
            <button
              type="button"
              onClick={onVisitBlog}
              className="text-slate-950 font-bold text-sm sm:text-base hover:underline flex items-center gap-1.5 group cursor-pointer shrink-0"
            >
              <span>View All Articles &amp; Guides</span>
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </RevealBlock>
        </div>

        {/* 3 Column Blog/Guide Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {BLOG_ARTICLES.slice(0, 3).map((article, idx) => (
            <RevealBlock
              key={article.id}
              trigger="scroll"
              delayMs={idx * 100}
              className="h-full"
            >
              <article
                onClick={() => onSelectArticle(article)}
                className="bg-white rounded-3xl overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 cursor-pointer group flex flex-col justify-between border border-slate-200/70 h-full"
              >
                <div>
                  {/* Card Top Image */}
                  <div className="aspect-[16/10] overflow-hidden bg-slate-100 relative">
                    <img
                      src={article.image}
                      alt={article.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                  </div>

                  {/* Card Content */}
                  <div className="p-6 sm:p-7">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2">
                      <span className="truncate max-w-[160px]">{article.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{article.readTime}</span>
                    </div>

                    {/* Title */}
                    <h3 className="text-slate-950 font-extrabold text-lg sm:text-xl leading-snug group-hover:text-black transition-colors line-clamp-3 mb-3">
                      {article.title}
                    </h3>

                    {/* Summary */}
                    <p className="text-slate-600 text-xs sm:text-sm leading-relaxed line-clamp-3 mb-4">
                      {article.summary}
                    </p>
                  </div>
                </div>
              </article>
            </RevealBlock>
          ))}
        </div>
      </div>
    </section>
  );
};
