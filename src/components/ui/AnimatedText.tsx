import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";

type TextElementTag = "h1" | "h2" | "h3" | "h4" | "p" | "span" | "div";

interface AnimatedWordsProps {
  text: string;
  as?: TextElementTag;
  className?: string;
  trigger?: "mount" | "scroll";
  baseDelayMs?: number;
  staggerMs?: number;
  /** Exact substring to accent with an animated lime underline bar */
  accentPhrase?: string;
  accentBarClassName?: string;
}

/**
 * Splits a headline or statement into individually masked words that glide
 * upward in sequence. SSR-safe: renders clean visible text in prerendered HTML
 * and triggers client-side scroll/mount reveals without hydration mismatch.
 */
export const AnimatedWords: React.FC<AnimatedWordsProps> = ({
  text,
  as = "h2",
  className = "",
  trigger = "scroll",
  baseDelayMs = 0,
  staggerMs = 45,
  accentPhrase,
  accentBarClassName = "bg-[#D4F636]",
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const [revealState, setRevealState] = useState<"idle" | "waiting" | "visible">(
    trigger === "mount" ? "visible" : "idle"
  );

  useEffect(() => {
    if (trigger === "mount") {
      setRevealState("visible");
      return;
    }

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const rect = node.getBoundingClientRect();
    // Keep already-visible or scrolled-past sections visible with zero flash
    if (rect.top <= window.innerHeight * 0.94) {
      return;
    }

    setRevealState("waiting");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealState("visible");
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -30px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [trigger]);

  const tokens = text.split(" ");
  const accentStartIdx = accentPhrase ? text.indexOf(accentPhrase) : -1;
  const accentEndIdx =
    accentPhrase && accentStartIdx !== -1 ? accentStartIdx + accentPhrase.length : -1;

  let cursor = 0;
  const wordItems = tokens.map((word, idx) => {
    const start = cursor;
    const end = start + word.length;
    cursor = end + 1;
    const isAccented =
      accentStartIdx !== -1 && start >= accentStartIdx && end <= accentEndIdx;
    return { word, idx, isAccented };
  });

  const Tag = as as React.ElementType;

  return (
    <Tag ref={containerRef} className={className} aria-label={text}>
      {wordItems.map(({ word, idx, isAccented }) => {
        const delay = baseDelayMs + idx * staggerMs;
        const isWaiting = revealState === "waiting";
        const isVisible = revealState === "visible";

        return (
          <React.Fragment key={`${word}-${idx}`}>
            <span
              aria-hidden="true"
              className="inline-block overflow-hidden align-bottom pb-[0.06em] -mb-[0.06em]"
            >
              <span
                className={`inline-block relative ${
                  isVisible ? "animate-word-rise" : ""
                }`}
                style={{
                  opacity: isWaiting ? 0 : undefined,
                  transform: isWaiting ? "translate3d(0, 105%, 0)" : undefined,
                  animationDelay: isVisible ? `${delay}ms` : undefined,
                }}
              >
                {isAccented && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 bottom-[0.08em] h-[0.26em] -z-10 rounded-sm ${accentBarClassName} ${
                      isVisible ? "animate-highlight-sweep" : ""
                    }`}
                    style={{
                      transform: isWaiting ? "scaleX(0)" : undefined,
                      animationDelay: isVisible ? `${delay + 260}ms` : undefined,
                    }}
                  />
                )}
                <span className="relative z-10">{word}</span>
              </span>
            </span>
            {idx < wordItems.length - 1 ? " " : null}
          </React.Fragment>
        );
      })}
    </Tag>
  );
};

interface RevealBlockProps {
  children: React.ReactNode;
  className?: string;
  trigger?: "mount" | "scroll";
  delayMs?: number;
}

/**
 * Smooth GPU-composited fade + upward glide container for paragraphs, CTAs, and cards.
 */
export const RevealBlock: React.FC<RevealBlockProps> = ({
  children,
  className = "",
  trigger = "scroll",
  delayMs = 0,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [revealState, setRevealState] = useState<"idle" | "waiting" | "visible">(
    trigger === "mount" ? "visible" : "idle"
  );

  useEffect(() => {
    if (trigger === "mount") {
      setRevealState("visible");
      return;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const rect = node.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.94) {
      return;
    }

    setRevealState("waiting");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealState("visible");
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [trigger]);

  const isWaiting = revealState === "waiting";
  const isVisible = revealState === "visible";

  return (
    <div
      ref={ref}
      className={`${isVisible ? "animate-block-rise" : ""} ${className}`}
      style={{
        opacity: isWaiting ? 0 : undefined,
        transform: isWaiting ? "translate3d(0, 22px, 0)" : undefined,
        animationDelay: isVisible ? `${delayMs}ms` : undefined,
      }}
    >
      {children}
    </div>
  );
};

interface RotatingPhraseProps {
  phrases: string[];
  intervalMs?: number;
  className?: string;
}

/**
 * Continuously cycles short creator economy focus phrases using Framer Motion
 * AnimatePresence so hero text remains dynamic and kinetic after initial load.
 */
export const RotatingPhrase: React.FC<RotatingPhraseProps> = ({
  phrases,
  intervalMs = 2600,
  className = "",
}) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (phrases.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % phrases.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [phrases.length, intervalMs]);

  return (
    <LazyMotion features={domAnimation}>
      <span className={`inline-flex items-center overflow-hidden align-bottom ${className}`}>
        <AnimatePresence mode="wait" initial={false}>
          <m.span
            key={phrases[index]}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="inline-block"
          >
            {phrases[index]}
          </m.span>
        </AnimatePresence>
      </span>
    </LazyMotion>
  );
};
