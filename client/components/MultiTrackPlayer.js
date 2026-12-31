"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import TrackControl from './TrackControl';
import useAudioProcessor from '../hooks/useAudioProcessor';
import Waveform from './Waveform';
import { apiFetch, mintMediaToken, mediaUrl } from '../utils/auth';

export default function MultiTrackPlayer({ recordingId, roomId, syncedRecordings = [] }) {
  const [tracks, setTracks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Process audio with Web Audio API
  const {
    isPlaying,
    currentTime,
    duration,
    isLoading: isAudioLoading,
    play,
    pause,
    seekTo,
    setTrackVolume,
    setTrackMuted
  } = useAudioProcessor(tracks);
  
  // Format time display (MM:SS)
  const formatTime = useCallback((timeInSeconds) => {
    if (isNaN(timeInSeconds)) return '00:00';
    const minutes = Math.floor(timeInSeconds / 60);
    const seconds = Math.floor(timeInSeconds % 60);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }, []);
  
  // Load recording data
  useEffect(() => {
    if (!recordingId || !roomId) return;
    
    const fetchRecordings = async () => {
      setIsLoading(true);
      setError(null);
      
      try {
        // Fetch main recording details
        const response = await apiFetch(`/api/recordings/${roomId}/${recordingId}`);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch recording: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (!data.success || !data.recording) {
          throw new Error('Invalid recording data');
        }
        
        const recording = data.recording;
        
        // Prepare tracks array with main recording and synced recordings
        const tracksData = [];
        
        // Add main recording if it has chunks
        if (recording.chunks && recording.chunks.length > 0) {
          const mainRecId = recording.id || recordingId;
          const mainMediaToken = await mintMediaToken(mainRecId);
          if (mainMediaToken) {
            tracksData.push({
              id: recording.id,
              name: 'Main Recording',
              participantName: recording.userName || 'Anonymous',
              type: 'video',
              url: mediaUrl(`/api/recordings/stream/${recording.roomId}/${mainRecId}_merged.webm`, mainMediaToken),
              initialVolume: 1,
              isMain: true
            });
          }
        }
        
        // Add synced recordings
        if (syncedRecordings && syncedRecordings.length > 0) {
          for (const sync of syncedRecordings) {
            // Fetch details for each synced recording to get its chunks
            const syncResponse = await apiFetch(`/api/recordings/${roomId}/${sync.id}`);
            
            if (syncResponse.ok) {
              const syncData = await syncResponse.json();
              
              if (syncData.success && syncData.recording && 
                  syncData.recording.chunks && syncData.recording.chunks.length > 0) {
                const syncMediaToken = await mintMediaToken(sync.id);
                if (syncMediaToken) {
                  tracksData.push({
                    id: sync.id,
                    name: 'Synced Recording',
                    participantName: sync.userName || 'Anonymous',
                    type: 'video',
                    url: mediaUrl(`/api/recordings/stream/${roomId}/${sync.id}_merged.webm`, syncMediaToken),
                    initialVolume: 0.8, // Slightly lower volume for synced tracks
                    isMain: false
                  });
                }
              }
            }
          }
        }
        
        setTracks(tracksData);
      } catch (error) {
        console.error('Error fetching recordings for multi-track player:', error);
        setError(error.message);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchRecordings();
  }, [recordingId, roomId, syncedRecordings]);
  
  // Handle timeline scrubbing
  const handleTimelineClick = (e) => {
    if (duration <= 0) return;
    
    const timeline = e.currentTarget;
    const rect = timeline.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const percentage = offsetX / rect.width;
    const newTime = percentage * duration;
    
    seekTo(newTime);
  };
  
  // Compute playback progress percentage
  const progressPercentage = duration > 0 ? (currentTime / duration) * 100 : 0;
  
  if (isLoading || isAudioLoading) {
    return (
      <div className="bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl p-6 my-4 text-[#F5F2EB]">
        <h3 className="text-lg font-medium mb-4">Multi-track Player</h3>
        <div className="flex justify-center py-6">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl p-6 my-4 text-[#F5F2EB]">
        <h3 className="text-lg font-medium mb-4">Multi-track Player</h3>
        <div className="text-red-500">
          Error loading recordings: {error}
        </div>
      </div>
    );
  }
  
  if (tracks.length === 0) {
    return (
      <div className="bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl p-6 my-4 text-[#F5F2EB]">
        <h3 className="text-lg font-medium mb-4">Multi-track Player</h3>
        <div className="text-gray-400 text-center py-4">
          No recordings available for multi-track playback
        </div>
      </div>
    );
  }
  
  return (
    <div className="bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl p-6 my-4 text-[#F5F2EB]">
      <h3 className="text-lg font-medium mb-4">Multi-track Player</h3>
      
      {/* Timeline */}
      <div className="mb-4">
        <div 
          className="h-8 bg-[#201E1B] rounded-lg relative cursor-pointer"
          onClick={handleTimelineClick}
        >
          {/* Progress bar */}
          <div 
            className="absolute h-full bg-[rgba(217,65,38,.25)] rounded-lg"
            style={{ width: `${progressPercentage}%` }}
          />
          {/* Playhead */}
          <div 
            className="absolute h-full w-1 bg-[#F5F2EB]"
            style={{ left: `${progressPercentage}%`, transform: 'translateX(-50%)' }}
          />
          
          {/* Time markers */}
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xs font-medium">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
        </div>
      </div>
      
      {/* Playback controls */}
      <div className="flex justify-center mb-6">
        <button
          onClick={isPlaying ? pause : play}
          className="bg-indigo-600 text-white rounded-full w-12 h-12 flex items-center justify-center hover:bg-indigo-700"
        >
          {isPlaying ? (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )}
        </button>
      </div>
      
      {/* Track controls with waveforms */}
      <div className="space-y-4">
        <h4 className="font-medium text-sm text-gray-300 mb-2">Tracks</h4>
        {tracks.map(track => (
          <div key={track.id} className="space-y-1">
            <TrackControl
              track={track}
              onVolumeChange={setTrackVolume}
              onMuteToggle={setTrackMuted}
              isPlaying={isPlaying}
            />
            
            {/* Waveform visualization */}
            {track.url && (
              <div className="px-1">
                <Waveform 
                  audioUrl={track.url} 
                  height={40} 
                  color={track.isMain ? '#D94126' : '#A6A096'}
                  backgroundColor={track.isMain ? '#eef2ff' : '#f5f5f5'}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      
      {/* Help text */}
      <div className="mt-4 text-xs text-gray-400">
        <p>Adjust individual track volumes or mute specific participants. Play all tracks in perfect sync.</p>
      </div>
    </div>
  );
}
