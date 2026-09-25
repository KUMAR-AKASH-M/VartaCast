"use client";

import { useState, useRef, useEffect } from 'react';

export default function RecordingPlayer({ 
  recordingId, 
  roomId, 
  fileName, 
  startTime = 0,
  isPlaying = false,
  onTimeUpdate = () => {}
}) {
  const videoRef = useRef(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    if (videoRef.current && !isNaN(startTime)) {
      try {
        videoRef.current.currentTime = Math.max(0, startTime);
      } catch (err) {
        console.error('Error setting video start time:', err);
      }
    }
  }, [startTime]);

  useEffect(() => {
    if (!videoRef.current) return;
    
    if (isPlaying) {
      videoRef.current.play().catch(err => {
        console.error('Failed to play video:', err);
        setError('Playback failed. Try again or check browser permissions.');
      });
    } else {
      videoRef.current.pause();
    }
  }, [isPlaying]);

  const handleLoadedMetadata = () => {
    setLoading(false);
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const handleError = () => {
    setLoading(false);
    setError('Failed to load video. The file may be missing or corrupted.');
  };

  return (
    <div className="video-player">
      {loading && (
        <div className="flex justify-center items-center h-32 bg-gray-100">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      )}
      
      {error && (
        <div className="flex justify-center items-center h-32 bg-gray-100 text-red-500 text-sm p-4">
          {error}
        </div>
      )}
      
      <video
        ref={videoRef}
        className={`w-full ${loading ? 'hidden' : 'block'}`}
        controls={!isPlaying}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onError={handleError}
      >
        <source 
          src={`http://localhost:5000/api/recordings/stream/${roomId}/${fileName}`} 
          type="video/webm" 
        />
        Your browser does not support video playback.
      </video>
    </div>
  );
}
