"use client";

import { useEffect, useRef, useState } from 'react';

export default function VideoPlayer({
  title,
  stream,
  mutePlayback = false,
  isMicMuted = false,
  isVideoOff = false,
  networkQuality,
  overlaySlot = null
}) {
  const videoRef = useRef(null);
  const [hasVideoTracks, setHasVideoTracks] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!stream) {
      setHasVideoTracks(false);
      return;
    }

    const checkVideoTracks = () => {
      const videoTracks = stream.getVideoTracks();
      const hasEnabledTracks = videoTracks.some(track => track.enabled && track.readyState !== 'ended');
      setHasVideoTracks(hasEnabledTracks);
    };

    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      if (!isVideoOff) {
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.play().catch(err => console.log('Play error:', err));
          }
        }, 50);
      }
    }

    checkVideoTracks();

    const handleTrackEvent = () => checkVideoTracks();
    stream.addEventListener('addtrack', handleTrackEvent);
    stream.addEventListener('removetrack', handleTrackEvent);

    return () => {
      stream.removeEventListener('addtrack', handleTrackEvent);
      stream.removeEventListener('removetrack', handleTrackEvent);
    };
  }, [stream, isVideoOff, hasVideoTracks, isMounted]);

  useEffect(() => {
    if (networkQuality === 'poor' && videoRef.current) {
      videoRef.current.style.transform = 'scale(0.9)';
      videoRef.current.style.transformOrigin = 'center';
    } else if (videoRef.current) {
      videoRef.current.style.transform = '';
    }
  }, [networkQuality]);

  const showFallback = !isMounted || isVideoOff || !stream || !hasVideoTracks;
  const initialChar = (title || '?').replace(/^You \(/, '').charAt(0).toUpperCase();

  return (
    <div className="relative">
      <div className="bg-gray-900 border border-white/10 aspect-video rounded-2xl overflow-hidden relative shadow-lg">
        {showFallback ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(249,115,22,0.35)]">
              <span className="text-3xl font-bold text-white">{initialChar}</span>
            </div>
            <span className="text-white font-medium text-sm">{title}</span>
            <span className="text-gray-400 text-xs mt-1">
              {isVideoOff ? 'Camera is off' : 'No camera feed'}
            </span>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={mutePlayback}
            className={`w-full h-full object-cover ${networkQuality === 'poor' ? 'filter-less-sharp' : ''}`}
          />
        )}

        {networkQuality === 'poor' && !showFallback && (
          <div className="absolute top-2 right-2 bg-yellow-600/90 text-white text-xs px-2 py-0.5 rounded">
            Low quality
          </div>
        )}

        {overlaySlot}
      </div>

      <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-sm border border-white/10 px-2.5 py-1 rounded-lg text-white text-xs font-medium flex items-center gap-1.5">
        <span>{title}</span>
        {isMicMuted && (
          <span className="text-red-300 font-semibold">(Muted)</span>
        )}
      </div>
    </div>
  );
}
