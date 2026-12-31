"use client";

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import DownloadRecordings from '../../../components/DownloadRecordings';
import ShareRecording from '../../../components/ShareRecording';
import MultiTrackPlayer from '../../../components/MultiTrackPlayer';
import TranscriptTabs from '../../../components/TranscriptTabs';
import { formatDuration, formatDate } from '../../../utils/formatters';
import { apiFetch, mintMediaToken, mediaUrl, getSessionUser } from '../../../utils/auth';

// #6: detail/edit/sync are intentionally dark (Oxide Booth post-production),
// while library/shared/legal/404 are light (Oxide Desk). The split is a
// design decision, not an accident — AppHeader keys its pill off the route.
export default function RecordingDetailsPage({ params }) {
  const { recordingId } = params;
  const router = useRouter();
  const videoRef = useRef(null);
  const [recording, setRecording] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mediaToken, setMediaToken] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!recordingId || !recording) return;
    mintMediaToken(recordingId).then((token) => {
      if (!cancelled && token) setMediaToken(token);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [recordingId, recording?.id]);

  // Episode title editing (item 14)
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [renameError, setRenameError] = useState(null);
  const [renaming, setRenaming] = useState(false);

  // Delete this recording (Phase 3, delete recordings). Owner-only — the
  // server enforces it too (403 for anyone else); the button is simply
  // hidden from non-owners. Two-step confirm: this is permanent.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const deleteRecording = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await apiFetch(`/api/recordings/${recordingId}`, {
        method: 'DELETE'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || `Failed to delete: ${response.status}`);
      }
      router.push('/recordings');
    } catch (err) {
      console.error('Error deleting recording:', err);
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const isOwner = recording
    && getSessionUser()
    && recording.userId === getSessionUser().id;
  
  // Fetch recording details
  useEffect(() => {
    const fetchRecording = async () => {
      try {
        // First we need to get the roomId for this recording
        const infoResponse = await apiFetch(`/api/recordings/download-info/${recordingId}`);
        
        if (!infoResponse.ok) {
          throw new Error(`Failed to fetch recording info: ${infoResponse.status}`);
        }
        
        const infoData = await infoResponse.json();
        
        if (!infoData.success || !infoData.recording) {
          throw new Error('Recording not found');
        }
        
        const { roomId } = infoData.recording;
        
        // Now get the full recording details
        const response = await apiFetch(`/api/recordings/${roomId}/${recordingId}`);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch recording: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success && data.recording) {
          setRecording(data.recording);
        } else {
          throw new Error('Invalid recording data');
        }
      } catch (err) {
        console.error('Error fetching recording:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    
    if (recordingId) {
      fetchRecording();
    }
  }, [recordingId]);

  // Rename the episode (item 14). PATCH /api/recordings/:recordingId.
  const saveTitle = async () => {
    const nextTitle = titleDraft.trim();
    if (!nextTitle) {
      setRenameError('A title cannot be empty.');
      return;
    }
    if (nextTitle.length > 200) {
      setRenameError('Title must be 200 characters or fewer.');
      return;
    }
    setRenaming(true);
    setRenameError(null);
    try {
      const response = await apiFetch(`/api/recordings/${recordingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: nextTitle })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || `Failed to rename: ${response.status}`);
      }
      setRecording((prev) => (prev ? { ...prev, title: data.recording.title } : prev));
      setEditingTitle(false);
    } catch (err) {
      console.error('Error renaming recording:', err);
      setRenameError(err.message);
    } finally {
      setRenaming(false);
    }
  };
  

  
  if (loading) {
    return (
      <div className="container mx-auto p-4">
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="container mx-auto p-4">
        <div className="bg-red-900/30 border border-red-500/50 text-red-200 p-6 rounded-2xl shadow-xl max-w-lg mx-auto">
          <h3 className="font-bold mb-2">Error</h3>
          <p>{error}</p>
          <div className="mt-4">
            <button 
              onClick={() => router.push('/recordings')}
              className="text-gray-200 hover:text-white underline underline-offset-4 min-h-[44px] inline-flex items-center font-semibold"
            >
              &larr; Back to Recordings
            </button>
          </div>
        </div>
      </div>
    );
  }
  
  if (!recording) {
    return (
      <div className="container mx-auto p-8">
        <div className="bg-red-900/30 border border-red-500/50 text-red-400 p-6 rounded-2xl shadow-xl max-w-lg mx-auto text-center">
          <h3 className="font-bold text-xl text-white mb-2">Recording Not Found</h3>
          <p>The requested recording could not be found or has been deleted.</p>
          <div className="mt-6">
            <Link href="/recordings" className="bg-[#F5F2EB] text-[#171614] px-6 min-h-[44px] inline-flex items-center rounded-full font-semibold hover:bg-white transition-colors">
              Back to Recordings
            </Link>
          </div>
        </div>
      </div>
    );
  }
  
  const hasMultiTrack = Boolean(recording.syncedRecordings && recording.syncedRecordings.length > 0);
  const handleSeek = hasMultiTrack
    ? undefined
    : (startMs) => {
        if (videoRef.current && typeof startMs === 'number' && !Number.isNaN(startMs)) {
          videoRef.current.currentTime = Math.max(0, startMs / 1000);
        }
      };

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="mb-6">
        <Link href="/recordings" className="text-gray-400 hover:text-white transition-colors inline-flex items-center gap-2 min-h-[44px] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
          </svg>
          Back to Recordings
        </Link>
      </div>
      
      <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-4 sm:p-6 mb-8 flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-start">
        <div className="min-w-0 flex-1">
          {editingTitle ? (
            <div className="mb-2">
              <input
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') setEditingTitle(false); }}
                maxLength={200}
                autoFocus
                className="w-full bg-gray-800 border border-white/30 text-white text-xl sm:text-2xl font-bold rounded-xl px-3 py-2 mb-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]"
                aria-label="Episode title"
              />
              <div className="flex items-center gap-2">
                <button onClick={saveTitle} disabled={renaming} className="bg-[#F5F2EB] text-[#171614] px-4 min-h-[44px] rounded-full text-sm font-semibold hover:bg-white disabled:opacity-50">
                  {renaming ? 'Saving…' : 'Save'}
                </button>
                <button onClick={() => { setEditingTitle(false); setRenameError(null); }} className="text-gray-400 hover:text-white text-sm px-3 min-h-[44px] rounded-full">
                  Cancel
                </button>
                {renameError && <span className="text-sm text-red-400">{renameError}</span>}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2 mb-2">
              <h1 className="text-xl sm:text-3xl font-bold text-white break-words min-w-0 line-clamp-2">{recording.title || `${recording.userName}'s Recording`}</h1>
              <button
                onClick={() => { setTitleDraft(recording.title || `${recording.userName}'s Recording`); setRenameError(null); setEditingTitle(true); }}
                className="text-gray-400 hover:text-white underline underline-offset-4 text-sm shrink-0 min-h-[44px] px-2 -my-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB] rounded-full"
                title="Rename episode"
              >
                Rename
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-400">
            <span className="flex items-center gap-1">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" /></svg>
              {formatDate(recording.startedAt)}
            </span>
            <span className="flex items-center gap-1">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" /></svg>
              {formatDuration(recording.totalDuration)}
            </span>
            <span className="flex items-center gap-1 bg-gray-800 px-3 py-1 rounded-full text-gray-200 max-w-full break-all">
              Room: {recording.roomId}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {isOwner && recording.isMerged && (
            <Link
              href={`/recordings/${recordingId}/edit`}
              className="bg-[#F5F2EB] hover:bg-white text-[#171614] px-4 min-h-[44px] inline-flex items-center rounded-full text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Trim Episode
            </Link>
          )}
          {recording.isMerged && (
            <div className="bg-white/10 text-gray-200 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border border-white/15 whitespace-nowrap">
              Merged HD Video
            </div>
          )}
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column */}
        <div className="lg:col-span-2 min-w-0">
          {/* Single video preview replaced with multi-track player when synced recordings exist */}
          {recording.syncedRecordings && recording.syncedRecordings.length > 0 ? (
            <MultiTrackPlayer 
              recordingId={recordingId}
              roomId={recording.roomId}
              syncedRecordings={recording.syncedRecordings}
            />
          ) : (
            <div className="bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl p-4 sm:p-6 mb-6">
              <h2 className="text-lg font-bold text-white mb-4">Preview</h2>
              
              <div className="aspect-video bg-black rounded-lg overflow-hidden border border-white/10">
                <video 
                  ref={videoRef}
                  controls
                  className="w-full h-full"
                  src={mediaToken ? mediaUrl(`/api/recordings/stream/${recording.roomId}/${recordingId}_merged.webm`, mediaToken) : undefined}
                >
                  Your browser does not support the video tag.
                </video>
              </div>
            </div>
          )}

          <TranscriptTabs
            transcript={recording.transcript}
            showNotes={recording.showNotes}
            onSeek={handleSeek}
            className="mb-6"
          />
          
          {recording.syncedRecordings && recording.syncedRecordings.length > 0 && (
            <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 mb-6">
              <h2 className="text-xl font-bold text-white mb-4">Synchronized Recordings</h2>
              
              <div className="space-y-3">
                {recording.syncedRecordings.map(sync => (
                  <Link 
                    href={`/recordings/${sync.id}`}
                    key={sync.id}
                    className="block p-4 border border-white/5 rounded-xl hover:bg-gray-800 transition-colors"
                  >
                    <div className="font-medium text-white">{sync.title || `${sync.userName}'s Recording`}</div>
                    <div className="text-sm text-gray-400 mt-1">
                      {formatDuration(sync.totalDuration)} • {formatDate(sync.startedAt)}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
        
        {/* Right column */}
        <div>
          <DownloadRecordings 
            roomId={recording.roomId} 
            recordingId={recordingId} 
          />

          <div className="mt-6">
            <ShareRecording recordingId={recordingId} />
          </div>

          {isOwner && (
            <div className="mt-6 bg-gray-900/60 border border-red-500/30 rounded-2xl shadow-xl p-6">
              <h2 className="text-xl font-bold text-white mb-2">Delete Recording</h2>
              <p className="text-sm text-gray-400 mb-4">
                Permanently deletes this episode — its merged video, audio MP3
                and chunk files. The share link stops working. This cannot be
                undone.
              </p>
              {confirmingDelete ? (
                <div>
                  <p className="text-sm text-red-400 font-medium mb-3">Delete this recording for good?</p>
                  <div className="flex items-center gap-2">
                    <button onClick={deleteRecording} disabled={deleting} className="bg-red-600/20 text-[#F0B8AC] border border-red-500/50 px-4 min-h-[44px] rounded-full text-sm font-semibold hover:bg-red-600/30 disabled:opacity-50">
                      {deleting ? 'Deleting…' : 'Yes, delete it'}
                    </button>
                    <button onClick={() => { setConfirmingDelete(false); setDeleteError(null); }} className="text-gray-400 hover:text-white text-sm px-3 min-h-[44px] rounded-full">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirmingDelete(true)} className="bg-red-600/20 text-[#F0B8AC] border border-red-500/50 px-4 min-h-[44px] rounded-full text-sm font-semibold hover:bg-red-600/30">
                  Delete recording
                </button>
              )}
              {deleteError && <p className="text-sm text-red-400 mt-3">{deleteError}</p>}
            </div>
          )}
          
          <div className="mt-6 bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6">
            <h2 className="text-xl font-bold text-white mb-4">Recording Chunks</h2>
            
            {recording.chunks && recording.chunks.length > 0 ? (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                {recording.chunks.map((chunk, index) => (
                  <div key={index} className="p-4 bg-gray-800/80 rounded-xl border border-white/5 flex justify-between items-center text-sm">
                    <div className="font-medium text-white">Chunk {index + 1}</div>
                    <div className="text-gray-400 font-mono">
                      {formatDuration(chunk.endTime - chunk.startTime)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-gray-500 text-center py-4">No chunks available</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
