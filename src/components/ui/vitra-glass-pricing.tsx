import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { motion, useReducedMotion, useSpring } from "framer-motion";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";

export interface VitraPlan {
  id: string;
  name: string;
  /** Numeric price. 0 = Free. */
  price: number;
  /** Formatted price label override when needed; Odometer animates `price` automatically. */
  metaLabel: string;
  tagline?: string;
  featuresLabel?: string;
  features: string[];
  popular?: boolean;
  badgeText?: string;
  ctaLabel?: string;
  isCurrentActive?: boolean;
  isLifetime?: boolean;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
}

export interface VitraPricingProps {
  plans: VitraPlan[];
  /** Backdrop image refracted behind the glass cards. */
  image?: string;
  defaultSelected?: string;
  /** Currency symbol prefix shown before numeric digits (e.g. "$", "₦", "£"). */
  currencySymbol?: string;
  /** Max card tilt in degrees on pointer hover. 0 disables 3D tilt. */
  tilt?: number;
  /** Enable Chromium SVG displacement water-glass refraction; falls back to frosted blur elsewhere. */
  water?: boolean;
  onSelect?: (plan: VitraPlan) => void;
  /** Optional header content rendered above the glass cards inside the atmospheric stage. */
  headerContent?: React.ReactNode;
  /** Optional controls rendered directly above the cards (e.g. payment provider switch). */
  controlsContent?: React.ReactNode;
  /** Optional footer / strip / history sections rendered below the cards inside the stage. */
  footerContent?: React.ReactNode;
  className?: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function getCurrencySymbol(currency: string = "USD"): string {
  const safeCurrency = (currency || "USD").toUpperCase();
  try {
    const parts = new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: safeCurrency,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0);
    const sym = parts.find((p) => p.type === "currency")?.value;
    return sym || safeCurrency;
  } catch {
    return safeCurrency;
  }
}

