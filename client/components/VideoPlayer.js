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
  fill = false,
  role = null,
  mirrored = false
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(stream);
  streamRef.current = stream;
  const [hasLiveVideo, setHasLiveVideo] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  // Live 5-bar meter from the tile's own audio track (no fake levels).
  useEffect(() => {
    if (!stream || isMicMuted || stream.getAudioTracks().length === 0) {
      setAudioLevel(0);
      return undefined;
    }
    let ctx = null;
    let raf = null;
    let last = 0;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = (t) => {
        raf = requestAnimationFrame(tick);
        if (t - last < 90) return;
        last = t;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        setAudioLevel(Math.min(1, (sum / data.length) / 90));
      };
      raf = requestAnimationFrame(tick);
    } catch (e) {
      setAudioLevel(0);
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [stream, isMicMuted]);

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
  const cleanTitle = (title || '?').replace(/^You \((.*)\)$/, '$1');
  const initialChar = cleanTitle.charAt(0).toUpperCase();
  const litBars = Math.round(audioLevel * 5);
  const speaking = litBars >= 2 && !isMicMuted;

  return (
    <div className={`booth-tile ${speaking ? 'speaking' : ''} ${fill ? '' : 'aspect-video'}`}>
      <video
        ref={attachStream}
        autoPlay
        playsInline
        muted={mutePlayback}
        className={`absolute inset-0 w-full h-full object-cover ${mirrored ? 'transform scale-x-[-1]' : ''} ${showFallback ? 'invisible' : ''}`}
      />

      {showFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#201E1B]">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center ${role === 'HOST' ? 'bg-[#2D2A26] text-[#F5F2EB]' : 'bg-[#4A3428] text-[#E8B48F]'}`}>
            <span className="text-2xl font-semibold">{initialChar}</span>
          </div>
          <span className="text-[#9E9990] text-xs mt-3">
            {isVideoOff ? 'Camera is off' : 'No camera feed'}
          </span>
        </div>
      )}

      {networkQuality === 'poor' && !showFallback && (
        <div className="absolute top-2 right-2 bg-[#171614]/90 border border-[#3E3A34] text-[#D99B26] booth-mono text-[10px] px-2 py-0.5 rounded-full">
          Low quality
        </div>
      )}

      {overlaySlot}

      <div className="booth-namepill">
        <span className="booth-meter" aria-hidden="true">
          {[5, 8, 11, 14, 11].map((h, i) => (
            <i key={i} style={{ height: h }} className={i < litBars ? (i >= 4 ? 'on3' : i >= 3 ? 'on2' : 'on1') : ''} />
          ))}
        </span>
        <span className="truncate">{title}</span>
        {role && <span className="booth-mono text-[9px] text-[#A6A096] shrink-0">{role}</span>}
        {isMicMuted && <span className="text-[#E0523B] text-[11px] font-semibold shrink-0">Muted</span>}
      </div>
      <span
        className="absolute bottom-4 right-3 w-1.5 h-1.5 rounded-full"
        style={{ background: networkQuality === 'poor' ? '#D99B26' : '#4FA86F' }}
        title={networkQuality === 'poor' ? 'Connection weak' : 'Connected'}
        role="img"
        aria-label={networkQuality === 'poor' ? 'Connection weak' : 'Connected'}
      />
    </div>
  );
}
