"use client";

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { formatDuration, formatDate } from '../../utils/formatters';
import { apiFetch, getSessionUser } from '../../utils/auth';

// Recordings library (item 14). One flat list of every finished recording
// across all rooms, newest first — fetched from GET /api/recordings, which
// queries Recording directly. A recording stays listed after its room
// expires or is deleted, because the library never goes through the room.
// The old page was room-scoped (pick a room, then its recordings); the
// room filter below is only a filter, never a gate.
export default function RecordingsPage() {
  const [recordings, setRecordings] = useState([]);
  const [roomFilter, setRoomFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Delete a recording (Phase 3, delete recordings). Owner-only — the
  // server enforces it too (403 for anyone else); the button is simply
  // hidden from non-owners. Two-step confirm per row: this is permanent.
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  const deleteRecording = async (recordingId) => {
    setDeletingId(recordingId);
    setDeleteError(null);
    try {
      const response = await apiFetch(`/api/recordings/${recordingId}`, {
        method: 'DELETE'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || `Failed to delete: ${response.status}`);
      }
      setRecordings((prev) => prev.filter((recording) => recording.id !== recordingId));
      setDeleteTarget(null);
    } catch (err) {
      console.error('Error deleting recording:', err);
      setDeleteError(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const sessionUser = getSessionUser();

  useEffect(() => {
    const fetchRecordings = async () => {
      try {
        const response = await apiFetch('/api/recordings');

        if (!response.ok) {
          throw new Error(`Failed to fetch recordings: ${response.status}`);
        }

        const data = await response.json();
        setRecordings(data.recordings || []);
      } catch (err) {
        console.error('Error fetching recordings:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchRecordings();
  }, []);

  // Rooms present in the library, newest recording first, for the filter.
  const rooms = useMemo(() => {
    const seen = new Map();
    for (const recording of recordings) {
      if (!seen.has(recording.roomId)) {
        seen.set(recording.roomId, recording.startedAt);
      }
    }
    return [...seen.keys()];
  }, [recordings]);

  const visibleRecordings = roomFilter === 'all'
    ? recordings
    : recordings.filter((recording) => recording.roomId === roomFilter);

  // The timeline editor is per-room, so it only makes sense for a chosen
  // room with more than one recording to sync. It was the old page's
  // room-panel link; keep the entry point instead of orphaning the editor.
  const showTimelineEditor = roomFilter !== 'all'
    && visibleRecordings.length > 1;

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold text-white">
          Recordings
          {!loading && recordings.length > 0 && (
            <span className="ml-3 text-base font-medium text-gray-400">
              {recordings.length} episode{recordings.length !== 1 ? 's' : ''}
            </span>
          )}
        </h1>

        {rooms.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-gray-400">
            Room
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="bg-gray-800 border border-white/10 text-white text-sm rounded-lg px-3 py-2"
            >
              <option value="all">All rooms</option>
              {rooms.map((roomId) => (
                <option key={roomId} value={roomId}>{roomId}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      ) : error ? (
        <div className="bg-red-900/30 border border-red-500/50 text-red-400 p-4 rounded-xl">
          Error: {error}
        </div>
      ) : recordings.length === 0 ? (
        <div className="bg-gray-900/60 border border-white/10 shadow-xl rounded-2xl p-12 text-center">
          <h3 className="font-medium text-xl text-white mb-3">No Recording Sessions Found</h3>
          <p className="text-gray-400 mb-6">Create a room and start recording to see your media here.</p>
          <Link href="/" className="inline-block bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors">
            Go to Lobby
          </Link>
        </div>
      ) : (
        <div className="bg-gray-900/60 border border-white/10 shadow-xl rounded-2xl overflow-hidden">
          {showTimelineEditor && (
            <div className="p-6 border-b border-white/10 flex justify-between items-center bg-gray-800/50">
              <h2 className="text-xl font-semibold text-white">
                Recordings for Room: <span className="text-indigo-400">{roomFilter}</span>
              </h2>
              <Link
                href={`/recordings/sync/${roomFilter}`}
                className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-600/20 font-medium"
              >
                Timeline Editor
              </Link>
            </div>
          )}

          {visibleRecordings.length > 0 ? (
            <div className="divide-y divide-white/10">
              {visibleRecordings.map((recording) => (
                <div
                  key={recording.id}
                  className="block p-6 hover:bg-gray-800/80 transition-colors"
                >
                  <div className="flex justify-between items-center gap-4">
                    <Link
                      href={`/recordings/${recording.id}`}
                      className="min-w-0 flex-1"
                    >
                      <div className="font-medium text-white text-lg truncate">{recording.title}</div>
                      <div className="text-sm text-gray-400 mt-1">
                        {recording.userName} • {formatDate(recording.startedAt)}
                      </div>
                      <div className="mt-2">
                        <span className="text-xs bg-gray-800 px-3 py-1 rounded-full text-indigo-300">
                          Room: {recording.roomId}
                        </span>
                      </div>
                    </Link>
                    <div className="flex items-center gap-3 shrink-0">
                      {recording.isMerged && (
                        <span className="text-xs font-bold uppercase tracking-wider bg-green-500/20 text-green-400 px-3 py-1 rounded-full border border-green-500/30">
                          Merged
                        </span>
                      )}
                      <span className="text-sm font-medium bg-gray-800 text-gray-300 px-3 py-1 rounded-full">
                        {formatDuration(recording.duration)}
                      </span>
                      {sessionUser && recording.userId === sessionUser.id && (
                        <button
                          onClick={() => { setDeleteTarget(recording.id); setDeleteError(null); }}
                          className="text-sm text-red-400 hover:text-red-300 border border-red-500/50 rounded-lg px-3 py-1"
                          title="Delete recording"
                        >
                          Delete
                        </button>
                      )}
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                      </svg>
                    </div>
                  </div>
                  {deleteTarget === recording.id && (
                    <div className="mt-4 bg-red-900/20 border border-red-500/30 rounded-xl p-4">
                      <p className="text-sm text-red-400 font-medium mb-3">
                        Delete “{recording.title}” for good? Its video, audio MP3 and chunk files go too, and the share link stops working.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => deleteRecording(recording.id)}
                          disabled={deletingId === recording.id}
                          className="bg-red-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50"
                        >
                          {deletingId === recording.id ? 'Deleting…' : 'Yes, delete it'}
                        </button>
                        <button
                          onClick={() => { setDeleteTarget(null); setDeleteError(null); }}
                          className="text-gray-400 hover:text-white text-sm px-3 py-1.5"
                        >
                          Cancel
                        </button>
                      </div>
                      {deleteError && <p className="text-sm text-red-400 mt-3">{deleteError}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-12 text-center text-gray-400">
              <div className="text-xl font-medium text-white mb-2">No recordings found for this room.</div>
              <p>Pick another room, or clear the filter to see every episode.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
