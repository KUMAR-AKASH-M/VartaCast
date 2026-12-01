"use client";

import { useState, useEffect } from 'react';
import { getSessionUser, getSessionToken } from '../../../utils/auth';
import Lobby from '../../../components/Lobby';
import RoomContent from '../../../components/RoomContent';

export default function Room({ params }) {
  const { roomId } = params;
  
  const [userName, setUserName] = useState("Guest");
  const [hasJoined, setHasJoined] = useState(false);
  const [deviceSettings, setDeviceSettings] = useState(null);

  // Real auth: the room page needs a signed-in user — the server
  // rejects an unsigned join-room with a room-error. The name comes from
  // the verified session; the localStorage fallback is only for sessions
  // created before this change.
  const [checkedSession, setCheckedSession] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sessionUser = getSessionUser();
      if (sessionUser?.name) {
        setUserName(sessionUser.name);
        setHasSession(true);
      } else {
        const storedName = localStorage.getItem("userName");
        if (storedName) {
          setUserName(storedName);
        }
        setHasSession(!!getSessionToken());
      }
      setCheckedSession(true);
    }
  }, []);

  if (checkedSession && !hasSession) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="max-w-md text-center p-8 bg-white/5 border border-white/10 rounded-2xl">
          <h2 className="text-xl font-bold text-white mb-2">Sign in to enter this studio</h2>
          <p className="text-gray-400 text-sm mb-6">
            Studios are for signed-in creators and guests now. Sign in with Google on the home page, then come back here.
          </p>
          <a href="/" className="inline-block px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-sm font-semibold">
            Go to sign-in
          </a>
        </div>
      </div>
    );
  }

  const handleJoin = (settings) => {
    setDeviceSettings(settings);
    setHasJoined(true);
  };

  if (!hasJoined) {
    return (
      <Lobby 
        roomId={roomId} 
        userName={userName} 
        onJoin={handleJoin} 
      />
    );
  }

  return (
    <RoomContent 
      roomId={roomId} 
      userName={userName} 
      deviceSettings={deviceSettings} 
    />
  );
}
