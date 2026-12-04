"use client";

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { getSessionUser, clearSession } from '../utils/auth';

/**
 * Single account menu in the top header: shows the signed-in user's avatar and name,
 * and opens a dropdown containing email details and Logout.
 */
export default function HeaderProfile() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const refresh = () => setUser(getSessionUser());
    refresh();
    window.addEventListener('vartacast-session-changed', refresh);
    return () => window.removeEventListener('vartacast-session-changed', refresh);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  if (!user) {
    return null;
  }

  const handleLogout = () => {
    setMenuOpen(false);
    clearSession();
    setUser(null);
    router.push('/');
  };

  const inRoomRoute = pathname?.startsWith('/room/');

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="Account menu"
        className="flex items-center space-x-2.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
      >
        <div className="w-7 h-7 rounded-full bg-indigo-900 border-2 border-orange-500 overflow-hidden shrink-0">
          {user.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.picture} alt={user.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <span className="w-full h-full flex items-center justify-center text-xs font-bold text-white">
              {(user.name || '?')[0].toUpperCase()}
            </span>
          )}
        </div>
        <span className="hidden sm:block text-sm font-medium text-gray-200 max-w-[160px] truncate">{user.name}</span>
        <svg className={`w-4 h-4 text-gray-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-60 bg-gray-900/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl py-2 z-50"
        >
          <div className="px-4 py-2.5 border-b border-white/10">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            {user.email && (
              <p className="text-xs text-gray-400 truncate mt-0.5">{user.email}</p>
            )}
          </div>

          {!inRoomRoute && (
            <Link
              href="/recordings"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="block px-4 py-2 text-sm text-gray-200 hover:text-white hover:bg-white/10 transition-colors"
            >
              Recordings Library
            </Link>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="w-full text-left px-4 py-2 text-sm font-medium text-red-300 hover:text-red-200 hover:bg-red-500/15 transition-colors"
          >
            Logout
          </button>
        </div>
      )}
    </div>
  );
}
