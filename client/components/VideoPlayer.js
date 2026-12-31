"use client";

import { useCallback, useEffect, useRef, useState } from 'react';

export default function VideoPlayer({
  title,
  stream,
  mutePlayback = false,
  isMicMuted = false,
  isVideoOff = false,
  networkQuality,
  overlaySlot = null,
  fill = false
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(stream);
  streamRef.current = stream;
  const [hasLiveVideo, setHasLiveVideo] = useState(false);

  // Attach as soon as the element exists. The <video> is always rendered
  // (fallback is an overlay), so srcObject can never be assigned to a
  // not-yet-mounted element — that was the black-preview bug.
  const attachStream = useCallback((el) => {
    videoRef.current = el;
    if (!el) return;
    // React's muted prop does not reliably set the property; set it directly
    // so autoplay is allowed for the local preview.
    el.muted = mutePlayback;
    el.playsInline = true;
    const current = streamRef.current;
    if (current && el.srcObject !== current) {
      el.srcObject = current;
    }
    if (current) {
      el.play().catch(() => {});
    }
  }, [mutePlayback]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.muted = mutePlayback;
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream;
      }
      if (!stream && el.srcObject) {
        el.srcObject = null;
      }
      if (stream && !isVideoOff) {
        el.play().catch(() => {});
      }
    }

    if (!stream) {
      setHasLiveVideo(false);
      return undefined;
    }

    const checkTracks = () => {
      const live = stream.getVideoTracks().some(
        (track) => track.enabled && !track.muted && track.readyState === 'live'
      );
      setHasLiveVideo(live);
      if (live && videoRef.current && !isVideoOff) {
        videoRef.current.play().catch(() => {});
      }
    };

    checkTracks();
    const tracks = stream.getTracks();
    tracks.forEach((track) => {
      track.addEventListener('mute', checkTracks);
      track.addEventListener('unmute', checkTracks);
      track.addEventListener('ended', checkTracks);
    });
    stream.addEventListener('addtrack', checkTracks);
    stream.addEventListener('removetrack', checkTracks);

    return () => {
      tracks.forEach((track) => {
        track.removeEventListener('mute', checkTracks);
        track.removeEventListener('unmute', checkTracks);
        track.removeEventListener('ended', checkTracks);
      });
      stream.removeEventListener('addtrack', checkTracks);
      stream.removeEventListener('removetrack', checkTracks);
    };
  }, [stream, isVideoOff, mutePlayback]);

  const showFallback = isVideoOff || !stream || !hasLiveVideo;
  const initialChar = (title || '?').replace(/^You \(/, '').charAt(0).toUpperCase();

  return (
    <div className={`relative w-full ${fill ? 'h-full' : ''}`}>
      <div className={`bg-gray-900 border border-white/10 rounded-2xl overflow-hidden relative shadow-lg ${fill ? 'h-full w-full' : 'aspect-video'}`}>
        <video
          ref={attachStream}
          autoPlay
          playsInline
          muted={mutePlayback}
          className={`absolute inset-0 w-full h-full object-cover ${showFallback ? 'invisible' : ''}`}
        />

        {showFallback && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(249,115,22,0.35)]">
              <span className="text-3xl font-bold text-white">{initialChar}</span>
            </div>
            <span className="text-white font-medium text-sm">{title}</span>
            <span className="text-gray-300 text-xs mt-1">
              {isVideoOff ? 'Camera is off' : 'No camera feed'}
            </span>
          </div>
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
        {isVideoOff && (
          <span className="text-red-300 font-semibold">(Camera off)</span>
        )}
      </div>
    </div>
  );
}
