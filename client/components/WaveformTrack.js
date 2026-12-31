import React, { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { apiFetch } from '../utils/auth';

export default function WaveformTrack({ recording, colorClass, width, duration, isZooming }) {
  const containerRef = useRef(null);
  const wavesurferRef = useRef(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const ws = WaveSurfer.create({
      container: containerRef.current,
      waveColor: 'rgba(255, 255, 255, 0.5)',
      progressColor: 'rgba(255, 255, 255, 0.9)',
      cursorColor: 'transparent',
      height: 38,
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      normalize: true,
      interact: false, // Timeline handles interactions
      fillParent: true,
    });

    wavesurferRef.current = ws;

    ws.on('ready', () => {
      setIsLoaded(true);
    });

    ws.on('error', (err) => {
      console.error('WaveSurfer error:', err);
      setError('Could not load waveform');
    });

    let objectUrl = null;
    let cancelled = false;
    if (recording.chunks && recording.chunks.length > 0) {
      apiFetch(`/api/recordings/download/${recording.id}`)
        .then((res) => { if (!res.ok) throw new Error('download failed'); return res.blob(); })
        .then((blob) => {
          if (cancelled) return;
          objectUrl = URL.createObjectURL(blob);
          ws.load(objectUrl);
        })
        .catch(() => { if (!cancelled) setError('Could not load waveform'); });
    } else {
      setError('No audio data');
    }

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      ws.destroy();
    };
  }, [recording.id, colorClass]);

  // Adjust waveform when width/zoom changes
  useEffect(() => {
    if (wavesurferRef.current && isLoaded && !isZooming) {
      // Redraw to fit the new container width
      setTimeout(() => {
        if (wavesurferRef.current) {
          wavesurferRef.current.empty();
          wavesurferRef.current.drawBuffer();
        }
      }, 100);
    }
  }, [width, isZooming, isLoaded]);

  return (
    <div className={`relative w-full h-full ${colorClass} bg-opacity-80 rounded overflow-hidden`}>
      {/* WaveSurfer Container */}
      <div 
        ref={containerRef} 
        className="absolute inset-0 w-full h-full z-10 pointer-events-none opacity-80"
      />

      {/* Loading state */}
      {!isLoaded && !error && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none pl-[108px] pr-2">
          <div className="flex space-x-1">
            <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce"></div>
            <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
            <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="absolute inset-0 flex items-center justify-start z-20 pointer-events-none pl-[108px] pr-2">
          <span className="text-white/90 text-xs bg-black/50 rounded-full px-2.5 py-1 max-w-full truncate">{error}</span>
        </div>
      )}

      {/* Recording Info Overlay */}
      <div className="absolute inset-0 flex flex-col justify-start pt-2 px-2 pl-[108px] z-30 pointer-events-none drop-shadow-md">
        <div className="text-white text-[11px] leading-tight font-semibold truncate drop-shadow-md">
          {recording.userName}
        </div>
      </div>
    </div>
  );
}
