"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import { formatDuration } from '../utils/formatters';
import WaveformTrack from './WaveformTrack';

export default function TimelineEditor({ 
  recordings, 
  initialOffset = 0, 
  onOffsetChange,
  mutedTracks = new Set(),
  soloTrack = null,
  onToggleMute = () => {},
  onToggleSolo = () => {}
}) {
  const [timelineWidth, setTimelineWidth] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [timelineOffsets, setTimelineOffsets] = useState({});
  const [currentTimePosition, setCurrentTimePosition] = useState(0);
  const [selectedRecording, setSelectedRecording] = useState(null);
  const [zoom, setZoom] = useState(1);

  // Initialize timelineOffsets with 0 for all recordings
  useEffect(() => {
    const initialOffsets = {};
    recordings.forEach(recording => {
      initialOffsets[recording.id] = initialOffset || 0;
    });
    setTimelineOffsets(initialOffsets);
  }, [recordings, initialOffset]);

  const timelineRef = useRef(null);

  // Update timeline width when resized
  useEffect(() => {
    const updateWidth = () => {
      if (timelineRef.current) {
        setTimelineWidth(timelineRef.current.clientWidth);
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Find earliest start and latest end across all recordings
  const { earliestStart, latestEnd } = recordings.reduce((acc, recording) => {
    const startTime = new Date(recording.startedAt).getTime();
    const endTime = new Date(recording.finishedAt).getTime();

    if (!acc.earliestStart || startTime < acc.earliestStart) {
      acc.earliestStart = startTime;
    }
    
    if (!acc.latestEnd || endTime > acc.latestEnd) {
      acc.latestEnd = endTime;
    }
    
    return acc;
  }, { earliestStart: null, latestEnd: null });

  // Calculate total timeline duration including padding
  const totalDuration = latestEnd - earliestStart;
  const paddedDuration = totalDuration * 1.1; // Add 10% padding

  // Convert time to position on timeline
  const timeToPosition = useCallback((time) => {
    if (!earliestStart || !timelineWidth) return 0;
    const timePosition = ((time - earliestStart) / paddedDuration) * timelineWidth;
    return timePosition * zoom;
  }, [earliestStart, timelineWidth, paddedDuration, zoom]);

  // Convert position to time
  const positionToTime = useCallback((position) => {
    if (!earliestStart || !timelineWidth) return 0;
    const time = earliestStart + ((position / zoom) / timelineWidth) * paddedDuration;
    return time;
  }, [earliestStart, timelineWidth, paddedDuration, zoom]);

  // Handle recording drag start
  const handleDragStart = (e, recordingId) => {
    setIsDragging(true);
    setDragStartX(e.clientX);
    setSelectedRecording(recordingId);
  };

  // Handle recording drag
  const handleDrag = (e) => {
    if (!isDragging || !selectedRecording) return;
    
    const deltaX = e.clientX - dragStartX;
    setDragStartX(e.clientX);
    
    setTimelineOffsets(prev => {
      const newOffset = (prev[selectedRecording] || 0) + deltaX;
      
      // Notify parent of offset change
      if (onOffsetChange) {
        const timeOffset = (newOffset / timelineWidth) * paddedDuration;
        onOffsetChange(selectedRecording, timeOffset);
      }
      
      return {
        ...prev,
        [selectedRecording]: newOffset
      };
    });
  };

  // Handle recording drag end
  const handleDragEnd = () => {
    setIsDragging(false);
    setSelectedRecording(null);
  };

  // Format timestamp for display
  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  // Set up event listeners for dragging
  useEffect(() => {
    if (isDragging) {
      window.addEventListener('pointermove', handleDrag);
      window.addEventListener('pointerup', handleDragEnd);
    } else {
      window.removeEventListener('pointermove', handleDrag);
      window.removeEventListener('pointerup', handleDragEnd);
    }
    
    return () => {
      window.removeEventListener('pointermove', handleDrag);
      window.removeEventListener('pointerup', handleDragEnd);
    };
  }, [isDragging, handleDrag]);

  // Colors for recordings
  const colors = [
    'bg-[#C2361F]',
    'bg-[#554F45]',
    'bg-[#8F2A16]',
    'bg-[#7A7468]',
    'bg-[#D94126]',
    'bg-[#3A372F]',
    'bg-[#A82E1A]',
    'bg-[#A39C90]'
  ];

  return (
    <div className="timeline-editor bg-gray-900/60 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-4 sm:p-6">
      <div className="flex flex-wrap gap-3 justify-between mb-6 items-center">
        <h3 className="text-xl font-semibold text-white">Multi-track Editor</h3>
        
        <div className="flex items-center space-x-3 bg-gray-800/80 px-4 py-2 rounded-xl border border-white/10">
          <label htmlFor="timeline-zoom" className="text-sm font-medium text-gray-400">Zoom</label>
          <input
            type="range"
            min="0.5"
            max="3"
            step="0.1"
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            id="timeline-zoom" className="w-24 accent-[#D94126] min-h-[44px]"
          />
          <span className="text-xs font-mono text-gray-300 bg-gray-900 px-2 py-1 rounded">{zoom.toFixed(1)}x</span>
        </div>
      </div>

      <div className="timeline-container overflow-x-auto pb-4">
        {/* Time markers */}
        <div className="time-markers flex border-b border-white/10 pb-2 text-xs font-mono text-gray-400 relative h-6">
          <div className="absolute left-0">{formatTime(earliestStart)}</div>
          <div className="absolute right-0">{formatTime(latestEnd)}</div>
        </div>

        <div 
          ref={timelineRef} 
          className="timeline relative mt-6 border-b border-white/10"
          style={{ 
            height: `${recordings.length * 52}px`, 
            minHeight: '100px',
            cursor: isDragging ? 'grabbing' : 'default'
          }}
        >
          {/* Current time indicator */}
          {currentTimePosition > 0 && (
            <div 
              className="absolute top-0 bottom-0 w-px bg-red-500 z-20"
              style={{ left: `${timeToPosition(currentTimePosition)}px` }}
            />
          )}

          {/* Recordings */}
          {recordings.map((recording, index) => {
            const startTime = new Date(recording.startedAt).getTime();
            const endTime = new Date(recording.finishedAt).getTime();
            const duration = endTime - startTime;
            
            // Apply offset to the recording position
            const offset = timelineOffsets[recording.id] || 0;
            
            const leftPosition = timeToPosition(startTime) + offset;
            const width = timeToPosition(startTime + duration) - timeToPosition(startTime);
            
            const colorClass = colors[index % colors.length];
            const isMuted = soloTrack ? soloTrack !== recording.id : mutedTracks.has(recording.id);
            const isSoloed = soloTrack === recording.id;
            
            return (
              <div
                key={recording.id}
                className={`absolute h-12 recording-item touch-none flex items-center rounded cursor-grab overflow-hidden shadow-sm transition-opacity ${isMuted ? 'opacity-40' : 'opacity-100'}`}
                style={{
                  left: `${leftPosition}px`,
                  width: `${width}px`,
                  top: `${index * 52}px`
                }}
                onPointerDown={(e) => handleDragStart(e, recording.id)}
              >
                <WaveformTrack 
                  recording={recording} 
                  colorClass={colorClass} 
                  width={width} 
                  duration={duration} 
                  isZooming={false} 
                />

                {/* Track Controls */}
                <div 
                  className="absolute left-2 top-0 bottom-0 flex items-center space-x-1 z-40"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button 
                    onClick={() => onToggleMute(recording.id)}
                    aria-label={mutedTracks.has(recording.id) ? 'Unmute track' : 'Mute track'} aria-pressed={mutedTracks.has(recording.id)} className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB] ${mutedTracks.has(recording.id) ? 'bg-[#C2361F] text-white' : 'bg-gray-800/80 text-gray-300 hover:bg-gray-700'}`}
                    title="Mute Track"
                  >
                    M
                  </button>
                  <button 
                    onClick={() => onToggleSolo(recording.id)}
                    aria-label={isSoloed ? 'Unsolo track' : 'Solo track'} aria-pressed={isSoloed} className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB] ${isSoloed ? 'bg-[#F5F2EB] text-[#171614]' : 'bg-gray-800/80 text-gray-300 hover:bg-gray-700'}`}
                    title="Solo Track"
                  >
                    S
                  </button>
                </div>

                {/* Drag handle */}
                
              </div>
            );
          })}
        </div>
      </div>

      {/* Timeline details */}
      <div className="mt-6 text-sm text-gray-400 flex items-start space-x-2 bg-gray-800/50 p-4 rounded-xl border border-white/5">
        <svg className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p>Drag the waveform tracks left or right to synchronize them perfectly. The timeline automatically adjusts to the earliest and latest recordings in the room.</p>
      </div>
    </div>
  );
}