function useFinePointer() {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    setFine(mq.matches);
    const onChange = () => setFine(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return fine;
}

/* ───────────────────────── price odometer ───────────────────────── */

function Odometer({
  value,
  live,
  currencySymbol,
  isLifetime,
}: {
  value: number;
  live: boolean;
  currencySymbol: string;
  isLifetime?: boolean;
}) {
  if (value === 0) {
    return (
      <span className="vt-price">
        <span>Free</span>
      </span>
    );
  }

  const hasDecimals = !Number.isInteger(value);
  const formattedTarget = hasDecimals ? value.toFixed(2) : String(Math.round(value));
  const formattedInitial = hasDecimals ? (0).toFixed(2).padStart(formattedTarget.length, "0") : "0".padStart(formattedTarget.length, "0");
  const chars = (live ? formattedTarget : formattedInitial).split("");

  let wheel = 0;

  return (
    <span className="vt-price" aria-hidden="true">
      <span className="vt-cur">{currencySymbol}</span>
      {chars.map((c, i) => {
        if (c === "." || c === ",") return <span key={i}>{c}</span>;
        const digit = Number(c);
        if (Number.isNaN(digit)) return <span key={i}>{c}</span>;
        const delay = 0.06 * wheel++;
        return (
          <span key={i} className="vt-odo">
            <span
              className="vt-odo-col"
              style={{
                transform: `translateY(${-digit * 10}%)`,
                transitionDelay: `${delay}s`,
              }}
            >
              {DIGITS.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        );
      })}
      {isLifetime && <span className="vt-per">one-time</span>}
    </span>
  );
}

/* ───────────────────────── call to action ───────────────────────── */

type Ripple = { id: number; x: number; y: number; to: number };

function CtaButton({
  label,
  loadingLabel = "Opening Checkout...",
  planName,
  featured,
  loading = false,
  disabled = false,
  isCurrentActive = false,
  fine,
  reduce,
  index,
  onConfirm,
}: {
  label: string;
  loadingLabel?: string;
  planName: string;
  featured: boolean;
  loading?: boolean;
  disabled?: boolean;
  isCurrentActive?: boolean;
  fine: boolean;
  reduce: boolean;
  index: number;
  onConfirm: () => void;
}) {
  const body = useRef<HTMLSpanElement>(null);
  const [pressed, setPressed] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const lx = useSpring(0, { stiffness: 220, damping: 26 });
  const ly = useSpring(0, { stiffness: 220, damping: 26 });

  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!fine || reduce || disabled || loading) return;
    const r = e.currentTarget.getBoundingClientRect();
    lx.set(((e.clientX - r.left) / r.width - 0.5) * 10);
    ly.set(((e.clientY - r.top) / r.height - 0.5) * 6);
  };

  const release = () => {
    setPressed(false);
    lx.set(0);
    ly.set(0);
  };

  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (disabled || loading) return;
    setPressed(true);
    if (reduce || !body.current) return;
    const r = body.current.getBoundingClientRect();
    setRipples((rs) => [
      ...rs,
      {
        id: e.timeStamp,
        x: e.clientX - r.left,
        y: e.clientY - r.top,
        to: (r.width / 40) * 2.4,
      },
    ]);
  };

  const displayLabel = loading ? loadingLabel : label;

  const rollingText = (
    <>
      <span>{displayLabel}</span>
      <span>{displayLabel}</span>
    </>
  );

  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`vt-cta vt-in-up${featured ? " is-on" : ""}${loading ? " is-busy" : ""}${isCurrentActive && !loading ? " is-active-plan" : ""}`}
      style={{ "--vt-d": `${0.95 + index * 0.1}s` } as CSSProperties}
      aria-busy={loading}
      onPointerMove={move}
      onPointerDown={down}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={release}
      onPointerCancel={release}
      onClick={() => {
        if (!disabled && !loading) onConfirm();
      }}
    >
      <motion.span
        ref={body}
        className="vt-cta-body"
        aria-hidden="true"
        style={{ x: lx, y: ly }}
        animate={{ scale: pressed && !reduce ? 0.965 : 1 }}
        transition={pressed ? { duration: 0.18, ease: "easeOut" } : { type: "spring", stiffness: 420, damping: 20 }}
      >
        <span className="vt-cta-fill" />
        <span className="vt-cta-shine" />
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            className="vt-ripple"
            style={{ left: r.x, top: r.y }}
            initial={{ scale: 0, opacity: 0.55 }}
            animate={{ scale: r.to, opacity: 0 }}
            transition={{ duration: 0.9, ease: [0.25, 1, 0.5, 1] }}
            onAnimationComplete={() => setRipples((rs) => rs.filter((x) => x.id !== r.id))}
          />
        ))}
        <span className="vt-labels vt-labels-light">{rollingText}</span>
        <span className="vt-labels vt-labels-dark">{rollingText}</span>
        <span className="vt-chip">
          <span className="vt-chip-bg" />
          <span className="vt-arrows">
            {isCurrentActive && !loading ? (
              <>
                <ShieldCheck size={14} strokeWidth={2.2} />
                <ArrowRight size={14} strokeWidth={2.2} />
              </>
            ) : (
              <>
                <ArrowRight size={14} strokeWidth={2.2} />
                <ArrowRight size={14} strokeWidth={2.2} />
              </>
            )}
          </span>
        </span>
        <span className="vt-spin" />
      </motion.span>
      <span className="vt-sr">{loading ? loadingLabel : `${label} — ${planName}`}</span>
    </button>
  );
}

/* ───────────────────────── plan card ───────────────────────── */

