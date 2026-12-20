"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { getSessionUser } from "../utils/auth";
import HeaderProfile from "./HeaderProfile";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const LANDING_NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Why VartaCast", href: "#why-vartacast" },
  { label: "FAQ", href: "#faq" },
];

/**
 * Shared top navigation bar.
 * - On the landing route (/), stays fixed (64px), starts subtly translucent over
 *   the hero top gradient, and transitions to dark frosted glass on scroll.
 * - Provides a responsive hamburger menu for landing links on small viewports.
 * - Preserves the dark studio bar on library/recording/room routes.
 */
export default function AppHeader() {
  const pathname = usePathname();
  const inRoomRoute = pathname?.startsWith("/room/");
  const isLandingRoute = pathname === "/";
  const [sessionUser, setSessionUser] = useState(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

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

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const useDarkScrolledSurface = isLandingRoute && isScrolled;

  return (
    <header
      className={`fixed top-0 w-full z-50 transition-colors duration-200 ${
        isLandingRoute
          ? useDarkScrolledSurface
            ? "bg-gray-950/90 backdrop-blur-md border-b border-white/10 shadow-lg shadow-black/30"
            : "bg-gray-950/20 backdrop-blur-[2px] border-b border-transparent"
          : "bg-gray-950/85 backdrop-blur-lg border-b border-white/10"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 gap-2 sm:gap-3">
          {/* Far Top-Left: Logo + Landing / App Nav Links */}
          <div className="flex items-center min-w-0">
            {inRoomRoute ? (
              <div className="flex-shrink-0 flex items-center select-none">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-700 to-red-700 flex items-center justify-center mr-3 shadow-lg shadow-orange-950/40">
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <span className="text-xl font-bold text-white tracking-wide">
                  VartaCast <span className="text-orange-300 font-medium">Studio</span>
                </span>
              </div>
            ) : (
              <Link
                href="/"
                className="flex-shrink-0 min-h-[44px] flex items-center group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 pr-1"
              >
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-700 to-red-700 flex items-center justify-center mr-2 sm:mr-3 shadow-lg shadow-orange-950/40 group-hover:shadow-orange-900/50 transition-all">
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <span className="text-lg sm:text-xl font-bold tracking-wide whitespace-nowrap text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                  VartaCast{" "}
                  <span className="hidden sm:inline font-medium text-orange-300">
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
                    className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-gray-100 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            )}

            {!inRoomRoute && !isLandingRoute && (
              <nav aria-label="App navigation" className="ml-2 sm:ml-10 flex items-center space-x-1">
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
          <div className="flex items-center space-x-1.5 sm:space-x-3 shrink-0">
            {isLandingRoute ? (
              <>
                {sessionUser ? (
                  <>
                    <HeaderProfile />
                    <Link
                      href="/recordings"
                      className={`hidden sm:inline-flex min-h-[44px] items-center px-4 sm:px-5 py-2 rounded-full text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 transition-all ${
                        useDarkScrolledSurface
                          ? "bg-orange-700 hover:bg-orange-800 text-white border border-orange-500/40 shadow-sm"
                          : "bg-gray-950/60 hover:bg-gray-950/85 text-white border border-white/70 backdrop-blur-sm"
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
                      className="hidden sm:inline-flex min-h-[44px] items-center px-3 py-2 text-sm font-semibold whitespace-nowrap rounded-lg text-gray-100 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new Event("vartacast-header-start-cta"));
                      }}
                      className={`min-h-[44px] inline-flex items-center px-3.5 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 transition-all ${
                        useDarkScrolledSurface
                          ? "bg-orange-700 hover:bg-orange-800 text-white border border-orange-500/40 shadow-sm"
                          : "bg-gray-950/60 hover:bg-gray-950/85 text-white border border-white/70 backdrop-blur-sm"
                      }`}
                    >
                      Start for Free
                    </button>
                  </>
                )}

                {/* Mobile Hamburger Menu (landing route) */}
                <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                  <SheetTrigger asChild>
                    <button
                      type="button"
                      aria-label="Open navigation menu"
                      aria-expanded={mobileMenuOpen}
                      className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-gray-100 hover:text-white hover:bg-white/10 border border-white/15 bg-gray-950/50 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                    >
                      <Menu className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </SheetTrigger>
                  <SheetContent
                    side="right"
                    className="w-72 sm:w-80 bg-gray-950 border-l border-white/15 p-0 flex flex-col"
                  >
                    <SheetHeader className="px-5 h-16 flex-row items-center justify-between space-y-0 border-b border-white/10">
                      <SheetTitle className="text-base font-bold text-white">
                        VartaCast <span className="text-orange-300 font-medium">Studio</span>
                      </SheetTitle>
                      <SheetClose asChild>
                        <button
                          type="button"
                          aria-label="Close navigation menu"
                          className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-gray-200 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                        >
                          <X className="w-5 h-5" aria-hidden="true" />
                        </button>
                      </SheetClose>
                    </SheetHeader>

                    <nav aria-label="Mobile landing navigation" className="flex-1 px-4 py-5 space-y-1">
                      {LANDING_NAV_LINKS.map((item) => (
                        <a
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className="min-h-[44px] flex items-center px-3 rounded-xl text-base font-medium text-gray-100 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                        >
                          {item.label}
                        </a>
                      ))}

                      <div className="pt-4 mt-4 border-t border-white/10 space-y-2">
                        {sessionUser ? (
                          <Link
                            href="/recordings"
                            onClick={() => setMobileMenuOpen(false)}
                            className="min-h-[44px] flex items-center justify-center px-4 rounded-xl bg-orange-700 hover:bg-orange-800 text-white text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                          >
                            Open Library
                          </Link>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setMobileMenuOpen(false);
                                window.dispatchEvent(new Event("vartacast-trigger-google-signin"));
                              }}
                              className="w-full min-h-[44px] flex items-center justify-center px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                            >
                              Login
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMobileMenuOpen(false);
                                window.dispatchEvent(new Event("vartacast-header-start-cta"));
                              }}
                              className="w-full min-h-[44px] flex items-center justify-center px-4 rounded-xl bg-orange-700 hover:bg-orange-800 text-white text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                            >
                              Start for Free
                            </button>
                          </>
                        )}
                      </div>
                    </nav>
                  </SheetContent>
                </Sheet>
              </>
            ) : (
              <HeaderProfile />
            )}
          </div>
        </div>
      </div>

      {isLandingRoute && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: shouldReduceMotion ? scrollYProgress : smoothScrollProgress }}
          className={`absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-orange-500 via-orange-400 to-red-500 pointer-events-none transition-opacity duration-200 ${
            useDarkScrolledSurface ? "opacity-90" : "opacity-0"
          }`}
        />
      )}
    </header>
  );
}
