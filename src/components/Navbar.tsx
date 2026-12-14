import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight, ChevronUp, X, ArrowUpRight } from "lucide-react";
import { COURSE_TRACKS, CourseTrack } from "../data/contentData";
import { BrandLogo } from "./BrandLogo";
import { AuthUser } from "../lib/auth";

interface NavbarProps {
  onSelectTrack: (track: CourseTrack | string) => void;
  onExploreClick?: () => void;
  onHomeClick?: () => void;
  currentUser?: AuthUser | null;
  onLoginClick?: () => void;
  onSignUpClick?: () => void;
  onLogout?: () => void;
  onBlogClick?: () => void;
}

const TRACK_ITEMS = [
  {
    id: "ai-influencer",
    slug: "ai-virtual-influencers",
    label: "AI & Virtual Influencers",
    track: COURSE_TRACKS[0],
  },
  {
    id: "content-creation",
    slug: "content-clipping",
    label: "Content Clipping",
    track: COURSE_TRACKS[1],
  },
  {
    id: "live-streaming",
    slug: "live-streaming",
    label: "Live Streaming & Gaming",
    track: COURSE_TRACKS[2],
  },
  {
    id: "youtube-automation",
    slug: "youtube-automation",
    label: "Faceless YouTube Automation",
    track: COURSE_TRACKS[3],
  },
];