function PlanCard({
  plan,
  index,
  live,
  ready,
  selected,
  currencySymbol,
  tilt,
  fine,
  reduce,
  onSelect,
}: {
  plan: VitraPlan;
  index: number;
  live: boolean;
  ready: boolean;
  selected: boolean;
  currencySymbol: string;
  tilt: number;
  fine: boolean;
  reduce: boolean;
  onSelect: (plan: VitraPlan) => void;
}) {
  const rx = useSpring(0, { stiffness: 120, damping: 20 });
  const ry = useSpring(0, { stiffness: 120, damping: 20 });
  const gx = useSpring(0, { stiffness: 260, damping: 30 });
  const gy = useSpring(0, { stiffness: 260, damping: 30 });
  const [glare, setGlare] = useState(false);
  const canTilt = fine && !reduce && ready && tilt > 0;

  const move = (e: ReactPointerEvent<HTMLElement>) => {
    if (!canTilt) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    ry.set((px - 0.5) * tilt);
    rx.set((0.5 - py) * tilt * 0.82);
    gx.set(e.clientX - r.left);
    gy.set(e.clientY - r.top);
    if (!glare) setGlare(true);
  };

  const leave = () => {
    rx.set(0);
    ry.set(0);
    setGlare(false);
  };

  const confirm = useCallback(() => onSelect(plan), [onSelect, plan]);
  const spoken =
    plan.price === 0
      ? "Free forever"
      : `${currencySymbol}${Number.isInteger(plan.price) ? plan.price : plan.price.toFixed(2)} ${plan.isLifetime ? "one-time lifetime payment" : ""}`;
  const d = (s: number) => ({ "--vt-d": `${s}s` }) as CSSProperties;

  return (
    <article
      className={`vt-slot${plan.popular ? " is-popular" : ""}${selected ? " is-selected" : ""}`}
      aria-labelledby={`${plan.id}-vt-name`}
      onPointerMove={move}
      onPointerLeave={leave}
    >
      <div className="vt-lift" style={d(0.2 + index * 0.12)}>
        <motion.div
          className="vt-card"
          style={{ rotateX: rx, rotateY: ry, transformPerspective: 1100, ...d(0.2 + index * 0.12) }}
        >
          <div className="vt-rim" aria-hidden="true">
            <i />
          </div>
          <div className="vt-sheen" aria-hidden="true" />
          <motion.div
            className="vt-glare"
            aria-hidden="true"
            style={{ x: gx, y: gy }}
            animate={{ opacity: glare ? 1 : 0 }}
            transition={{ duration: glare ? 0.45 : 0.7, ease: EASE }}
          />

          <header className="vt-head">
            <div className="vt-plan-top">
              <p className="vt-name vt-in-up" id={`${plan.id}-vt-name`} style={d(0.45 + index * 0.06)}>
                {plan.name}
              </p>
              {plan.badgeText && (
                <span className="vt-kicker vt-in-up" style={d(0.5 + index * 0.06)}>
                  {plan.badgeText}
                </span>
              )}
            </div>

            <h3 className="vt-amount">
              <Odometer
                value={plan.price}
                live={live}
                currencySymbol={currencySymbol}
                isLifetime={plan.isLifetime}
              />
              <span className="vt-sr">{spoken}</span>
            </h3>

            <p className="vt-meta vt-in-up" style={d(0.55 + index * 0.06)}>
              <span>{plan.metaLabel}</span>
            </p>

            {plan.tagline && (
              <p className="vt-tagline vt-in-up" style={d(0.6 + index * 0.06)}>
                {plan.tagline}
              </p>
            )}
          </header>

          <hr className="vt-rule" style={d(0.55 + index * 0.1)} />

          <div className="vt-feats-wrap">
            {plan.featuresLabel && (
              <p className="vt-feats-label vt-in-up" style={d(0.62 + index * 0.08)}>
                {plan.featuresLabel}
              </p>
            )}
            <ul className="vt-feats">
              {plan.features.map((f, j) => (
                <li
                  className="vt-feat"
                  key={`${plan.id}-${j}`}
                  style={d(0.64 + (index * plan.features.length + j) * 0.03)}
                >
                  <span className="vt-feat-ic">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>

          <CtaButton
            label={plan.ctaLabel || "Get Started"}
            loadingLabel={plan.loadingLabel}
            planName={plan.name}
            featured={Boolean(plan.popular)}
            loading={Boolean(plan.loading)}
            disabled={Boolean(plan.disabled)}
            isCurrentActive={Boolean(plan.isCurrentActive)}
            fine={fine}
            reduce={reduce}
            index={index}
            onConfirm={confirm}
          />
        </motion.div>
      </div>
    </article>
  );
}

/* ───────────────────────── section ───────────────────────── */

/**
 * Pathivo Vitra Glass Pricing Stage:
 * Liquid-glass pricing panes adapted to Pathivo's obsidian + chartreuse (#D4F636) identity.
 */
export default function VitraPricing({
  plans,
  image,
  defaultSelected,
  currencySymbol = "$",
  tilt = 9,
  water = false,
  onSelect,
  headerContent,
  controlsContent,
  footerContent,
  className = "",
}: VitraPricingProps) {
  const reduce = useReducedMotion() ?? false;
  const fine = useFinePointer();
  const grid = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState(
    defaultSelected ?? plans.find((p) => p.popular)?.id ?? plans[0]?.id ?? "",
  );
  const filterId = `vt-water-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const useWaterFilter = Boolean(water && image);

  // Intro lands cleanly, then price odometer rolls and 3D tilt activates.
  useEffect(() => {
    if (reduce) {
      setLive(true);
      setReady(true);
      return;
    }
    const a = window.setTimeout(() => setLive(true), 420);
    const b = window.setTimeout(() => setReady(true), 1200);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [reduce]);

  // Mobile horizontal snap alignment onto featured plan.
  useLayoutEffect(() => {
    const g = grid.current;
    if (!g || g.scrollWidth <= g.clientWidth) return;
    const i = Math.max(0, plans.findIndex((p) => p.popular));
    const el = g.children[i] as HTMLElement | undefined;
    if (el) g.scrollLeft = el.offsetLeft - (g.clientWidth - el.offsetWidth) / 2;
  }, [plans]);

  const choose = useCallback(
    (plan: VitraPlan) => {
      setSelected(plan.id);
      onSelect?.(plan);
    },
    [onSelect],
  );

  const twoColumn = plans.length <= 2;

  return (
    <section
      className={`vt-stage${reduce ? " vt-still" : ""}${twoColumn ? " vt-two" : ""} ${className}`}
      aria-label="Membership Pricing"
    >
      <style>{css(useWaterFilter ? filterId : null)}</style>

      {useWaterFilter && (
        <svg className="vt-defs" aria-hidden="true" width="0" height="0">
          <filter id={filterId} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.0055 0.01" numOctaves={2} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={42} xChannelSelector="R" yChannelSelector="G" result="d" />
            <feGaussianBlur in="d" stdDeviation={7} result="b" />
            <feColorMatrix in="b" type="saturate" values="1.4" />
          </filter>
        </svg>
      )}

      <div className="vt-inner">
        {headerContent}

        {controlsContent && <div className="vt-controls">{controlsContent}</div>}

        <div ref={grid} className="vt-grid">
          {plans.map((p, i) => (
            <PlanCard
              key={p.id}
              plan={p}
              index={i}
              live={live}
              ready={ready}
              selected={selected === p.id}
              currencySymbol={currencySymbol}
              tilt={tilt}
              fine={fine}
              reduce={reduce}
              onSelect={choose}
            />
          ))}
        </div>

        {footerContent}
      </div>
    </section>
  );
}

/* ───────────────────────── styles ───────────────────────── */

const css = (filterId: string | null) => `
.vt-stage{
  --vt-cream:#f6f5f2;
  --vt-ink:#09090b;
  --vt-lime:#D4F636;
  --vt-gold:#FACC15;
  --vt-ease:cubic-bezier(.22,1,.36,1);
  --vt-expo:cubic-bezier(.16,1,.3,1);
  --vt-spring:cubic-bezier(.34,1.56,.64,1);
  position:relative; isolation:isolate; width:100%;
  display:flex; flex-direction:column; align-items:center; justify-content:flex-start;
  padding:clamp(44px,6vh,76px) 16px clamp(56px,8vh,92px); overflow:hidden;
  background:#000000; color:rgba(246,245,242,.94);
  font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  -webkit-font-smoothing:antialiased; color-scheme:dark;
}
.vt-stage *,.vt-stage *::before,.vt-stage *::after{box-sizing:border-box}
.vt-sr{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}

.vt-inner{
  position:relative; z-index:2; width:100%; max-width:1040px; margin:0 auto;
  display:flex; flex-direction:column; gap:32px;
}

.vt-defs{position:absolute;width:0;height:0}

/* intro animations */
.vt-lift{display:flex;flex:1;animation:vt-lift 1.3s var(--vt-expo) var(--vt-d) both;transform-origin:50% 100%}
.vt-in-up{animation:vt-up .85s var(--vt-expo) var(--vt-d) both}
@keyframes vt-lift{from{transform:translateY(64px) scale(.98)}}
@keyframes vt-up{from{transform:translateY(14px);opacity:0}}
@keyframes vt-in{from{opacity:0}}
@keyframes vt-draw{from{transform:scaleX(0)}}
@keyframes vt-feat{from{transform:translateX(-14px);opacity:0}}
@keyframes vt-ic{from{transform:scale(0) rotate(-90deg)}}

.vt-controls{position:relative;z-index:2;display:flex;justify-content:center}

/* grid */
.vt-grid{
  position:relative;z-index:2;display:grid;
  grid-template-columns:repeat(3,minmax(0,330px));
  justify-content:center;gap:22px;width:100%;
}
.vt-stage.vt-two .vt-grid{
  grid-template-columns:repeat(2,minmax(0,440px));
  gap:26px;
}
.vt-slot{position:relative;display:flex}

.vt-card{
  position:relative;flex:1;display:flex;flex-direction:column;min-height:540px;
  border-radius:28px;border:1px solid rgba(255,255,255,.16);
  background:linear-gradient(150deg,rgba(255,255,255,.15),rgba(255,255,255,.04) 36%,rgba(255,255,255,.015) 66%,rgba(255,255,255,.09)),rgba(9,10,12,.48);
  -webkit-backdrop-filter:blur(16px) saturate(150%);backdrop-filter:blur(16px) saturate(150%);
  ${filterId ? `backdrop-filter:url(#${filterId}) brightness(1.03);` : ""}
  box-shadow:inset 1.5px 1.5px 0 rgba(255,255,255,.36),inset -1px -1px 0 rgba(255,255,255,.10),inset 0 0 0 1px rgba(255,255,255,.04),
    inset 0 18px 40px -18px rgba(255,255,255,.14),inset 0 -30px 60px -30px rgba(255,255,255,.07),0 30px 70px -28px rgba(0,0,0,.82);
  overflow:hidden;
  animation:vt-in 1.3s var(--vt-expo) var(--vt-d) both;
}

/* iridescent rim: turning conic gradient masked to 1px glass edge */
.vt-rim{position:absolute;inset:0;z-index:3;border-radius:inherit;padding:1px;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);
  overflow:hidden;pointer-events:none;opacity:.45;transition:opacity .6s var(--vt-ease)}
.vt-rim i{position:absolute;inset:-60%;animation:vt-spin 11s linear infinite;background:conic-gradient(from 0deg,
  transparent 0 6%,var(--vt-lime) 11%,transparent 17%,transparent 30%,rgba(255,255,255,.9) 36%,transparent 42%,
  transparent 55%,var(--vt-gold) 61%,transparent 67%,transparent 80%,rgba(255,255,255,.65) 86%,transparent 92%)}
.vt-slot:nth-child(2) .vt-rim i{animation-duration:8.5s;animation-direction:reverse}
.vt-slot.is-selected .vt-rim,.vt-slot:hover .vt-rim{opacity:1}
@keyframes vt-spin{to{transform:rotate(1turn)}}

/* featured Lifetime Premium plan: taller lift, chartreuse rim + ambient lime halo */
.vt-slot.is-popular{margin-block:-8px;z-index:1}
.vt-slot.is-popular::before{
  content:"";position:absolute;inset:-38px -28px;z-index:-1;pointer-events:none;border-radius:60px;
  background:radial-gradient(52% 50% at 50% 42%,rgba(212,246,54,.20),rgba(212,246,54,.05) 56%,transparent 76%);
}
.vt-slot.is-popular .vt-card{
  border-color:rgba(212,246,54,.36);
  background:linear-gradient(150deg,rgba(212,246,54,.10),rgba(255,255,255,.04) 36%,rgba(255,255,255,.015) 66%,rgba(212,246,54,.07)),rgba(11,13,10,.56);
  box-shadow:inset 1.5px 1.5px 0 rgba(212,246,54,.45),inset -1px -1px 0 rgba(255,255,255,.12),
    inset 0 18px 40px -18px rgba(212,246,54,.14),0 38px 90px -28px rgba(0,0,0,.95),0 0 84px -18px rgba(212,246,54,.26);
}
.vt-slot.is-popular .vt-rim{padding:1.5px;opacity:1}
.vt-slot.is-popular .vt-rim::before{content:"";position:absolute;inset:0;
  background:linear-gradient(180deg,rgba(212,246,54,.65),rgba(255,255,255,.22) 32%,rgba(212,246,54,.12) 70%,rgba(212,246,54,.42))}
.vt-slot.is-popular .vt-rim i{background:conic-gradient(from 0deg,
  transparent 0 4%,var(--vt-lime) 10%,#fff 13%,transparent 20%,transparent 28%,var(--vt-gold) 35%,#fff 38%,transparent 45%,
  transparent 53%,var(--vt-lime) 60%,transparent 66%,transparent 76%,#fff 82%,var(--vt-lime) 86%,transparent 93%)}

.vt-sheen{position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(70% 34% at 18% 0%,rgba(255,255,255,.24),transparent 70%),
  radial-gradient(60% 22% at 90% 100%,rgba(212,246,54,.10),transparent 70%),
  linear-gradient(115deg,transparent 38%,rgba(255,255,255,.05) 46%,transparent 54%)}
.vt-glare{position:absolute;left:0;top:0;width:460px;height:460px;margin:-230px 0 0 -230px;border-radius:50%;pointer-events:none;opacity:0;
  background:radial-gradient(circle,rgba(212,246,54,.14),rgba(255,255,255,.04) 36%,transparent 64%)}

.vt-head,.vt-rule,.vt-feats-wrap,.vt-cta{position:relative;z-index:2}

.vt-head{padding:34px 32px 0}
.vt-plan-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.vt-name{margin:0;font-size:17px;font-weight:700;letter-spacing:-.01em;color:var(--vt-cream)}
.vt-slot.is-popular .vt-name{color:var(--vt-lime)}
.vt-kicker{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--vt-lime)}

.vt-amount{margin:0;font-size:clamp(38px,3.6vw,50px);font-weight:800;line-height:1.05;letter-spacing:-.03em;color:var(--vt-cream)}
.vt-meta{margin:8px 0 0;font-size:12.5px;font-weight:500;color:rgba(246,245,242,.74)}
.vt-tagline{margin:10px 0 0;font-size:13.5px;line-height:1.5;color:rgba(246,245,242,.72)}

.vt-rule{margin:24px 32px;height:1px;border:0;
  background:linear-gradient(90deg,rgba(255,255,255,.28),rgba(255,255,255,.08));
  transform-origin:0 50%;animation:vt-draw 1s var(--vt-expo) var(--vt-d) both}
.vt-slot.is-popular .vt-rule{
  background:linear-gradient(90deg,rgba(212,246,54,.45),rgba(255,255,255,.10));
}

.vt-feats-wrap{padding:0 32px;margin-bottom:32px;flex:1}
.vt-feats-label{margin:0 0 14px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:rgba(246,245,242,.78)}
.vt-feats{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.vt-feat{display:flex;align-items:flex-start;gap:13px;font-size:13.5px;line-height:1.45;color:rgba(246,245,242,.92);animation:vt-feat .75s var(--vt-expo) var(--vt-d) both}
.vt-feat-ic{
  flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;margin-top:1px;
  color:var(--vt-cream);background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);
  animation:vt-ic .7s cubic-bezier(.34,2.2,.64,1) calc(var(--vt-d) + .04s) both;
}
.vt-slot.is-popular .vt-feat-ic{
  color:var(--vt-lime);
  background:rgba(212,246,54,.14);
  border-color:rgba(212,246,54,.38);
}

/* price odometer */
.vt-price{display:inline-flex;align-items:baseline;font-variant-numeric:tabular-nums}
.vt-cur{margin-right:.03em}
.vt-odo{display:inline-block;height:1.06em;overflow:clip;vertical-align:bottom}
.vt-odo-col{display:flex;flex-direction:column;transition:transform 1.05s var(--vt-expo)}
.vt-odo-col>span{display:block;height:1.06em;line-height:1.06;text-align:center}
.vt-per{margin-left:.35em;font-size:.34em;font-weight:700;letter-spacing:.02em;color:var(--vt-lime);text-transform:lowercase}

/* call to action: still hit target, leaning magnetic capsule body */
.vt-cta{
  position:relative;display:block;margin:auto 20px 20px;height:54px;padding:0;border:0;border-radius:999px;background:none;
  cursor:pointer;touch-action:manipulation;font-size:13.5px;font-weight:700;letter-spacing:.01em;-webkit-tap-highlight-color:transparent;
}
.vt-cta:disabled{cursor:not-allowed;opacity:.75}
.vt-cta.is-busy{cursor:progress}
.vt-cta:focus{outline:0}
.vt-cta:focus-visible .vt-cta-body{outline:2px solid var(--vt-lime);outline-offset:4px}
.vt-cta::before{content:"";position:absolute;inset:8px 14px -6px;border-radius:inherit;pointer-events:none;
  background:radial-gradient(60% 100% at 50% 100%,rgba(212,246,54,.42),transparent 72%);opacity:0;transition:opacity .5s var(--vt-ease)}
.vt-cta.is-on::before,.vt-cta.is-busy::before{opacity:1}

.vt-cta-body{
  position:absolute;inset:0;display:block;overflow:hidden;border-radius:inherit;
  background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.03) 60%),rgba(9,9,11,.62);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 -1px 0 rgba(0,0,0,.45),0 10px 24px -12px rgba(0,0,0,.9);
}
.vt-cta-body::after{
  content:"";position:absolute;inset:0;z-index:6;border-radius:inherit;padding:1px;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,.10) 50%,rgba(255,255,255,.24));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);opacity:.65;transition:opacity .4s var(--vt-ease);
}
.vt-cta:hover .vt-cta-body::after{opacity:1}
.vt-cta.is-on .vt-cta-body::after{
  background:linear-gradient(180deg,rgba(212,246,54,.95),rgba(212,246,54,.35) 55%,rgba(212,246,54,.75));
  opacity:1;
}

