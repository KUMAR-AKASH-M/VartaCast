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
  // #6: detail/edit/sync dark is intentional Oxide Booth post-production;
  // library/legal/shared/404 are light Oxide Desk. A 404 announces itself
  // (app/not-found.js) because its pathname can look like a dark route.
  const [isNotFound, setIsNotFound] = useState(false);
  const isLightRoute = isNotFound || !pathname?.startsWith("/recordings/");
  const [sessionUser, setSessionUser] = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false);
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
    const refresh = () => { setSessionUser(getSessionUser()); setSessionChecked(true); };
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
    setIsNotFound(false);
  }, [pathname]);

  useEffect(() => {
    const onNotFound = (e) => setIsNotFound(Boolean(e.detail));
    window.addEventListener("vartacast-not-found", onNotFound);
    return () => window.removeEventListener("vartacast-not-found", onNotFound);
  }, []);

  const useDarkScrolledSurface = isLandingRoute && isScrolled;

  // Landing (/) renders the Oxide Desk floating pill nav itself (app/page.js),
  // exactly as in the approved demo. The shared bar stays on app routes only,
  // with a spacer so fixed-header offset matches the old layout pt-16.
  // Landing + studio room render their own headers (Oxide Desk pill /
  // Oxide Booth single row); shared bar stays on other app routes.
  if (isLandingRoute || inRoomRoute) return null;

  return (
    <>
    <div aria-hidden="true" className="h-[76px] shrink-0" style={{background:isLightRoute?"#F5F2EB":"#111110"}} />
    <header className="fixed top-3 inset-x-3 sm:inset-x-6 z-50">
      <div className={`max-w-[1120px] mx-auto px-2 sm:px-4 py-2 rounded-full border backdrop-blur-md shadow-[0_10px_30px_rgba(23,22,20,0.08)] ${isLightRoute?"bg-[#FAF8F4]/92 border-black/10":"bg-[#1A1917]/92 border-white/10"}`}>
        <div className="flex justify-between items-center min-h-[44px] gap-2 sm:gap-3">
          {/* Far Top-Left: Logo + Landing / App Nav Links */}
          <div className="flex items-center min-w-0">
            {inRoomRoute ? (
              <div className="flex-shrink-0 flex items-center gap-2 select-none pl-1.5" aria-label="VartaCast">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D94126] flex-none" aria-hidden="true" />
                <span className="font-bold text-[#F5F2EB] whitespace-nowrap">VartaCast</span>
              </div>
            ) : (
              <Link
                href="/"
                className={`flex-shrink-0 min-h-[44px] flex items-center gap-2 rounded-full pl-1.5 pr-1 font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${isLightRoute ? "text-[#171614] focus-visible:ring-[#171614]" : "text-[#F5F2EB] focus-visible:ring-[#F5F2EB]"}`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#D94126] flex-none" aria-hidden="true" />
                VartaCast
              </Link>
            )}

            {!inRoomRoute && isLandingRoute && (
              <nav aria-label="Primary landing navigation" className="hidden md:flex ml-8 items-center space-x-1">
                {LANDING_NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-[#5F5A52] hover:text-[#171614] hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171614] transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            )}

            {!inRoomRoute && !isLandingRoute && (
              <nav aria-label="App navigation" className="ml-1 sm:ml-6 flex items-center gap-1 sm:gap-2">
                {(() => {
                  const isPublicRoute = isNotFound
                    || ["/privacy", "/terms", "/support"].includes(pathname)
                    || pathname?.startsWith("/shared/");
                  const loggedOut = sessionChecked && !sessionUser;
                  return [
                    // Home stays reachable on phone on legal/shared/404
                    // (and whenever logged out); only the library/detail
                    // phone nav drops it to save room for Recordings.
                    { label: "Home", href: "/", active: pathname === "/", hideXs: !isPublicRoute && !loggedOut },
                    // Recordings is account-only: hidden when logged out,
                    // and swapped for Home on public-route phones.
                    ...(loggedOut ? [] : [{ label: "Recordings", href: "/recordings", active: pathname === "/recordings" || pathname?.startsWith("/recordings/"), hideXs: isPublicRoute }]),
                  ];
                })().map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    className={`${item.hideXs ? "hidden min-[420px]:inline-flex" : "inline-flex"} min-h-[44px] items-center px-2.5 sm:px-3.5 py-2 rounded-full text-[13px] sm:text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${isLightRoute ? "focus-visible:ring-[#171614]" : "focus-visible:ring-[#F5F2EB]"} transition-colors ${
                      item.active
                        ? isLightRoute
                          ? "text-[#171614] bg-[#EFECE4]"
                          : "text-[#F5F2EB] bg-white/10"
                        : isLightRoute
                          ? "text-[#3D3933] hover:text-[#D94126]"
                          : "text-[#E8E2D6] hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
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
                      className={`hidden sm:inline-flex min-h-[44px] items-center px-4 sm:px-5 py-2 rounded-full text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171614] focus-visible:ring-offset-2 transition-all ${
"bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] border border-[#171614] shadow-sm"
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
                      className="hidden sm:inline-flex min-h-[44px] items-center px-3 py-2 text-sm font-semibold whitespace-nowrap rounded-lg text-[#171614] hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171614] transition-colors"
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new Event("vartacast-header-start-cta"));
                      }}
                      className={`min-h-[44px] inline-flex items-center px-3.5 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171614] focus-visible:ring-offset-2 transition-all ${
"bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] border border-[#171614] shadow-sm"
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
                      className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#171614] hover:bg-black/5 border border-black/10 bg-white/60 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171614] transition-colors"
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
                        VartaCast <span className="text-gray-300 font-medium">Studio</span>
                      </SheetTitle>
                      <SheetClose asChild>
                        <button
                          type="button"
                          aria-label="Close navigation menu"
                          className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-gray-200 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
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
                          className="min-h-[44px] flex items-center px-3 rounded-xl text-base font-medium text-gray-100 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
                        >
                          {item.label}
                        </a>
                      ))}

                      <div className="pt-4 mt-4 border-t border-white/10 space-y-2">
                        {sessionUser ? (
                          <Link
                            href="/recordings"
                            onClick={() => setMobileMenuOpen(false)}
                            className="min-h-[44px] flex items-center justify-center px-4 rounded-xl bg-[#F5F2EB] hover:bg-white text-[#171614] text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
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
                              className="w-full min-h-[44px] flex items-center justify-center px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
                            >
                              Login
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMobileMenuOpen(false);
                                window.dispatchEvent(new Event("vartacast-header-start-cta"));
                              }}
                              className="w-full min-h-[44px] flex items-center justify-center px-4 rounded-xl bg-[#F5F2EB] hover:bg-white text-[#171614] text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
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
              <HeaderProfile lightSurface={isLightRoute} />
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
    </>
  );
}