import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { AnimatedWords, RevealBlock } from "./ui/AnimatedText";

interface FooterProps {
  onSelectTrackById?: (id: string) => void;
  onBlogClick?: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Concave quarter-circle fillet used to create smooth inverted corner cutouts */
const CornerFillet: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={`w-6 h-6 pointer-events-none select-none ${className}`}
  >
    <path d="M 0 0 L 24 0 L 24 24 A 24 24 0 0 0 0 0 Z" fill="#F7F7F5" />
  </svg>
);

export const Footer: React.FC<FooterProps> = ({ onBlogClick }) => {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = email.trim().toLowerCase();
    setErrorMessage("");

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase
          .from("newsletter_subscribers")
          .insert({ email: cleanEmail });

        if (error) {
          const msg = (error.message || "").toLowerCase();
          if (error.code === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
            setStatusMessage("You're already on the insider list!");
            setSubscribed(true);
            return;
          }
          throw error;
        }
      }

      setStatusMessage("You're on the insider list!");
      setSubscribed(true);
      setEmail("");
    } catch (err: any) {
      setErrorMessage(err?.message || "Could not subscribe right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const socialButtons = (
    <div className="flex items-center gap-2.5">
      <a
        href="https://youtube.com"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="YouTube"
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0A0A0C] text-white hover:bg-[#D4F636] hover:text-black flex items-center justify-center transition-all duration-200 hover:scale-105 border border-white/10 md:border-transparent"
      >
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" />
        </svg>
      </a>

      <a
        href="https://facebook.com"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Facebook"
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0A0A0C] text-white hover:bg-[#D4F636] hover:text-black flex items-center justify-center transition-all duration-200 hover:scale-105 border border-white/10 md:border-transparent"
      >
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 8H6v4h3v12h5V12h3.642L18 8h-4V6.333C14 5.374 14.5 5 15.688 5H18V0h-3.808C10.595 0 9 1.583 9 4.615V8z" />
        </svg>
      </a>

      <a
        href="https://x.com"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="X"
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0A0A0C] text-white hover:bg-[#D4F636] hover:text-black flex items-center justify-center transition-all duration-200 hover:scale-105 border border-white/10 md:border-transparent"
      >
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </a>

      <a
        href="https://instagram.com"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Instagram"
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0A0A0C] text-white hover:bg-[#D4F636] hover:text-black flex items-center justify-center transition-all duration-200 hover:scale-105 border border-white/10 md:border-transparent"
      >
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      </a>
    </div>
  );

  return (
    <footer
      id="footer"
      className="bg-[#F7F7F5] px-3 sm:px-6 lg:px-10 pt-6 pb-8 sm:pb-12"
    >
      <div className="max-w-[1360px] mx-auto relative bg-[#0A0A0C] text-white rounded-[28px] sm:rounded-[36px] px-6 sm:px-12 lg:px-16 pt-10 sm:pt-14 pb-10 md:pb-8 overflow-visible shadow-xl shadow-black/15">
        {/* Desktop Top-Right Notched Social Cutout */}
        <div className="hidden md:flex items-center bg-[#F7F7F5] pl-4 pb-4 rounded-bl-[28px] absolute -top-px -right-px z-20">
          <CornerFillet className="absolute top-0 -left-[23px]" />
          <CornerFillet className="absolute right-0 -bottom-[23px]" />
          {socialButtons}
        </div>

        {/* Top Statement Header */}
        <div className="max-w-4xl mb-10 sm:mb-14 md:pr-56">
          <RevealBlock trigger="scroll" delayMs={0}>
            <p className="text-base sm:text-xl lg:text-2xl text-zinc-400 font-normal tracking-tight mb-2">
              Practical skills — learn anywhere, build anytime.
            </p>
          </RevealBlock>
          <AnimatedWords
            as="h2"
            trigger="scroll"
            baseDelayMs={80}
            staggerMs={60}
            text="Skills That Actually Pay"
            accentPhrase="Actually Pay"
            accentBarClassName="bg-[#D4F636]/25"
            className="text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-white leading-[1.08]"
          />
          {/* Mobile Social Row */}
          <div className="mt-6 md:hidden">{socialButtons}</div>
        </div>

        {/* Main Split: Newsletter & Brand (Left) + 3 Link Columns (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 pb-12 sm:pb-16">
          {/* Left Column: Newsletter + Brand Mark */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-10">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-white mb-1.5">
                  Subscribe newsletter
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-xs">
                  Subscribe to our newsletter to get the latest AI creator workflows and updates.
                </p>
              </div>

              {subscribed ? (
                <div className="inline-flex items-center gap-2.5 bg-white/10 border border-white/20 px-5 py-3 rounded-full text-sm font-semibold text-white">
                  <CheckCircle2 className="w-4 h-4 text-[#D4F636] shrink-0" />
                  <span>{statusMessage || "You're on the insider list!"}</span>
                </div>
              ) : (
                <div className="max-w-md space-y-2">
                  <form
                    onSubmit={handleSubscribe}
                    noValidate
                    className="bg-white rounded-full p-1.5 pl-4 flex items-center gap-2 shadow-sm focus-within:ring-2 focus-within:ring-[#D4F636]"
                  >
                    <Mail className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMessage) setErrorMessage("");
                      }}
                      placeholder="enter your email"
                      aria-label="Email address for Skill2Bills newsletter"
                      disabled={loading}
                      className="flex-1 min-w-0 bg-transparent text-slate-900 placeholder:text-slate-500 text-xs sm:text-sm outline-none disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="bg-[#D4F636] hover:bg-[#c2e42b] text-black font-bold text-xs sm:text-sm px-5 py-2.5 rounded-full transition-colors shrink-0 cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving</span>
                        </>
                      ) : (
                        <span>Subscribe</span>
                      )}
                    </button>
                  </form>
                  {errorMessage && (
                    <p
                      role="alert"
                      className="text-xs text-red-400 flex items-center gap-1.5 pl-2"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMessage}</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Brand Lockup + Short Descriptor */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 pt-2">
              <Link to="/" className="inline-flex items-center gap-2.5 group shrink-0">
                <BrandLogo className="w-9 h-9" />
                <span className="text-xl font-extrabold tracking-tight text-white">
                  Skill<span className="text-[#D4F636]">2</span>Bills
                </span>
              </Link>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-[230px]">
                Master in-demand AI influencer, video clipping, and digital creator skills.
              </p>
            </div>
          </div>

          {/* Right Column: 3 Navigation Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 lg:pl-8">
            <div>
              <h4 className="text-sm font-semibold text-white mb-4">Quick Links</h4>
              <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-400">
                <li>
                  <Link to="/support" className="hover:text-[#D4F636] transition-colors">
                    Contact Us
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-white mb-4">More</h4>
              <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-400">
                <li>
                  {onBlogClick ? (
                    <button
                      type="button"
                      onClick={onBlogClick}
                      className="hover:text-[#D4F636] transition-colors cursor-pointer text-left"
                    >
                      Blogs
                    </button>
                  ) : (
                    <Link to="/blog" className="hover:text-[#D4F636] transition-colors">
                      Blogs
                    </Link>
                  )}
                </li>
                {import.meta.env.VITE_DISCORD_INVITE_URL && (
                  <li>
                    <a
                      href={import.meta.env.VITE_DISCORD_INVITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#D4F636] transition-colors"
                    >
                      Community Discord
                    </a>
                  </li>
                )}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h4 className="text-sm font-semibold text-white mb-4">Legal &amp; Policy Links</h4>
              <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-400">
                <li>
                  <Link to="/terms" className="hover:text-[#D4F636] transition-colors">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-[#D4F636] transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/earnings-disclaimer"
                    className="hover:text-[#D4F636] transition-colors"
                  >
                    Earnings Disclaimer
                  </Link>
                </li>
                <li>
                  <Link to="/support" className="hover:text-[#D4F636] transition-colors">
                    Frequently Asked Questions
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Educational Compliance Note + Bottom Utility Bar */}
        <div className="pt-5 md:pl-[340px] lg:pl-[380px] flex flex-col gap-3">
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Skill2Bills provides skills training and project feedback. We do not guarantee income, brand deals, platform monetization eligibility, or job placement.
          </p>

          <div className="flex flex-wrap items-center md:justify-end gap-x-6 gap-y-2 text-xs text-zinc-400">
            <Link to="/privacy" className="hover:text-[#D4F636] transition-colors">
              Privacy policy
            </Link>
            <Link to="/terms" className="hover:text-[#D4F636] transition-colors">
              Terms and conditions
            </Link>
            <Link to="/earnings-disclaimer" className="hover:text-[#D4F636] transition-colors">
              Disclaimer
            </Link>
          </div>

          {/* Mobile Copyright Fallback */}
          <p className="text-xs text-zinc-500 pt-2 md:hidden">
            &copy; 2026 Skill2Bills Education. All rights reserved.
          </p>
        </div>

        {/* Desktop Bottom-Left Notched Copyright Cutout */}
        <div className="hidden md:flex items-center bg-[#F7F7F5] pr-6 pt-4 pb-2 rounded-tr-[28px] absolute -bottom-px -left-px z-20">
          <CornerFillet className="absolute left-0 -top-[23px] rotate-180" />
          <CornerFillet className="absolute bottom-0 -right-[23px] rotate-180" />
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
            &copy; 2026 Skill2Bills Education. All rights reserved.
          </span>
        </div>
      </div>
    </footer>
  );
};
