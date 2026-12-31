"use client";

// Post-production (sync/edit/detail) is intentionally dark Oxide Booth,
// unlike the light Oxide Desk library — recording work stays in the studio.

import { useState, useEffect } from 'react';
import Link from 'next/link';
import TimelineEditor from '../../../../components/TimelineEditor';
import TranscriptViewer from '../../../../components/TranscriptViewer';
import { formatDuration, formatDate } from '../../../../utils/formatters';
import { apiFetch, mintMediaToken, mediaUrl } from '../../../../utils/auth';

export default function SyncPage({ params }) {
  const { roomId } = params;
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timeOffsets, setTimeOffsets] = useState({});
  const [currentPlayback, setCurrentPlayback] = useState(null);
  
  // Track mute/solo state
  const [mutedTracks, setMutedTracks] = useState(new Set());
  const [soloTrack, setSoloTrack] = useState(null);
  const [mediaTokens, setMediaTokens] = useState({});

  useEffect(() => {
    let cancelled = false;
    if (recordings.length === 0) return;
    Promise.all(recordings.map(async (rec) => {
      const tok = await mintMediaToken(rec.id).catch(() => null);
      return [rec.id, tok];
    })).then((entries) => {
      if (cancelled) return;
      const next = {};
      for (const [id, tok] of entries) {
        if (tok) next[id] = tok;
      }
      setMediaTokens(next);
    });
    return () => { cancelled = true; };
  }, [recordings]);

  // Fetch recordings for this room
  useEffect(() => {
    const fetchRecordings = async () => {
      try {
        setLoading(true);
        
        const response = await apiFetch(`/api/recordings/${roomId}`);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch recordings: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success && Array.isArray(data.recordings)) {
          // We need detailed info for each recording including chunks
          const detailedRecordings = await Promise.all(
            data.recordings.map(async (rec) => {
              const detailResponse = await apiFetch(`/api/recordings/${roomId}/${rec.id}`);
              if (detailResponse.ok) {
                const detailData = await detailResponse.json();
                if (detailData.success) {
                  return detailData.recording;
                }
              }
              return rec; // Fallback to basic info if detailed fetch fails
            })
          );
          
          setRecordings(detailedRecordings);
        } else {
          throw new Error('Invalid response format');
        }
      } catch (err) {
        console.error('Error fetching recordings:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (roomId) {
      fetchRecordings();
    }
  }, [roomId]);

  // Handle timeline offset changes
  const handleTimeOffsetChange = (recordingId, offset) => {
    setTimeOffsets(prev => ({
      ...prev,
      [recordingId]: offset
    }));
  };

  const handleToggleMute = (recordingId) => {
    setMutedTracks(prev => {
      const next = new Set(prev);
      if (next.has(recordingId)) {
        next.delete(recordingId);
      } else {
        next.add(recordingId);
      }
      // Also apply to video elements immediately if playing
      applyAudioState(next, soloTrack);
      return next;
    });
  };

  const handleToggleSolo = (recordingId) => {
    setSoloTrack(prev => {
      const next = prev === recordingId ? null : recordingId;
      // Also apply to video elements immediately if playing
      applyAudioState(mutedTracks, next);
      return next;
    });
  };

  const applyAudioState = (mutedState, soloState) => {
    const videoElements = document.querySelectorAll('.recording-player video');
    videoElements.forEach(video => {
      const recId = video.dataset.recordingId;
      if (!recId) return;
      
      let shouldMute = false;
      if (soloState) {
        // If there's a solo track, mute everything else
        shouldMute = recId !== soloState;
      } else {
        // Otherwise use the muted state
        shouldMute = mutedState.has(recId);
      }
      
      video.muted = shouldMute;
    });
  };

  // Start synchronized playback
  const startSyncedPlayback = () => {
    // Find all video elements
    const videoElements = document.querySelectorAll('.recording-player video');
    if (videoElements.length === 0) return;
    
    // Get current time
    const now = Date.now();
    setCurrentPlayback(now);
    
    // Start playback on all videos with their respective offsets
    videoElements.forEach(video => {
      const recordingId = video.dataset.recordingId;
      if (!recordingId) return;
      
      const offset = timeOffsets[recordingId] || 0;
      video.currentTime = Math.max(0, (-offset) / 1000); // Convert ms to seconds
      
      video.play().catch(err => {
        console.error('Error playing video:', err);
      });
    });
    
    // Apply initial mute/solo state
    applyAudioState(mutedTracks, soloTrack);
  };

  // Stop synchronized playback
  const stopSyncedPlayback = () => {
    const videoElements = document.querySelectorAll('.recording-player video');
    videoElements.forEach(video => video.pause());
    setCurrentPlayback(null);
  };

  if (loading) {
    return (
      <div className="container mx-auto p-4">
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#F5F2EB]"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-4">
        <div className="bg-[#3A1D18] border border-[#E0523B]/50 text-[#F0B8AC] p-4 rounded-lg">
          <h3 className="font-bold mb-2">Error</h3>
          <p>{error}</p>
          <div className="mt-4">
            <Link href="/recordings" className="text-[#F5F2EB] underline underline-offset-2 hover:text-white">
              &larr; Back to Recordings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (recordings.length === 0) {
    return (
      <div className="container mx-auto p-4 flex items-center justify-center min-h-[50vh]">
        <div className="bg-[#201E1B] border border-[#2D2A26] text-[#F5F2EB] p-6 rounded-2xl max-w-md text-center">
          <div className="w-16 h-16 bg-[#171614] border border-[#2D2A26] rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-[#D99B26]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 className="text-xl font-bold mb-2">No Recordings Found</h3>
          <p className="text-[#9E9990] mb-6">There are no recordings available for this room yet.</p>
          <Link href="/recordings" className="bg-gray-800 hover:bg-gray-700 text-white px-6 py-2 rounded-lg transition-colors border border-white/10 shadow-lg">
            &larr; Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 max-w-7xl">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <Link href="/recordings" className="text-[#9E9990] hover:text-white transition-colors flex items-center text-sm font-medium mb-3">
            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Dashboard
          </Link>
          <h1 className="text-3xl font-bold text-white tracking-tight">Studio Editor</h1>
          <p className="text-[#9E9990] font-mono text-sm mt-1">
            Room: {roomId} <span className="text-[#9E9990] mx-2">•</span> <span className="text-gray-300">{recordings.length} track{recordings.length !== 1 ? 's' : ''}</span>
          </p>
        </div>
      </div>
      
      {/* Timeline Editor */}
      <TimelineEditor 
        recordings={recordings}
        onOffsetChange={handleTimeOffsetChange}
        mutedTracks={mutedTracks}
        soloTrack={soloTrack}
        onToggleMute={handleToggleMute}
        onToggleSolo={handleToggleSolo}
      />
      
      {/* Playback Controls */}
      <div className="bg-gray-900/60 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-6 mt-8">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-white">Synchronized Preview</h3>

          
          <div className="flex space-x-3">
            {!currentPlayback ? (
              <button 
                onClick={startSyncedPlayback}
                className="bg-[#F5F2EB] text-[#171614] px-6 min-h-[44px] rounded-full hover:bg-white font-semibold transition-all flex items-center"
              >
                <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                </svg>
                Play Sync
              </button>
            ) : (
              <button 
                onClick={stopSyncedPlayback}
                className="bg-gray-800 border border-white/20 text-white px-6 py-2 rounded-lg hover:bg-gray-700 font-medium shadow-lg transition-all flex items-center"
              >
                <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 7a1 1 0 00-1 1v4a1 1 0 001 1h4a1 1 0 001-1V8a1 1 0 00-1-1H8z" clipRule="evenodd" />
                </svg>
                Stop
              </button>
            )}
          </div>
        </div>
        
        {/* Video Players */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {recordings.map(recording => {
            // Only render if recording has chunks
            if (!recording.chunks || recording.chunks.length === 0) {
              return null;
            }
            
            return (
              <div 
                key={recording.id} 
                className="recording-player bg-gray-800/80 border border-white/10 rounded-xl overflow-hidden shadow-xl"
              >
                <div className="p-3 border-b border-white/10 bg-gray-900/50 flex justify-between items-center">
                  <div>
                    <div className="font-semibold text-white">{recording.userName}</div>
                    <div className="text-xs text-[#9E9990]">{formatDate(recording.startedAt)}</div>
                  </div>
                  <div className="text-xs bg-[#201E1B] text-[#F5F2EB] border border-[#3E3A34] px-2 py-1 rounded-full font-mono">
                    {formatDuration(recording.totalDuration)}
                  </div>
                </div>
                
                <video 
                  data-recording-id={recording.id}
                  className="w-full aspect-video object-cover bg-black"
                  controls={!currentPlayback}
                  src={mediaTokens[recording.id] ? mediaUrl(`/api/recordings/stream/${recording.roomId}/${recording.id}_merged.webm`, mediaTokens[recording.id]) : undefined}
                />
                
                {timeOffsets[recording.id] !== undefined && (
                  <div className="p-2 text-xs text-[#9E9990] bg-gray-900/50 border-t border-white/5 flex justify-between">
                    <span>Sync Offset</span>
                    <span className="font-mono text-gray-300">{(timeOffsets[recording.id] / 1000).toFixed(2)}s</span>
                  </div>
                )}
                
                <div className="p-2 flex justify-between bg-gray-900/80 border-t border-white/5">
                  <a 
                    href={mediaTokens[recording.id] ? mediaUrl(`/api/recordings/download/${recording.id}`, mediaTokens[recording.id]) : '#'}
                    className="text-xs text-[#F5F2EB] hover:text-white underline-offset-2 hover:underline flex items-center transition-colors"
                  >
                    <svg className="w-3.5 h-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Video (.webm)
                  </a>
                  <a 
                    href={mediaTokens[recording.id] ? mediaUrl(`/api/recordings/download-audio/${recording.id}`, mediaTokens[recording.id]) : '#'}
                    className="text-xs text-[#F5F2EB] hover:text-white underline-offset-2 hover:underline flex items-center transition-colors"
                  >
                    <svg className="w-3.5 h-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                    </svg>
                    Audio (.mp3)
                  </a>
                </div>
                
                <TranscriptViewer recordingId={recording.id} />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
