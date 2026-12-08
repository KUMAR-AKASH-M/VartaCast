"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getSessionUser } from "../utils/auth";
import HeaderProfile from "./HeaderProfile";

/**
 * Shared top navigation bar. Hides top-level Home / Recordings tabs while
 * inside a studio route (/room/*) so users do not accidentally abandon setup
 * or an active recording session.
 */
export default function AppHeader() {
  const pathname = usePathname();
  const inRoomRoute = pathname?.startsWith('/room/');
  const isLandingRoute = pathname === '/';
  const [sessionUser, setSessionUser] = useState(null);

  useEffect(() => {
    const refresh = () => setSessionUser(getSessionUser());
    refresh();
    window.addEventListener('vartacast-session-changed', refresh);
    return () => window.removeEventListener('vartacast-session-changed', refresh);
  }, []);

  return (
    <header className="fixed top-0 w-full z-50 bg-black/30 backdrop-blur-lg border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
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
                <span className="text-lg sm:text-xl font-bold text-white tracking-wide whitespace-nowrap">
                  VartaCast <span className="hidden sm:inline text-orange-400 font-light">Studio</span>
                </span>
              </Link>
            )}
            {!inRoomRoute && (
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
          <div className="flex items-center space-x-2 sm:space-x-4 shrink-0">
            {isLandingRoute ? (
              sessionUser ? (
                <HeaderProfile />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new Event('vartacast-trigger-google-signin'));
                  }}
                  className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs sm:text-sm font-semibold text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-colors"
                >
                  Sign in
                </button>
              )
            ) : (
              <HeaderProfile />
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