.vt-cta-fill{
  position:absolute;inset:0;border-radius:inherit;
  background:linear-gradient(180deg,#f6f5f2,#e9e8e3 75%,#deddd7);
  box-shadow:inset 0 -2px 6px rgba(0,0,0,.08),inset 0 1px 0 #fff;
  transform:translateY(104%);transition:transform .65s var(--vt-ease);
}
.vt-cta:hover .vt-cta-fill{transform:none}
.vt-cta.is-on .vt-cta-fill,.vt-cta.is-on.is-busy .vt-cta-fill{
  background:linear-gradient(180deg,#dcfa4a,#D4F636 70%,#c2e42b);
  box-shadow:inset 0 -2px 6px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.6);
  transform:none;
}

.vt-cta-shine{position:absolute;top:0;bottom:0;left:0;width:45%;z-index:2;pointer-events:none;
  background:linear-gradient(100deg,transparent,rgba(255,255,255,.25) 50%,transparent);transform:translateX(-160%) skewX(-18deg)}
.vt-cta.is-on .vt-cta-shine{background:linear-gradient(100deg,transparent,rgba(255,255,255,.75) 50%,transparent)}
.vt-cta:hover .vt-cta-shine{animation:vt-shine .95s var(--vt-ease)}
@keyframes vt-shine{to{transform:translateX(330%) skewX(-18deg)}}

.vt-labels{
  position:absolute;left:18px;right:56px;top:50%;z-index:3;height:1.6em;margin-top:-.8em;line-height:1.6em;
  display:grid;overflow:clip;transition:opacity .35s var(--vt-ease),transform .5s var(--vt-ease);
}
.vt-labels>span{grid-area:1/1;place-self:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;transition:transform .5s var(--vt-ease)}
.vt-labels>span+span{transform:translateY(115%)}
.vt-cta:hover .vt-labels>span:first-child{transform:translateY(-115%)}
.vt-cta:hover .vt-labels>span+span{transform:none}

.vt-labels-light{color:var(--vt-cream)}
.vt-labels-dark{color:var(--vt-ink);opacity:0}
.vt-cta:hover .vt-labels-light{opacity:0}
.vt-cta:hover .vt-labels-dark{opacity:1}
.vt-cta.is-on .vt-labels-light{opacity:0}
.vt-cta.is-on .vt-labels-dark{opacity:1}

.vt-chip{position:absolute;top:6px;bottom:6px;right:6px;z-index:4;aspect-ratio:1;display:grid;place-items:center;border-radius:50%;overflow:hidden;
  transition:opacity .35s var(--vt-ease),transform .5s var(--vt-spring)}
.vt-chip-bg{position:absolute;inset:0;border-radius:inherit;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.16)}
.vt-chip-bg::after{content:"";position:absolute;inset:-1px;border-radius:inherit;background:var(--vt-ink);transform:scale(0);transition:transform .45s var(--vt-spring)}
.vt-cta:hover .vt-chip-bg::after{transform:none}
.vt-cta.is-on .vt-chip-bg,.vt-cta.is-on .vt-chip-bg::after{background:var(--vt-ink);border-color:var(--vt-ink);transform:none}

