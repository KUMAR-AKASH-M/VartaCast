"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { API_URL, getSessionUser, getSessionToken } from '../../../utils/auth';
import Lobby from '../../../components/Lobby';
import RoomContent from '../../../components/RoomContent';

export default function Room({ params }) {
  const { roomId } = params;
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get('invite') || '';

  const [userName, setUserName] = useState("Guest");
  const [hasJoined, setHasJoined] = useState(false);
  const [deviceSettings, setDeviceSettings] = useState(null);

  // Real auth: signed-in Google users enter directly. Unauthenticated visitors
  // with a signed ?invite= token enter as named guests without signing in.
  const [checkedSession, setCheckedSession] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  const [inviteStatus, setInviteStatus] = useState({ checking: false, valid: false, message: '', title: '' });
  const [guestNameDraft, setGuestNameDraft] = useState('');
  const [guestNameError, setGuestNameError] = useState('');
  const [guestNameConfirmed, setGuestNameConfirmed] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sessionUser = getSessionUser();
      if (sessionUser?.name) {
        setUserName(sessionUser.name);
        setHasSession(true);
      } else {
        const storedName = localStorage.getItem("userName");
        if (storedName) {
          setGuestNameDraft(storedName);
        }
        setHasSession(!!getSessionToken());
      }
      setCheckedSession(true);
    }
  }, []);

  useEffect(() => {
    if (!checkedSession || hasSession || !inviteToken) return;
    let cancelled = false;

    const validateInvite = async () => {
      setInviteStatus({ checking: true, valid: false, message: '', title: '' });
      try {
        const res = await fetch(
          `${API_URL}/api/guest-invite/validate?roomId=${encodeURIComponent(roomId)}&token=${encodeURIComponent(inviteToken)}`
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data.valid) {
          setInviteStatus({
            checking: false,
            valid: false,
            message: data.message || 'This guest invite link is invalid or has expired.',
            title: ''
          });
          return;
        }
        setInviteStatus({
          checking: false,
          valid: true,
          message: '',
          title: data.title || ''
        });
      } catch (err) {
        if (cancelled) return;
        setInviteStatus({
          checking: false,
          valid: false,
          message: 'Could not verify guest invite link. Please check your connection and try again.',
          title: ''
        });
      }
    };

    validateInvite();
    return () => {
      cancelled = true;
    };
  }, [checkedSession, hasSession, inviteToken, roomId]);

  const handleGuestNameSubmit = (e) => {
    e.preventDefault();
    const trimmed = guestNameDraft.replace(/\s+/g, ' ').trim().slice(0, 50);
    if (!trimmed) {
      setGuestNameError('Please enter your display name to join.');
      return;
    }
    setGuestNameError('');
    setUserName(trimmed);
    setGuestNameConfirmed(true);
  };

  if (checkedSession && !hasSession) {
    if (!inviteToken) {
      return (
        <div className="booth flex-1 flex items-center justify-center min-h-[100dvh]">
          <div className="max-w-md mx-4 text-center p-8 bg-white/5 border border-white/10 rounded-2xl">
            <h2 className="text-xl font-bold text-white mb-2">Sign in to enter this studio</h2>
            <p className="text-gray-400 text-sm mb-6">
              Studios are for signed-in creators and invited guests. Sign in with Google on the home page, or ask the host for a guest link.
            </p>
            <Link href="/" className="inline-block px-4 py-2 rounded-lg bg-[#F5F2EB] hover:bg-white text-[#171614] text-white text-sm font-semibold">
              Go to sign-in
            </Link>
          </div>
        </div>
      );
    }

    if (inviteStatus.checking) {
      return (
        <div className="booth flex-1 flex items-center justify-center min-h-[100dvh] p-4">
          <div className="max-w-md w-full mx-4 text-center p-8 bg-white/5 border border-white/10 rounded-2xl">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[#D94126] mb-3" />
            <p className="text-gray-300 text-sm">Checking guest invite…</p>
          </div>
        </div>
      );
    }

    if (!inviteStatus.valid) {
      return (
        <div className="booth flex-1 flex items-center justify-center min-h-[100dvh] p-4">
          <div className="max-w-md w-full mx-4 text-center p-8 bg-white/5 border border-red-500/30 rounded-2xl">
            <h2 className="text-xl font-bold text-white mb-2">Guest link unavailable</h2>
            <p className="text-red-300 text-sm mb-6">{inviteStatus.message}</p>
            <Link href="/" className="inline-block px-4 py-2 rounded-lg bg-[#F5F2EB] hover:bg-white text-[#171614] text-white text-sm font-semibold">
              Go to VartaCast
            </Link>
          </div>
        </div>
      );
    }

    if (!guestNameConfirmed) {
      return (
        <div className="booth flex-1 flex items-center justify-center min-h-[100dvh] p-4">
          <div className="max-w-md w-full p-8 bg-gray-900/80 border border-white/15 rounded-2xl shadow-2xl">
            <span className="inline-block text-xs font-semibold uppercase tracking-wider text-[#A6A096] mb-2">
              Guest Invite
            </span>
            <h2 className="text-2xl font-bold text-white mb-1">
              {inviteStatus.title || `Studio ${roomId}`}
            </h2>
            <p className="text-gray-400 text-sm mb-6">
              Enter your display name to join as a guest — no Google account required.
            </p>
            <form onSubmit={handleGuestNameSubmit} className="space-y-4">
              <div>
                <label htmlFor="guestName" className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">
                  Display Name
                </label>
                <input
                  id="guestName"
                  type="text"
                  value={guestNameDraft}
                  onChange={(e) => setGuestNameDraft(e.target.value)}
                  maxLength={50}
                  autoFocus
                  placeholder="e.g. Priya Sharma"
                  className="w-full bg-gray-800 border border-white/20 text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F5F2EB]"
                />
                {guestNameError && (
                  <p className="text-xs text-red-400 mt-2">{guestNameError}</p>
                )}
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#F5F2EB] hover:bg-white text-[#171614] text-white text-sm font-semibold transition-colors"
              >
                Continue to Lobby
              </button>
            </form>
          </div>
        </div>
      );
    }
  }

  const handleJoin = (settings) => {
    if (settings?.displayName) setUserName(settings.displayName);
    setDeviceSettings(settings);
    setHasJoined(true);
  };

  if (!hasJoined) {
    return (
      <Lobby
        roomId={roomId}
        userName={userName}
        onJoin={handleJoin}
        studioTitle={inviteStatus.title || ''}
      />
    );
  }

  return (
    <RoomContent 
      roomId={roomId} 
      userName={userName} 
      deviceSettings={deviceSettings}
      guestInviteToken={!hasSession ? inviteToken : null}
      isGuest={!hasSession && Boolean(inviteToken)}
    />
  );
}
