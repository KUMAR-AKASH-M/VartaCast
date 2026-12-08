"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getSessionUser } from "../utils/auth";
import HeaderProfile from "./HeaderProfile";

const LANDING_NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Why VartaCast", href: "#why-vartacast" },
  { label: "FAQ", href: "#faq" },
];

/**
 * Shared top navigation bar.
 * - On the landing route (/), stays fixed (~64px), starts transparent over the hero
 *   with white text and an outline "Start for Free" pill, and transitions to a solid
 *   light header with dark text and a filled orange CTA pill upon scrolling.
 * - Preserves the dark studio bar on library/recording/room routes.
 */
export default function AppHeader() {
  const pathname = usePathname();
  const inRoomRoute = pathname?.startsWith("/room/");
  const isLandingRoute = pathname === "/";
  const [sessionUser, setSessionUser] = useState(null);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const refresh = () => setSessionUser(getSessionUser());
    refresh();
    window.addEventListener("vartacast-session-changed", refresh);
    return () => window.removeEventListener("vartacast-session-changed", refresh);
  }, []);

  useEffect(() => {
    if (!isLandingRoute) {
      setIsScrolled(false);
      return;
    }
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isLandingRoute]);

  const useLightScrolledSurface = isLandingRoute && isScrolled;

  return (
    <header
      className={`fixed top-0 w-full z-50 transition-colors duration-200 ${
        isLandingRoute
          ? useLightScrolledSurface
            ? "bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-sm"
            : "bg-transparent border-b border-transparent"
          : "bg-black/30 backdrop-blur-lg border-b border-white/10"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 gap-3">
          {/* Far Top-Left: Logo + Landing / App Nav Links */}
          <div className="flex items-center min-w-0">
            {inRoomRoute ? (
              <div className="flex-shrink-0 flex items-center select-none">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center mr-3 shadow-lg shadow-orange-500/20">
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <span className="text-xl font-bold text-white tracking-wide">
                  VartaCast <span className="text-orange-400 font-light">Studio</span>
                </span>
              </div>
            ) : (
              <Link href="/" className="flex-shrink-0 flex items-center group">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center mr-2 sm:mr-3 shadow-lg shadow-orange-500/20 group-hover:shadow-orange-500/40 transition-all">
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <span
                  className={`text-lg sm:text-xl font-bold tracking-wide whitespace-nowrap transition-colors ${
                    useLightScrolledSurface ? "text-gray-900" : "text-white"
                  }`}
                >
                  VartaCast{" "}
                  <span
                    className={`hidden sm:inline font-light transition-colors ${
                      useLightScrolledSurface ? "text-orange-600" : "text-orange-400"
                    }`}
                  >
                    Studio
                  </span>
                </span>
              </Link>
            )}

            {!inRoomRoute && isLandingRoute && (
              <nav aria-label="Primary landing navigation" className="hidden md:flex ml-8 items-center space-x-1">
                {LANDING_NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className={`min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors ${
                      useLightScrolledSurface
                        ? "text-gray-800 hover:text-gray-950 hover:bg-gray-100"
                        : "text-white hover:text-orange-200 hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            )}

            {!inRoomRoute && !isLandingRoute && (
              <nav className="ml-2 sm:ml-10 flex items-center space-x-1">
                <Link
                  href="/"
                  className="hidden sm:inline-flex min-h-[44px] items-center px-4 py-2.5 rounded-lg text-sm font-medium text-gray-200 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-all"
                >
                  Home
                </Link>
                <Link
                  href="/recordings"
                  className="min-h-[44px] inline-flex items-center px-2.5 sm:px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium text-gray-200 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-all whitespace-nowrap"
                >
                  Recordings
                </Link>
              </nav>
            )}
          </div>

          {/* Right Side */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            {isLandingRoute ? (
              <>
                {sessionUser ? (
                  <>
                    <HeaderProfile lightSurface={useLightScrolledSurface} />
                    <Link
                      href="/recordings"
                      className={`min-h-[40px] sm:min-h-[44px] inline-flex items-center px-3.5 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-all ${
                        useLightScrolledSurface
                          ? "bg-orange-500 hover:bg-orange-600 text-white border border-orange-500 shadow-sm"
                          : "bg-transparent hover:bg-white/15 text-white border border-white/85"
                      }`}
                    >
                      Open Library
                    </Link>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new Event("vartacast-trigger-google-signin"));
                      }}
                      className={`min-h-[44px] px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors ${
                        useLightScrolledSurface
                          ? "text-gray-900 hover:text-orange-600"
                          : "text-white hover:text-orange-200"
                      }`}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new Event("vartacast-header-start-cta"));
                      }}
                      className={`min-h-[40px] sm:min-h-[44px] px-3.5 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-all ${
                        useLightScrolledSurface
                          ? "bg-orange-500 hover:bg-orange-600 text-white border border-orange-500 shadow-sm"
                          : "bg-transparent hover:bg-white/15 text-white border border-white/85"
                      }`}
                    >
                      Start for Free
                    </button>
                  </>
                )}
              </>
            ) : (
              <HeaderProfile />
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
