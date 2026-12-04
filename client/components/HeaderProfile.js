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
 */
export default function HeaderProfile() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);

  useEffect(() => {
    const refresh = () => setUser(getSessionUser());
    refresh();
    window.addEventListener('vartacast-session-changed', refresh);
    return () => window.removeEventListener('vartacast-session-changed', refresh);
  }, []);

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
          className="flex items-center space-x-2.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          <Avatar className="h-7 w-7 border-2 border-orange-500">
            {user.picture && (
              <AvatarImage src={user.picture} alt={user.name} referrerPolicy="no-referrer" />
            )}
            <AvatarFallback>
              {(user.name || '?')[0].toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="hidden sm:block text-sm font-medium text-gray-200 max-w-[160px] truncate">{user.name}</span>
          <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-0.5">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            {user.email && (
              <p className="text-xs text-gray-400 truncate">{user.email}</p>
            )}
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        {!inRoomRoute && (
          <DropdownMenuItem asChild>
            <Link href="/recordings">Recordings Library</Link>
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          onClick={handleLogout}
          className="text-red-300 focus:bg-red-500/15 focus:text-red-200 font-medium"
        >
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
