import React, { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { AnimatedWords, RevealBlock, RotatingPhrase } from "./ui/AnimatedText";
import creatorPortrait1 from "../assets/images/pathivo_hero_creators_1_1796845563076.jpg";
import creatorPortrait2 from "../assets/images/pathivo_hero_creators_2_1796845563702.jpg";
import creatorPortrait3 from "../assets/images/pathivo_hero_creators_3_1796845563921.jpg";
import creatorPortrait4 from "../assets/images/pathivo_hero_creators_4_1796845565197.jpg";

interface HeroSectionProps {
  onSignUpClick: () => void;
}

const FOCUS_TRACKS = [
  "AI & Virtual Influencers",
  "Short-Form Content Clipping",
  "Live Streaming & Gaming",
  "Faceless YouTube Automation",
];

const HERO_GALLERY = [
  {
    src: creatorPortrait1,
    alt: "Independent digital creators collaborating outdoors in modern minimalist streetwear",
    shape: "rounded-[24px] sm:rounded-[30px]",
    fallbackBg: "bg-[#0A0A0C] text-white",
    fallbackLabel: "Creator Collective",
  },
  {
    src: creatorPortrait2,
    alt: "Two emerging creators smiling in studio daylight wearing black and chartreuse accents",
    shape: "rounded-full",
    fallbackBg: "bg-[#D4F636] text-[#0A0A0C]",
    fallbackLabel: "AI & Visual Storytelling",
  },
  {
    src: creatorPortrait3,
    alt: "Creators reviewing a short-form video edit together on a smartphone in warm studio light",
    shape: "rounded-[24px] sm:rounded-[30px]",
    fallbackBg: "bg-slate-900 text-white",
    fallbackLabel: "Short-Form Production",
  },
  {
    src: creatorPortrait4,
    alt: "Circle of diverse digital creators looking into the camera against bright daylight sky",
    shape: "rounded-full",
    fallbackBg: "bg-[#F4F7E6] text-[#0A0A0C]",
    fallbackLabel: "Creator Community",
  },
] as const;

export const HeroSection: React.FC<HeroSectionProps> = ({ onSignUpClick }) => {
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  return (
    <section
      id="hero"
      className="relative bg-white text-slate-950 pt-14 sm:pt-20 lg:pt-24 pb-12 sm:pb-16 px-4 sm:px-8 lg:px-12 overflow-hidden border-b border-slate-100"
    >
      <div className="relative z-10 max-w-4xl mx-auto text-center flex flex-col items-center">
        <RevealBlock trigger="mount" delayMs={0} className="mb-5">
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600">
            <span>Active Pathways</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <RotatingPhrase
              phrases={FOCUS_TRACKS}
              className="text-slate-950 font-bold border-b-2 border-[#D4F636] pb-0.5"
            />
          </div>
        </RevealBlock>

        <AnimatedWords
          as="h1"
          trigger="mount"
          baseDelayMs={60}
          staggerMs={42}
          text="Learn What's Actually Happening in Content, AI, and Digital Products"
          accentPhrase="Content, AI, and Digital Products"
          accentBarClassName="bg-[#D4F636]"
          className="text-4xl sm:text-6xl md:text-7xl font-black tracking-tight text-slate-950 leading-[1.05] mb-6 max-w-4xl text-balance"
        />

        <RevealBlock trigger="mount" delayMs={260} className="max-w-2xl">
          <p className="text-slate-700 text-lg sm:text-xl font-normal leading-relaxed mb-8">
            Hands-on skills in AI content creation, digital tools, and emerging trends. Learn it, build it, use it for your own content or business.
          </p>
        </RevealBlock>

        <RevealBlock trigger="mount" delayMs={360} className="w-full sm:w-auto mb-7">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              type="button"
              onClick={onSignUpClick}
              className="w-full sm:w-auto bg-[#D4F636] hover:bg-[#c2e42b] text-black font-extrabold px-9 py-4 rounded-full text-base tracking-wide transition-all duration-200 shadow-sm border border-black/10 flex items-center justify-center gap-2.5 group cursor-pointer hover:-translate-y-0.5 active:translate-y-0"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Sign up with Google</span>
            </button>
          </div>
        </RevealBlock>

        <RevealBlock trigger="mount" delayMs={440}>
          <div className="flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-sm text-slate-600 font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-slate-900" aria-hidden="true" />
              <span>Zero prior capital required</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-slate-900" aria-hidden="true" />
              <span>Step-by-step modular blueprints</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-slate-900" aria-hidden="true" />
              <span>Built for beginners &amp; students</span>
            </div>
          </div>
        </RevealBlock>
      </div>

      <RevealBlock trigger="mount" delayMs={500} className="relative z-10 max-w-[1280px] mx-auto mt-10 sm:mt-14">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 items-stretch">
          {HERO_GALLERY.map((item, idx) => (
            <div
              key={item.fallbackLabel}
              className={`aspect-[3/4] w-full overflow-hidden border border-black/10 bg-slate-100 shadow-sm ${item.shape}`}
            >
              {failedImages[idx] ? (
                <div
                  className={`w-full h-full flex items-center justify-center p-6 text-center font-bold tracking-tight text-sm ${item.fallbackBg}`}
                >
                  <span>{item.fallbackLabel}</span>
                </div>
              ) : (
                <img
                  src={item.src}
                  alt={item.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({
                      ...prev,
                      [idx]: true,
                    }))
                  }
                  className="w-full h-full object-cover object-center transition-transform duration-500 hover:scale-[1.03]"
                />
              )}
            </div>
          ))}
        </div>
      </RevealBlock>
    </section>
  );
};
