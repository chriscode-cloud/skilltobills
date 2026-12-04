import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Star } from "lucide-react";
import creatorEditorPortrait from "../assets/images/creator_editor_portrait_1795559160436.jpg";

interface LearnerTestimonial {
  id: string;
  headline: string;
  quote: string;
  name: string;
  role: string;
  avatar: string;
  initials: string;
  rating: string;
}

const LEARNER_TESTIMONIALS: LearnerTestimonial[] = [
  {
    id: "ahmed-alex",
    headline: "This Platform Helped Us Build a Real Creator Brand—Not Just Images",
    quote:
      "Building a virtual creator from scratch forced us to think about brand identity, storytelling, and visual consistency—not just generating pretty visuals. We left with a full character, content calendar, and pitch deck we built ourselves.",
    name: "Ahmed & Alex",
    role: "AI & Virtual Influencers Learners",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=300&auto=format&fit=crop",
    initials: "AA",
    rating: "5.0",
  },
  {
    id: "christian-aboagye",
    headline: "Finally, Structured Modules Instead of Random YouTube Guesswork",
    quote:
      "Before this, I was jumping from one video to another with no clear direction. This platform gave me step-by-step modules and hands-on exercises applied directly to my own broadcast setup instead of figuring everything out alone.",
    name: "Christian Aboagye",
    role: "Live Broadcast Engineering Learner",
    avatar:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=300&auto=format&fit=crop",
    initials: "CA",
    rating: "5.0",
  },
  {
    id: "kofi-mensah",
    headline: "Turned Weekend Editing Hours Into a Repeatable Clipping System",
    quote:
      "The short-form workflow breakdown showed me how to spot retention hooks, format captions cleanly, and package sample reels for creators without getting lost in bloated agency tools.",
    name: "Kofi Mensah",
    role: "Content Clipping Learner",
    avatar: creatorEditorPortrait,
    initials: "KM",
    rating: "5.0",
  },
  {
    id: "nadia-osei",
    headline: "Clear Systems Made Launching My First Channel Feel Achievable",
    quote:
      "Having a structured roadmap for niche research, scripting, and pacing removed all the overwhelm. Every lesson ended with a concrete deliverable I could finish in a single evening session.",
    name: "Nadia Osei",
    role: "Faceless YouTube Automation Learner",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=200&auto=format&fit=crop",
    initials: "NO",
    rating: "5.0",
  },
];

const AvatarWithFallback: React.FC<{
  src: string;
  alt: string;
  initials: string;
}> = ({ src, alt, initials }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed || !src) {
    return (
      <div
        aria-label={alt}
        className="w-11 h-11 rounded-full bg-[#0A0A0C] text-[#D4F636] font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200"
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
      loading="lazy"
    />
  );
};

export const TransformationSection: React.FC = () => {
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = 2;
  const totalPages = Math.ceil(LEARNER_TESTIMONIALS.length / pageSize);

  const visibleTestimonials = LEARNER_TESTIMONIALS.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );

  const handlePrev = () => {
    setPageIndex((prev) => (prev - 1 + totalPages) % totalPages);
  };

  const handleNext = () => {
    setPageIndex((prev) => (prev + 1) % totalPages);
  };

  return (
    <section
      id="transformation"
      className="bg-[#D4F636] py-20 sm:py-28 px-4 sm:px-8 lg:px-16 border-b border-black/10"
    >
      <div className="max-w-[1260px] mx-auto">
        {/* Centered Header */}
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs sm:text-sm font-semibold text-slate-900/80 tracking-wide mb-3">
            Learner Voices
          </p>
          <h2 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight text-slate-950 leading-tight mb-4 text-balance">
            What Our Learners Are Saying
          </h2>
          <p className="text-slate-900 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
            Real stories from real creators—discover how structured Skill2Bills pathways turn spare hours into tangible creative output.
          </p>
        </div>

        {/* 2-Column Framed Testimonial Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 mt-12 sm:mt-14 items-stretch">
          {visibleTestimonials.map((item) => (
            <div
              key={item.id}
              className="bg-[#0A0A0C] rounded-[28px] sm:rounded-[34px] p-2.5 sm:p-3 flex flex-col shadow-sm"
            >
              <article className="bg-white rounded-[20px] sm:rounded-[24px] p-7 sm:p-10 flex flex-col justify-between flex-1">
                <div>
                  <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-[1.28] mb-4">
                    &ldquo;{item.headline}&rdquo;
                  </h3>
                  <p className="text-slate-500 text-sm sm:text-[15px] leading-relaxed mb-8">
                    {item.quote}
                  </p>
                </div>

                {/* Author + Ratings Footer */}
                <div className="flex items-center justify-between gap-4 pt-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarWithFallback
                      src={item.avatar}
                      alt={item.name}
                      initials={item.initials}
                    />
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-950 text-sm sm:text-base leading-tight truncate">
                        {item.name}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {item.role}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end shrink-0">
                    <div
                      className="flex items-center gap-0.5 mb-1"
                      aria-label={`${item.rating} out of 5 stars`}
                    >
                      {[0, 1, 2, 3, 4].map((starIdx) => (
                        <Star
                          key={starIdx}
                          className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <div className="flex items-baseline gap-1 text-xs">
                      <span className="font-extrabold text-slate-950 text-sm tabular-nums">
                        {item.rating}
                      </span>
                      <span className="text-slate-600 font-medium">Ratings</span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          ))}
        </div>

        {/* Centered Navigation Arrows */}
        <div className="flex items-center justify-center gap-3 mt-10 sm:mt-12">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous testimonials"
            className="w-11 h-11 rounded-full bg-[#0A0A0C] hover:bg-slate-800 active:scale-95 text-[#D4F636] flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next testimonials"
            className="w-11 h-11 rounded-full bg-[#0A0A0C] hover:bg-slate-800 active:scale-95 text-[#D4F636] flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
};
