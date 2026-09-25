"use client";

import { useState, useEffect } from 'react';
import Lobby from '../../../components/Lobby';
import RoomContent from '../../../components/RoomContent';

export default function Room({ params }) {
  const { roomId } = params;
  
  const [userName, setUserName] = useState("Guest");
  const [hasJoined, setHasJoined] = useState(false);
  const [deviceSettings, setDeviceSettings] = useState(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedName = localStorage.getItem("userName");
      if (storedName) {
        setUserName(storedName);
      }
    }
  }, []);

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
