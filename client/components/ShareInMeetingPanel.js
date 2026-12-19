"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { apiFetch } from '../utils/auth';
import { formatDuration } from '../utils/formatters';
import { Button } from './ui/button';
import { Badge } from './ui/badge';

/**
 * Host-only in-meeting "Share recording" panel.
 * Reuses the existing share endpoints (POST/DELETE /api/recordings/:id/share)
 * and public /shared/[token] page — no second share system.
 */
export default function ShareInMeetingPanel({
  roomId,
  isOpen,
  onClose,
  isRoomRecording = false,
  refreshTrigger = 0
}) {
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const copiedTimerRef = useRef(null);

  const fetchSessionRecordings = useCallback(async ({ silent = false } = {}) => {
    if (!roomId) return;
    if (!silent) setLoading(true);
    try {
      const response = await apiFetch(
        `/api/recordings/${encodeURIComponent(roomId)}?includeInProgress=true`
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to load session recordings');
      }
      setRecordings(Array.isArray(data.recordings) ? data.recordings : []);
      setError('');
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (!isOpen) return;
    fetchSessionRecordings();
  }, [isOpen, refreshTrigger, fetchSessionRecordings]);

  // Poll gently while panel is open and any recording is in-progress or still rendering
  useEffect(() => {
    if (!isOpen) return;
    const needsPoll = isRoomRecording || recordings.some(r => !r.isComplete || !r.mergedFileExists);
    if (!needsPoll) return;
    const timer = setInterval(() => {
      fetchSessionRecordings({ silent: true });
    }, 3000);
    return () => clearInterval(timer);
  }, [isOpen, isRoomRecording, recordings, fetchSessionRecordings]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const copyText = async (recordingId, url) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch (_) {
      const input = document.createElement('textarea');
      input.value = url;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand('copy');
      } catch (__) {}
      document.body.removeChild(input);
    }
    setCopiedId(recordingId);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
  };

  const handleMintShare = async (recId, { autoCopy = false } = {}) => {
    setBusyId(recId);
    setError('');
    try {
      const response = await apiFetch(`/api/recordings/${encodeURIComponent(recId)}/share`, {
        method: 'POST'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.shareToken) {
        throw new Error(data.message || 'Failed to create share link');
      }
      setRecordings(prev => prev.map(r => (
        r.id === recId
          ? { ...r, shareToken: data.shareToken, shareExpiresAt: data.shareExpiresAt || null }
          : r
      )));
      if (autoCopy) {
        await copyText(recId, `${window.location.origin}/shared/${data.shareToken}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeShare = async (recId) => {
    setBusyId(recId);
    setError('');
    try {
      const response = await apiFetch(`/api/recordings/${encodeURIComponent(recId)}/share`, {
        method: 'DELETE'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to revoke share link');
      }
      setRecordings(prev => prev.map(r => (
        r.id === recId
          ? { ...r, shareToken: null, shareExpiresAt: null }
          : r
      )));
      if (copiedId === recId) setCopiedId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      data-testid="share-in-meeting-panel"
      className="bg-gray-900/95 backdrop-blur-md border border-indigo-400/30 rounded-2xl p-4 mb-3 text-gray-100 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="font-semibold text-white text-sm">Share recording</h3>
          <p className="text-xs text-gray-400">
            Host-only links expire after 7 days and can be revoked any time. Guests never see these controls.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fetchSessionRecordings()}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      {recordings.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-gray-950/60 p-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-300">
            No recording yet. Start recording to generate a shareable link.
          </p>
          <Button type="button" size="sm" disabled>
            Create share link
          </Button>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {recordings.map((rec) => {
            const shareUrl = rec.shareToken ? `${window.location.origin}/shared/${rec.shareToken}` : null;
            const isReady = Boolean(rec.mergedFileExists);
            const isInProgress = !rec.isComplete;
            const statusLabel = isReady ? 'Ready' : isInProgress ? 'Recording' : 'Rendering';
            const statusClass = isReady
              ? 'bg-emerald-500/20 border-emerald-400/30 text-emerald-200'
              : isInProgress
                ? 'bg-red-500/20 border-red-400/30 text-red-200'
                : 'bg-indigo-500/20 border-indigo-400/30 text-indigo-200';
            const isBusy = busyId === rec.id;

            return (
              <div
                key={rec.id}
                data-recording-id={rec.id}
                className="rounded-xl border border-white/10 bg-gray-950/70 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-white truncate">
                        {rec.title}
                      </span>
                      <Badge className={`text-[11px] border ${statusClass}`}>
                        {statusLabel}
                      </Badge>
                    </div>
                    <div className="text-xs text-gray-400 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{rec.userName}</span>
                      <span>·</span>
                      <span className="tabular-nums">{rec.duration > 0 ? formatDuration(rec.duration) : (isInProgress ? 'Live' : '00:00')}</span>
                      {rec.shareExpiresAt && (
                        <>
                          <span>·</span>
                          <span>Expires {new Date(rec.shareExpiresAt).toLocaleDateString()}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {!shareUrl && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleMintShare(rec.id, { autoCopy: true })}
                    >
                      {isBusy ? 'Creating...' : 'Create share link'}
                    </Button>
                  )}
                </div>

                {shareUrl && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        aria-label={`Share URL for ${rec.title}`}
                        value={shareUrl}
                        onFocus={(e) => e.target.select()}
                        onClick={(e) => e.target.select()}
                        className="w-full sm:w-auto sm:flex-1 min-w-0 bg-gray-900 text-gray-200 text-xs px-3 py-2 rounded-lg border border-white/15 outline-none focus:ring-2 focus:ring-orange-500"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => copyText(rec.id, shareUrl)}
                      >
                        {copiedId === rec.id ? 'Copied' : 'Copy'}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        asChild
                      >
                        <a href={shareUrl} target="_blank" rel="noopener noreferrer">
                          Open
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleRevokeShare(rec.id)}
                      >
                        {isBusy ? 'Revoking...' : 'Revoke'}
                      </Button>
                    </div>
                    {!isReady && (
                      <p className="text-[11px] text-amber-200/90">
                        Link is live now — viewers will see a {isInProgress ? 'recording in progress' : 'rendering'} status until processing completes.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
