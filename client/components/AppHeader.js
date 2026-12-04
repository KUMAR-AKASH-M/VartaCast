"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import HeaderProfile from "./HeaderProfile";

/**
 * Shared top navigation bar. Hides top-level Home / Recordings tabs while
 * inside a studio route (/room/*) so users do not accidentally abandon setup
 * or an active recording session.
 */
export default function AppHeader() {
  const pathname = usePathname();
  const inRoomRoute = pathname?.startsWith('/room/');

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
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center mr-3 shadow-lg shadow-orange-500/20 group-hover:shadow-orange-500/40 transition-all">
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <span className="text-xl font-bold text-white tracking-wide">
                  VartaCast <span className="text-orange-400 font-light">Studio</span>
                </span>
              </Link>
            )}
            {!inRoomRoute && (
              <nav className="ml-10 flex items-center space-x-1">
                <Link href="/" className="px-4 py-2 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/10 transition-all">
                  Home
                </Link>
                <Link href="/recordings" className="px-4 py-2 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/10 transition-all">
                  Recordings
                </Link>
              </nav>
            )}
          </div>
          <div className="flex items-center space-x-4">
            {!inRoomRoute && (
              <button
                type="button"
                title="Preferences"
                aria-label="Preferences"
                className="text-gray-300 hover:text-white transition-colors"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            )}
            <HeaderProfile />
          </div>
        </div>
      </div>
    </header>
  );
}