export const Navbar: React.FC<NavbarProps> = ({
  onSelectTrack,
  onExploreClick,
  onHomeClick,
  currentUser,
  onLoginClick,
  onSignUpClick,
  onLogout,
  onBlogClick,
}) => {
  const [programmesOpen, setProgrammesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileProgrammesOpen, setMobileProgrammesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProgrammesOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header
      id="main-navbar"
      className="bg-[#0A0A0C]/95 backdrop-blur-md text-white sticky top-0 z-40 border-b border-white/10 transition-all"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8 lg:px-12 h-[72px] flex items-center justify-between gap-6">
        {/* Left Zone: Brand Mark + Name */}
        <button
          type="button"
          onClick={onHomeClick}
          className="flex items-center gap-2.5 group cursor-pointer text-left shrink-0"
        >
          <BrandLogo className="w-8 h-8 sm:w-9 sm:h-9" />
          <span className="text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
            Path<span className="text-[#D4F636]">ivo</span>
          </span>
        </button>

        {/* Center Zone: 4 Clean Single-Line Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-8 text-sm font-medium text-zinc-300"
        >
          <button
            type="button"
            onClick={() => onExploreClick?.()}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 py-2"
          >
            Explore
          </button>

          {/* Programmes Dropdown */}
          <div
            className="relative"
            ref={dropdownRef}
            onMouseEnter={() => setProgrammesOpen(true)}
            onMouseLeave={() => setProgrammesOpen(false)}
          >
            <button
              type="button"
              onClick={() => setProgrammesOpen((prev) => !prev)}
              aria-expanded={programmesOpen}
              className={`relative flex items-center gap-1.5 transition-colors py-2 cursor-pointer whitespace-nowrap shrink-0 ${
                programmesOpen ? "text-[#D4F636]" : "text-zinc-300 hover:text-white"
              }`}
            >
              <span>Programmes</span>
              {programmesOpen ? (
                <ChevronUp className="w-4 h-4 text-[#D4F636]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-400" />
              )}
              {programmesOpen && (
                <span className="absolute -bottom-[17px] left-0 right-0 h-[2px] bg-[#D4F636] rounded-t-sm" />
              )}
            </button>

            {programmesOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full pt-3 z-50">
                <div className="w-80 bg-white rounded-2xl shadow-2xl border border-slate-200/90 text-slate-900 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      onExploreClick?.();
                      setProgrammesOpen(false);
                    }}
                    className="w-full text-left px-6 py-4 text-slate-900 font-semibold text-[15px] hover:bg-slate-50 transition-colors border-b border-slate-200/80 flex items-center justify-between cursor-pointer group"
                  >
                    <span>All Programmes</span>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-black transition-colors" />
                  </button>

                  <div className="px-6 pt-4 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Explore by Track
                  </div>

                  <div className="pb-3">
                    {TRACK_ITEMS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectTrack(item.slug);
                          setProgrammesOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-6 py-3 text-[14px] font-medium transition-colors cursor-pointer text-left text-slate-700 hover:text-black hover:bg-slate-50 group"
                      >
                        <span className="truncate pr-2">{item.label}</span>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-black group-hover:translate-x-0.5 transition-all shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onBlogClick?.()}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 py-2"
          >
            Blog
          </button>

          <Link
            to="/pricing"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-2"
          >
            Pricing
          </Link>

          <Link
            to="/support"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-2"
          >
            Support
          </Link>
        </nav>

        {/* Right Zone: Dual Pill Actions + Mobile Minimal Menu Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <>
              <button
                type="button"
                onClick={onLogout}
                className="hidden sm:inline-flex items-center justify-center border border-white/25 hover:border-white/50 text-white text-sm font-medium px-5 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Log Out
              </button>
              <button
                type="button"
                onClick={onSignUpClick}
                className="hidden sm:inline-flex items-center justify-center bg-[#D4F636] hover:bg-[#c2e42b] text-black text-sm font-bold px-5 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                Dashboard
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onLoginClick}
                className="hidden sm:inline-flex items-center justify-center border border-white/25 hover:border-white/50 text-white text-sm font-medium px-5 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={onSignUpClick}
                className="hidden sm:inline-flex items-center justify-center bg-[#D4F636] hover:bg-[#c2e42b] text-black text-sm font-bold px-5 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                Join for Free
              </button>
            </>
          )}

          {/* Clean two-line minimal mobile drawer toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-2 text-white hover:text-[#D4F636] focus:outline-none cursor-pointer"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="w-6 h-6" />
            ) : (
              <svg
                className="w-6 h-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="4" y1="9" x2="20" y2="9" />
                <line x1="4" y1="15" x2="20" y2="15" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#0A0A0C] border-t border-white/10 px-6 py-6 space-y-5 shadow-xl text-white">
          <div className="space-y-4 text-sm font-medium text-zinc-300">
            <button
              type="button"
              onClick={() => {
                onExploreClick?.();
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left py-1 text-white hover:text-[#D4F636] font-semibold cursor-pointer"
            >
              Explore
            </button>

            <div className="border-y border-white/10 py-3">
              <button
                type="button"
                onClick={() => setMobileProgrammesOpen((prev) => !prev)}
                className="w-full flex items-center justify-between py-1 text-left text-white hover:text-[#D4F636] font-semibold transition-colors cursor-pointer"
              >
                <span>Programmes</span>
                {mobileProgrammesOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#D4F636]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-zinc-400" />
                )}
              </button>

              {mobileProgrammesOpen && (
                <div className="mt-2.5 bg-white text-slate-900 rounded-2xl p-4 space-y-3 shadow-lg border border-slate-200/50">
                  <button
                    type="button"
                    onClick={() => {
                      onExploreClick?.();
                      setMobileMenuOpen(false);
                      setMobileProgrammesOpen(false);
                    }}
                    className="flex items-center justify-between w-full text-left py-1 text-slate-900 hover:text-black text-xs sm:text-sm font-semibold cursor-pointer group"
                  >
                    <span>All Programmes</span>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-black" />
                  </button>
                  {TRACK_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTrack(item.slug);
                        setMobileMenuOpen(false);
                        setMobileProgrammesOpen(false);
                      }}
                      className="flex items-center justify-between w-full text-left py-1 text-slate-700 hover:text-black text-xs sm:text-sm font-medium cursor-pointer group"
                    >
                      <span>{item.label}</span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-black" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onBlogClick?.();
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left py-1 text-white hover:text-[#D4F636] font-semibold cursor-pointer"
            >
              Blog
            </button>

            <Link
              to="/pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-1 text-white hover:text-[#D4F636] font-semibold"
            >
              Pricing
            </Link>

            <Link
              to="/support"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-1 text-white hover:text-[#D4F636] font-semibold"
            >
              Support
            </Link>

            <a
              href="#footer"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-1 text-zinc-400 hover:text-[#D4F636] font-medium"
            >
              Newsletter &amp; Updates
            </a>
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            {currentUser ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSignUpClick?.();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full bg-[#D4F636] hover:bg-[#c2e42b] text-black font-bold py-3 rounded-full text-center text-sm transition-colors cursor-pointer"
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogout?.();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full border border-white/25 hover:border-white/50 text-white font-semibold py-3 rounded-full text-center text-sm transition-colors cursor-pointer"
                >
                  Log Out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSignUpClick?.();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full bg-[#D4F636] hover:bg-[#c2e42b] text-black font-bold py-3 rounded-full text-center text-sm transition-colors cursor-pointer"
                >
                  Join for Free
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoginClick?.();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full border border-white/25 hover:border-white/50 text-white font-semibold py-3 rounded-full text-center text-sm transition-colors cursor-pointer"
                >
                  Log In
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
