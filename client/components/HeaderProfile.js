"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { getSessionUser, clearSession } from '../utils/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/**
 * Single account menu in the top header built on shadcn DropdownMenu + Avatar.
 * Surface-aware pill (#18): white on light Oxide Desk, dark translucent on
 * dark Oxide Booth headers. While the session is
 * being restored from storage, a same-size skeleton pill reserves the space
 * so the header does not jump when the real pill appears.
 */
export default function HeaderProfile({ lightSurface = false, compact = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setUser(getSessionUser());
      setChecked(true);
    };
    refresh();
    window.addEventListener('vartacast-session-changed', refresh);
    return () => window.removeEventListener('vartacast-session-changed', refresh);
  }, []);

  if (!checked) {
    if (compact) {
      return <span aria-hidden="true" className="inline-block h-7 w-7 rounded-full bg-[#201E1B] border border-[#2D2A26]" />;
    }
    return (
      <span className={lightSurface ? "vc-profile-skeleton" : "vc-profile-skeleton vc-profile-skeleton-dark"} aria-hidden="true">
        <i />
        <b />
      </span>
    );
  }

  if (!user) {
    return null;
  }

  const handleLogout = () => {
    clearSession();
    setUser(null);
    router.push('/');
  };

  const inRoomRoute = pathname?.startsWith('/room/');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className={compact
            ? "min-h-[44px] min-w-[44px] -my-2 flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]"
            : lightSurface
              ? "min-h-[44px] sm:min-w-[132px] flex items-center space-x-2.5 px-2.5 py-1.5 rounded-full border bg-white hover:bg-[#FAF8F4] border-black/10 shadow-[0_4px_16px_rgba(23,22,20,0.06)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171614]"
              : "min-h-[44px] sm:min-w-[132px] flex items-center space-x-2.5 px-2.5 py-1.5 rounded-full border bg-[#1F1D1A]/90 hover:bg-[#2A2824] border-white/10 shadow-[0_4px_16px_rgba(0,0,0,0.25)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]"}
        >
          <Avatar className={compact ? "h-7 w-7 bg-[#F5F2EB] text-[#171614]" : lightSurface ? "h-7 w-7 border border-black/15" : "h-7 w-7 border border-white/25"}>
            {user.picture && (
              <AvatarImage src={user.picture} alt={user.name} referrerPolicy="no-referrer" />
            )}
            <AvatarFallback className={compact || lightSurface ? "bg-[#EFECE4] text-[#171614] font-bold" : "bg-[#2D2A26] text-[#F5F2EB] font-bold"}>
              {(user.name || '?')[0].toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {!compact && (
          <span className={`vc-profile-name hidden sm:block text-sm font-medium max-w-[160px] truncate ${lightSurface ? "text-[#171614]" : "text-[#F5F2EB]"}`}>
            {user.name}
          </span>
          )}
          {!compact && (
          <svg
            className={`w-4 h-4 ml-auto ${lightSurface ? "text-[#4A463F]" : "text-[#A6A096]"}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-60 bg-[#FAF8F4] border-black/10 text-[#171614] shadow-[0_18px_44px_rgba(23,22,20,0.16)]"
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-0.5">
            <p className="text-sm font-semibold text-[#171614] truncate">{user.name}</p>
            {user.email && (
              <p className="text-xs text-[#4A463F] truncate">{user.email}</p>
            )}
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator className="bg-black/10" />

        {!inRoomRoute && (
          <DropdownMenuItem
            asChild
            className="text-[#171614] focus:bg-[#EFECE4] focus:text-[#171614]"
          >
            <Link href="/recordings">Recordings Library</Link>
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          onClick={handleLogout}
          className="text-[#B3341E] focus:bg-[#FBE9E4] focus:text-[#8F2A16] font-medium"
        >
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
