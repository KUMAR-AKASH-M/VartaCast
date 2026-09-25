"use client";

import { useEffect, useRef, useState } from 'react';

export default function VideoPlayer({ 
  title, 
  stream, 
  muted = false, 
  isVideoOff = false,
  networkQuality
}) {
  const videoRef = useRef(null);
  const [hasVideoTracks, setHasVideoTracks] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  
  useEffect(() => {
    setIsMounted(true);
  }, []);
  
  // Effect for handling stream changes and track status
  useEffect(() => {
    if (!stream) return;
    
    // Function to check if stream has active video tracks
    const checkVideoTracks = () => {
      const videoTracks = stream.getVideoTracks();
      const hasEnabledTracks = videoTracks.some(track => track.enabled);
      setHasVideoTracks(hasEnabledTracks);
    };
    
    // Set stream as srcObject
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      
      // Force a reload of the video element when re-enabling
      if (!isVideoOff) {
        // Small timeout to ensure the track is fully enabled
        setTimeout(() => {
          if (videoRef.current) {
            const currentTime = videoRef.current.currentTime;
            videoRef.current.load();
            videoRef.current.play().catch(err => console.log('Play error:', err));
          }
        }, 50);
      }
    }
    
    // Check video tracks initially
    checkVideoTracks();
    
    // Listen for track events that might indicate video was turned on/off
    const handleTrackEvent = () => checkVideoTracks();
    
    stream.addEventListener('addtrack', handleTrackEvent);
    stream.addEventListener('removetrack', handleTrackEvent);
    
    // Clean up event listeners
    return () => {
      stream.removeEventListener('addtrack', handleTrackEvent);
      stream.removeEventListener('removetrack', handleTrackEvent);
    };
  }, [stream, isVideoOff]);
  
  // Apply network quality styling if needed
  useEffect(() => {
    if (networkQuality === 'poor' && videoRef.current) {
      videoRef.current.style.transform = 'scale(0.9)';
      videoRef.current.style.transformOrigin = 'center';
    } else if (videoRef.current) {
      videoRef.current.style.transform = '';
    }
  }, [networkQuality]);

  return (
    <div className="relative">
      <div className="bg-gray-900 aspect-video rounded-lg overflow-hidden relative">
        {(!isMounted || isVideoOff) ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-800">
            <div className="w-20 h-20 rounded-full bg-gray-700 flex items-center justify-center mb-2">
              <span className="text-2xl text-gray-400">{title?.[0] || '?'}</span>
            </div>
            <span className="text-white">{title} (Camera Off)</span>
          </div>
        ) : (
          <video 
            ref={videoRef} 
            autoPlay 
            playsInline 
            muted={muted}
            className={`w-full h-full object-cover ${networkQuality === 'poor' ? 'filter-less-sharp' : ''}`}
          />
        )}
        
        {/* Connection quality indicator */}
        {networkQuality === 'poor' && !isVideoOff && (
          <div className="absolute bottom-0 right-0 bg-yellow-600 text-white text-xs px-1.5 py-0.5 m-1 rounded opacity-80">
            Low quality
          </div>
        )}
      </div>
      
      <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 px-2 py-1 rounded text-white text-sm">
        {title} {muted ? "(Muted)" : ""}
      </div>
    </div>
  );
}