.vt-arrows{position:relative;width:14px;height:14px}
.vt-arrows svg{position:absolute;inset:0;transition:transform .45s var(--vt-ease)}
.vt-arrows svg:first-child{color:var(--vt-cream)}
.vt-arrows svg+svg{color:var(--vt-lime);transform:translateX(-190%)}
.vt-cta:hover .vt-arrows svg:first-child{transform:translateX(190%)}
.vt-cta:hover .vt-arrows svg+svg{transform:none}
.vt-cta.is-on .vt-arrows svg:first-child{color:var(--vt-lime)}
.vt-cta.is-on .vt-arrows svg+svg{color:var(--vt-lime)}

.vt-spin{position:absolute;left:50%;top:50%;z-index:5;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;
  border:2px solid rgba(9,9,11,.2);border-top-color:var(--vt-ink);opacity:0;pointer-events:none;transition:opacity .25s var(--vt-ease)}
.vt-cta.is-busy .vt-spin{opacity:1;animation:vt-spin .7s linear infinite}
.vt-cta.is-busy .vt-labels,.vt-cta.is-busy .vt-chip{opacity:0!important}

.vt-ripple{position:absolute;z-index:2;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;pointer-events:none;background:rgba(212,246,54,.45)}

@media (max-width:960px){
  .vt-stage.vt-two .vt-grid{grid-template-columns:repeat(2,minmax(0,380px));gap:18px}
  .vt-head{padding:28px 24px 0}
  .vt-rule{margin:20px 24px}
  .vt-feats-wrap{padding:0 24px}
}

@media (max-width:760px){
  .vt-grid,.vt-stage.vt-two .vt-grid{grid-template-columns:1fr;max-width:460px;margin-inline:auto}
  .vt-slot.is-popular{margin-block:0}
  .vt-card{min-height:auto}
}

.vt-still *,.vt-still *::before,.vt-still *::after{animation:none!important;transition-duration:.01ms!important}
@media (prefers-contrast:more){
  .vt-card{border-color:rgba(255,255,255,.55);background:rgba(9,9,11,.9)}
  .vt-feat,.vt-meta{color:var(--vt-cream)}
}
@media (forced-colors:active){
  .vt-card{border:1px solid CanvasText}
  .vt-cta{border:1px solid ButtonText}
}
`;
