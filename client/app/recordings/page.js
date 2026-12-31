"use client";

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { formatDuration, formatDate, formatShortDate } from '../../utils/formatters';
import { apiFetch, getSessionUser } from '../../utils/auth';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const ROOM_TITLES_KEY = 'vartacast_room_titles';
const PROCESSING_TIMEOUT_MS = 5 * 60 * 1000;

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatClockTime(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function RecordingsPage() {
  const [recordings, setRecordings] = useState([]);
  const [roomFilter, setRoomFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sessionUser, setSessionUser] = useState(null);
  const [localRoomTitles, setLocalRoomTitles] = useState({});

  // Per-row action state (Download / Share / Delete)
  const [downloadingId, setDownloadingId] = useState(null);
  const [sharingId, setSharingId] = useState(null);
  const [sharedCopiedId, setSharedCopiedId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [retryingId, setRetryingId] = useState(null);

  useEffect(() => {
    const syncUser = () => setSessionUser(getSessionUser());
    syncUser();
    window.addEventListener('vartacast-session-changed', syncUser);

    try {
      const raw = localStorage.getItem(ROOM_TITLES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setLocalRoomTitles(parsed);
      }
    } catch (e) { /* ignore malformed storage */ }

    return () => window.removeEventListener('vartacast-session-changed', syncUser);
  }, []);

  const fetchRecordings = useCallback(async () => {
    setLoading(true);
    setError(null);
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
  }, []);

  useEffect(() => { fetchRecordings(); }, [fetchRecordings]);

  const getFriendlyRoomName = (recording) => {
    if (recording.roomTitle && recording.roomTitle.trim()) return recording.roomTitle.trim();
    if (localRoomTitles[recording.roomId]) return localRoomTitles[recording.roomId];
    return null;
  };

  // Unique rooms in library (preserving friendly title if known)
  const roomOptions = useMemo(() => {
    const seen = new Map();
    for (const recording of recordings) {
      if (!seen.has(recording.roomId)) {
        const friendly = getFriendlyRoomName(recording);
        seen.set(recording.roomId, {
          roomId: recording.roomId,
          label: friendly || recording.roomId,
          hasTitle: Boolean(friendly)
        });
      }
    }
    return [...seen.values()];
  }, [recordings, localRoomTitles]);

  const visibleRecordings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = recordings.filter((recording) => {
      if (roomFilter !== 'all' && recording.roomId !== roomFilter) {
        return false;
      }
      if (query) {
        const friendlyRoom = getFriendlyRoomName(recording) || '';
        const matchesTitle = (recording.title || '').toLowerCase().includes(query);
        const matchesUser = (recording.userName || '').toLowerCase().includes(query);
        const matchesRoom = friendlyRoom.toLowerCase().includes(query) || recording.roomId.toLowerCase().includes(query);
        return matchesTitle || matchesUser || matchesRoom;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const ta = new Date(a.startedAt || 0).getTime();
      const tb = new Date(b.startedAt || 0).getTime();
      return sortOrder === 'oldest' ? ta - tb : tb - ta;
    });
  }, [recordings, roomFilter, searchQuery, sortOrder, localRoomTitles]);

  const libraryStats = useMemo(() => {
    const totalDuration = recordings.reduce((acc, r) => acc + (r.duration || 0), 0);
    const readyCount = recordings.filter((r) => r.isMerged).length;
    return {
      count: recordings.length,
      totalDuration,
      readyCount
    };
  }, [recordings]);

  // Compute chronological Take N and speaker count per studio so back-to-back
  // takes with identical default titles remain immediately scannable.
  const takeMetaById = useMemo(() => {
    const byRoom = new Map();
    for (const r of recordings) {
      if (!byRoom.has(r.roomId)) byRoom.set(r.roomId, []);
      byRoom.get(r.roomId).push(r);
    }
    const meta = new Map();
    for (const [, list] of byRoom.entries()) {
      const chronological = [...list].sort(
        (a, b) => new Date(a.startedAt || 0).getTime() - new Date(b.startedAt || 0).getTime()
      );
      const speakers = new Set(chronological.map((r) => r.userId || r.userName).filter(Boolean));
      chronological.forEach((r, idx) => {
        meta.set(r.id, {
          takeNumber: idx + 1,
          totalTakes: chronological.length,
          speakerCount: Math.max(1, speakers.size)
        });
      });
    }
    return meta;
  }, [recordings]);

  const handleDownload = async (recording) => {
    setDownloadingId(recording.id);
    setActionError(null);
    try {
      const response = await apiFetch(`/api/recordings/download/${recording.id}`);
      if (!response.ok) {
        throw new Error(`Download failed (${response.status})`);
      }
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `${(recording.title || recording.id).replace(/[^a-zA-Z0-9_-]+/g, '_')}.webm`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+)"/);
        if (match && match[1]) filename = match[1];
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error('Error downloading episode:', err);
      setActionError(err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleShare = async (recording) => {
    setSharingId(recording.id);
    setActionError(null);
    try {
      const response = await apiFetch(`/api/recordings/${recording.id}/share`, {
        method: 'POST'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.shareToken) {
        throw new Error(data.message || `Could not create share link (${response.status})`);
      }
      const shareUrl = `${window.location.origin}/shared/${data.shareToken}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
      } catch (e) {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setSharedCopiedId(recording.id);
      setTimeout(() => {
        setSharedCopiedId((prev) => (prev === recording.id ? null : prev));
      }, 2500);
    } catch (err) {
      console.error('Error sharing episode:', err);
      setActionError(err.message);
    } finally {
      setSharingId(null);
    }
  };

  const handleRetryMerge = async (recording) => {
    setRetryingId(recording.id);
    setActionError(null);
    try {
      const response = await apiFetch(`/api/recordings/${recording.id}/retry-merge`, {
        method: 'POST'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || `Could not retry merge (${response.status})`);
      }
      setRecordings((prev) => prev.map((r) => (
        r.id === recording.id
          ? { ...r, mergeStatus: 'pending', mergeError: null }
          : r
      )));
    } catch (err) {
      console.error('Error retrying merge:', err);
      setActionError(err.message);
    } finally {
      setRetryingId(null);
    }
  };

  useEffect(() => {
    const hasPending = recordings.some((r) => {
      if (r.isMerged || r.mergeStatus === 'failed') return false;
      const started = new Date(r.finishedAt || r.startedAt || 0).getTime();
      return started > 0 && (Date.now() - started) < PROCESSING_TIMEOUT_MS;
    });
    if (!hasPending) return undefined;

    const timer = setInterval(async () => {
      try {
        const response = await apiFetch('/api/recordings');
        if (!response.ok) return;
        const data = await response.json();
        setRecordings(data.recordings || []);
      } catch (e) { /* retry next tick */ }
    }, 5000);
    return () => clearInterval(timer);
  }, [recordings]);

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

  const showTimelineEditor = roomFilter !== 'all' && visibleRecordings.length > 1;
  const hasActiveFilter = roomFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="vc-light max-w-5xl w-full mx-auto flex-1 flex flex-col py-8 px-4">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Recordings Library</h1>
          <p className="text-sm text-gray-400 mt-1">
            All completed studio episodes stay here even after the live room closes.
          </p>
        </div>

        <Button asChild variant="primary" className="bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] border-[#171614] shadow-none">
          <Link href="/">+ Create room</Link>
        </Button>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      ) : error ? (
        <div role="alert" className="bg-red-900/30 border border-red-500/50 text-red-300 p-5 rounded-2xl">
          <p className="font-semibold text-base">Couldn&rsquo;t load your recordings</p>
          <p className="text-sm mt-1">Check your connection and try again.</p>
          <p className="text-xs mt-2 opacity-75">{error}</p>
          <Button type="button" onClick={fetchRecordings} className="mt-4 bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] border-[#171614] shadow-none">
            Try again
          </Button>
        </div>
      ) : recordings.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8">
          <div className="max-w-lg w-full bg-gray-900/70 border border-white/10 shadow-xl rounded-2xl p-10 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#EFECE4] border border-black/10 flex items-center justify-center mx-auto mb-5 text-[#171614]">
              <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <h2 className="font-bold text-2xl text-white mb-2">No Episodes Recorded Yet</h2>
            <p className="text-gray-400 text-sm mb-6 leading-relaxed">
              Create a studio session, invite your guests, and record isolated 1080p local tracks. Completed recordings appear here automatically.
            </p>
            <Button asChild variant="primary" size="lg" className="bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] border-[#171614] shadow-none">
              <Link href="/">Create room</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col">
          {/* Library Summary Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <div className="bg-gray-900/70 border border-white/10 rounded-2xl p-4">
              <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Episodes</p>
              <p className="text-2xl font-bold text-white mt-1">{libraryStats.count}</p>
            </div>
            <div className="bg-gray-900/70 border border-white/10 rounded-2xl p-4">
              <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Total Duration</p>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">{formatDuration(libraryStats.totalDuration)}</p>
            </div>
            <div className="bg-gray-900/70 border border-white/10 rounded-2xl p-4">
              <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Ready to Play</p>
              <p className="text-2xl font-bold text-[#2F5D3D] mt-1">{libraryStats.readyCount}</p>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="bg-gray-900/70 border border-white/10 rounded-2xl p-4 mb-5 flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="flex-1 relative">
              <label htmlFor="library-search" className="sr-only">Search episodes by title</label>
              <svg className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                id="library-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search episodes by title..."
                className="w-full bg-gray-800 border border-white/15 text-white text-base sm:text-sm rounded-xl pl-10 min-h-[44px] pr-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#171614] placeholder-gray-400"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full md:w-auto">
              {roomOptions.length > 0 && (
                <label className="flex flex-col items-stretch gap-1.5 w-full sm:w-auto sm:flex-row sm:items-center sm:gap-2 text-xs font-medium text-gray-300">
                  <span>Studio</span>
                  <select
                    aria-label="Filter by studio"
                    value={roomFilter}
                    onChange={(e) => setRoomFilter(e.target.value)}
                    className="w-full sm:w-auto bg-gray-800 border border-white/15 text-white text-base sm:text-sm rounded-xl px-3 py-2.5 min-h-[44px] max-w-full min-w-0 focus:outline-none focus:ring-2 focus:ring-[#171614]"
                  >
                    <option value="all">All studios</option>
                    {roomOptions.map((room) => (
                      <option key={room.roomId} value={room.roomId}>
                        {room.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex flex-col items-stretch gap-1.5 w-full sm:w-auto sm:flex-row sm:items-center sm:gap-2 text-xs font-medium text-gray-300">
                <span>Sort</span>
                <select
                  aria-label="Sort episodes"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full sm:w-auto bg-gray-800 border border-white/15 text-white text-base sm:text-sm rounded-xl px-3 py-2.5 min-h-[44px] max-w-full min-w-0 focus:outline-none focus:ring-2 focus:ring-[#171614]"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>
            </div>
          </div>

          {actionError && (
            <div className="mb-4 p-3 bg-red-900/30 border border-red-500/40 text-red-200 text-sm rounded-xl">
              {actionError}
            </div>
          )}

          {showTimelineEditor && (
            <div className="mb-4 p-4 rounded-2xl border border-black/10 bg-[#EFECE4] flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Multi-Track Studio Selected</h2>
                <p className="text-xs text-gray-300">Open the timeline editor to sync and inspect tracks from this studio together.</p>
              </div>
              <Button asChild size="sm" className="bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] border-[#171614] shadow-none">
                <Link href={`/recordings/sync/${roomFilter}`}>
                  Open Timeline Editor
                </Link>
              </Button>
            </div>
          )}

          {visibleRecordings.length > 0 ? (
            <div className="space-y-3">
              {visibleRecordings.map((recording) => {
                const friendlyRoom = getFriendlyRoomName(recording);
                const isOwner = Boolean(sessionUser && recording.userId === sessionUser.id);
                const refTime = new Date(recording.finishedAt || recording.startedAt || 0).getTime();
                const isTimedOut = !recording.isMerged && refTime > 0 && (Date.now() - refTime) > PROCESSING_TIMEOUT_MS;
                const isFailed = !recording.isMerged && (recording.mergeStatus === 'failed' || Boolean(recording.mergeError) || isTimedOut);
                const statusLabel = recording.isMerged ? 'Ready to play' : (isFailed ? 'Failed' : 'Processing');
                const statusVariant = recording.isMerged ? 'success' : (isFailed ? 'destructive' : 'warning');
                const failureReason = recording.mergeError || (isTimedOut ? 'Processing timed out. Retry merge to rebuild this episode.' : null);
                const takeMeta = takeMetaById.get(recording.id);
                const startedClock = formatClockTime(recording.startedAt);
                const sizeLabel = formatBytes(recording.size);

                return (
                  <div
                    key={recording.id}
                    className="bg-gray-900/70 border border-white/10 hover:border-white/20 rounded-2xl p-5 transition-colors shadow-lg"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        {/* Episode Thumbnail Badge */}
                        <Link
                          href={`/recordings/${recording.id}`}
                          aria-label={`Open ${recording.title}`}
                          className="w-20 h-14 rounded-xl bg-[#EFECE4] border border-black/10 flex flex-col items-center justify-center shrink-0 hover:border-black/30 transition-colors"
                        >
                          <svg className="w-5 h-5 text-[#171614]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span className="text-[11px] font-semibold text-[#5F5A52] mt-0.5 tabular-nums">
                            {formatDuration(recording.duration)}
                          </span>
                        </Link>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Link
                              href={`/recordings/${recording.id}`}
                              className="font-semibold text-white text-lg hover:text-[#B3341E] transition-colors truncate flex-1 min-w-0"
                            >
                              {recording.title}
                            </Link>
                            <Badge variant={statusVariant} className="shrink-0 whitespace-nowrap">
                              {statusLabel}
                            </Badge>
                          </div>

                          <div
                            className="text-sm text-gray-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"
                            title={formatDate(recording.startedAt)}
                          >
                            {takeMeta && (
                              <>
                                <span className="font-medium text-[#5F5A52] tabular-nums">
                                  Take {takeMeta.takeNumber}
                                </span>
                                <span className="text-gray-600">·</span>
                              </>
                            )}
                            <span>{recording.userName}</span>
                            <span className="text-gray-600">·</span>
                            <span>
                              {formatShortDate(recording.startedAt)}
                              {startedClock ? ` ${startedClock}` : ''}
                            </span>
                            <span className="text-gray-600">·</span>
                            <span className="tabular-nums">{formatDuration(recording.duration)}</span>
                          </div>

                          <div className="text-xs text-gray-400 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            {friendlyRoom ? (
                              <span>Studio: <span className="text-gray-300">{friendlyRoom}</span></span>
                            ) : (
                              <span>Studio ID: <code className="text-gray-300">{recording.roomId}</code></span>
                            )}
                            {takeMeta && (
                              <>
                                <span className="text-gray-600">·</span>
                                <span>{takeMeta.speakerCount} speaker{takeMeta.speakerCount === 1 ? '' : 's'}</span>
                              </>
                            )}
                            <span className="text-gray-600">·</span>
                            <span>WebM track</span>
                            {sizeLabel && (
                              <>
                                <span className="text-gray-600">·</span>
                                <span>{sizeLabel}</span>
                              </>
                            )}
                          </div>
                          {isFailed && failureReason && (
                            <p className="text-xs text-red-300 mt-1.5">{failureReason}</p>
                          )}
                        </div>
                      </div>

                      {/* Explicit Episode Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {recording.isMerged ? (
                          <Button asChild size="sm" className="font-semibold bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] border-[#171614] shadow-none">
                            <Link href={`/recordings/${recording.id}`}>Play</Link>
                          </Button>
                        ) : (
                          <Button type="button" size="sm" disabled title="Available once rendering finishes" className="font-semibold bg-[#171614] text-[#F5F2EB] border-[#171614] shadow-none">
                            Play
                          </Button>
                        )}

                        {isOwner && isFailed && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleRetryMerge(recording)}
                            disabled={retryingId === recording.id}
                            className="text-[#7A5510] border-[rgba(122,85,16,.4)] hover:text-[#7A5510]"
                          >
                            {retryingId === recording.id ? 'Retrying...' : 'Retry merge'}
                          </Button>
                        )}

                        {isOwner && recording.isMerged && (
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/recordings/${recording.id}/edit`}>Trim</Link>
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownload(recording)}
                          disabled={!recording.isMerged || downloadingId === recording.id}
                          title={!recording.isMerged ? 'Available once rendering finishes' : undefined}
                        >
                          {downloadingId === recording.id ? 'Downloading...' : 'Download'}
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleShare(recording)}
                          disabled={!recording.isMerged || sharingId === recording.id}
                          title={!recording.isMerged ? 'Available once rendering finishes' : undefined}
                          className="text-[#171614] border-black/20 hover:text-[#B3341E]"
                        >
                          {sharedCopiedId === recording.id
                            ? 'Link Copied!'
                            : sharingId === recording.id
                              ? 'Creating Link...'
                              : 'Share'}
                        </Button>

                        {isOwner && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => { setDeleteTarget(recording.id); setDeleteError(null); }}
                            className="bg-red-500/10 text-red-300 hover:text-red-200 hover:bg-red-500/20 border-red-500/30"
                            title="Delete recording"
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </div>

                    {deleteTarget === recording.id && (
                      <div className="mt-4 bg-red-900/20 border border-red-500/30 rounded-xl p-4">
                        <p className="text-sm text-red-300 font-medium mb-3">
                          Delete &ldquo;{recording.title}&rdquo; for good? Its video, audio MP3 and chunk files go too, and the share link stops working.
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => deleteRecording(recording.id)}
                            disabled={deletingId === recording.id}
                            className="bg-red-500/10 text-red-300 border border-red-500/40 px-4 min-h-[44px] rounded-full text-sm font-semibold hover:bg-red-500/20 disabled:opacity-50"
                          >
                            {deletingId === recording.id ? 'Deleting…' : 'Yes, delete it'}
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDeleteTarget(null); setDeleteError(null); }}
                            className="text-gray-300 hover:text-white text-sm px-3 py-1.5"
                          >
                            Cancel
                          </button>
                        </div>
                        {deleteError && <p className="text-sm text-red-400 mt-3">{deleteError}</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-gray-900/60 border border-white/10 rounded-2xl p-12 text-center text-gray-400">
              <div className="text-xl font-medium text-white mb-2">No matching episodes found</div>
              <p className="text-sm mb-4">
                {hasActiveFilter
                  ? 'Try clearing your search or switching back to All studios.'
                  : 'No recordings matched.'}
              </p>
              {hasActiveFilter && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => { setRoomFilter('all'); setSearchQuery(''); }}
                >
                  Clear Filters
                </Button>
              )}
            </div>
          )}

          {/* Balanced Library Footer */}
          <div className="mt-auto pt-8">
            <div className="bg-gray-900/50 border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Audio-only MP3, Transcripts &amp; Share Links</h3>
                <p className="text-xs text-gray-400 mt-1">
                  Click <strong className="text-gray-200">Play</strong> on any episode to rename it, export an MP3 master, or generate a 7-day public link.
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <Link href="/">Open studio</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
