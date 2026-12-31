"use client";

import { useState } from 'react';

export default function TrackControl({ 
  track,
  onVolumeChange,
  onMuteToggle,
  isPlaying
}) {
  const [volume, setVolume] = useState(track.initialVolume || 1);
  const [isMuted, setIsMuted] = useState(false);

  // Handle volume slider change
  const handleVolumeChange = (e) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    onVolumeChange(track.id, newVolume);
  };

  // Handle mute button click
  const handleMuteToggle = () => {
    const newMutedState = !isMuted;
    setIsMuted(newMutedState);
    onMuteToggle(track.id, newMutedState);
  };

  return (
    <div className="flex items-center p-3 bg-[#201E1B] rounded-xl border border-white/10 mb-2 text-[#F5F2EB]">
      <div className="flex-shrink-0 w-10 h-10 bg-[rgba(217,65,38,.18)] rounded-full flex items-center justify-center mr-3">
        {track.type === 'video' ? (
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-[#F0B8AC]" viewBox="0 0 20 20" fill="currentColor">
            <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
            <path d="M14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-[#F0B8AC]" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" clipRule="evenodd" />
            <path d="M14.707 12.707a1 1 0 001.414-1.414l-1.414-1.414a1 1 0 00-1.414 1.414l1.414 1.414zm-2.828-2.828a1 1 0 001.414-1.414L11.88 7.05a1 1 0 00-1.414 1.414l1.414 1.414z" />
          </svg>
        )}
      </div>
      
      <div className="flex-grow">
        <div className="font-medium text-white">{track.name}</div>
        <div className="text-xs text-gray-400">{track.participantName}</div>
      </div>
      
      <div className="flex items-center space-x-3">
        {/* Volume slider */}
        <div className="w-24 hidden sm:block">
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={handleVolumeChange}
            className="w-full"
            disabled={isMuted}
          />
        </div>
        
        {/* Mute button */}
        <button
          onClick={handleMuteToggle}
          className="p-1 rounded-full hover:bg-gray-100"
          title={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" clipRule="evenodd" />
              <path d="M12.293 7.293a1 1 0 011.414 0L15 8.586l1.293-1.293a1 1 0 111.414 1.414L16.414 10l1.293 1.293a1 1 0 01-1.414 1.414L15 11.414l-1.293 1.293a1 1 0 01-1.414-1.414L13.586 10l-1.293-1.293a1 1 0 010-1.414z" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-700" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z" clipRule="evenodd" />
              <path d="M14.707 12.707a1 1 0 001.414-1.414l-1.414-1.414a1 1 0 00-1.414 1.414l1.414 1.414zm-2.828-2.828a1 1 0 001.414-1.414L11.88 7.05a1 1 0 00-1.414 1.414l1.414 1.414z" />
            </svg>
          )}
        </button>
        
        {/* Activity indicator */}
        <div className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-[#4FA86F]' : 'bg-gray-300'}`}></div>
      </div>
    </div>
  );
}
