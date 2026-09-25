import React, { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';

export default function WaveformTrack({ recording, colorClass, width, duration, isZooming }) {
  const containerRef = useRef(null);
  const wavesurferRef = useRef(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState(null);

  // Extract a suitable hex color from the tailwind colorClass
  const getHexColor = (cls) => {
    const colorMap = {
      'bg-blue-500': '#3b82f6',
      'bg-green-500': '#22c55e',
      'bg-purple-500': '#a855f7',
      'bg-yellow-500': '#eab308',
      'bg-pink-500': '#ec4899',
      'bg-indigo-500': '#6366f1',
      'bg-red-500': '#ef4444',
      'bg-teal-500': '#14b8a6',
    };
    return colorMap[cls] || '#6366f1';
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const waveColor = getHexColor(colorClass);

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

    // We fetch the merged downloaded file to generate the waveform
    // Using the download endpoint which serves the full webm video (containing audio)
    const url = `http://localhost:5000/api/recordings/download/${recording.id}`;
    
    // Check if the recording has any chunks before trying to load
    if (recording.chunks && recording.chunks.length > 0) {
      ws.load(url);
    } else {
      setError('No audio data');
    }

    return () => {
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
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <div className="flex space-x-1">
            <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce"></div>
            <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
            <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <span className="text-white/50 text-xs">{error}</span>
        </div>
      )}

      {/* Recording Info Overlay */}
      <div className="absolute inset-0 flex flex-col justify-start p-1 z-30 pointer-events-none drop-shadow-md">
        <div className="text-white text-xs font-semibold truncate drop-shadow-md">
          {recording.userName}
        </div>
      </div>
    </div>
  );
}
