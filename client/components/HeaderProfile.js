"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSessionUser, clearSession } from '../utils/auth';

// Header profile: shows the signed-in Google user (picture + name) and
// a Logout button. Replaces the hardcoded placeholder avatar the mock
// auth used to show. Listens for session changes so it updates
// when the user signs in or out without a page reload.
export default function HeaderProfile() {
  const router = useRouter();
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

  return (
    <div className="flex items-center space-x-3">
      <span className="hidden sm:block text-sm font-medium text-gray-200">{user.name}</span>
      <div className="w-8 h-8 rounded-full bg-indigo-900 border-2 border-orange-500 overflow-hidden">
        {user.picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.picture} alt={user.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span className="w-full h-full flex items-center justify-center text-sm font-bold text-white">
            {(user.name || '?')[0].toUpperCase()}
          </span>
        )}
      </div>
      <button
        onClick={handleLogout}
        className="text-xs text-gray-400 hover:text-white px-3 py-1 border border-white/10 rounded-lg hover:bg-white/10 transition-colors"
      >
        Logout
      </button>
    </div>
  );
}
