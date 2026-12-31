"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { apiFetch } from '../utils/auth';
import { formatDuration } from '../utils/formatters';
import { Button } from './ui/button';
import { Badge } from './ui/badge';

/**
 * Host-only in-meeting "Share" panel (studio invite, guest invite, and recording share links).
 * Reuses the existing share endpoints (POST/DELETE /api/recordings/:id/share)
 * and public /shared/[token] page — no second share system.
 */
export default function ShareInMeetingPanel({
  roomId,
  isOpen,
  onClose,
  isRoomRecording = false,
  refreshTrigger = 0,
  activeRecordingId = null,
  activeFormattedTime = null,
  embedded = false,
  copiedType = null,
  onCopyId = null,
  onCopyInvite = null,
  localHasGuestInvite = false,
  guestInviteBusy = false,
  guestInviteError = '',
  onCreateGuestLink = null,
  onRevokeGuestLink = null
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

  const wrapperClass = embedded
    ? "space-y-4 text-gray-100"
    : "bg-gray-900/95 backdrop-blur-md border border-white/15 rounded-2xl p-4 mb-3 text-gray-100 shadow-lg space-y-4";

  return (
    <div data-testid="share-in-meeting-panel" className={wrapperClass}>
      {/* Single place for studio & guest invite links */}
      {(onCopyInvite || onCreateGuestLink) && (
        <div className="rounded-xl border border-white/10 bg-gray-900/70 p-3 space-y-2.5">
          <div>
            <h4 className="booth-mono text-[11px] font-semibold text-[#F5F2EB]">
              01 Invite to studio
            </h4>
            <p className="text-[11px] text-[#9E9990] mt-0.5">
              Send the guest link — no account needed, valid 7 days. The invite link and Studio ID are for signed-in hosts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onCreateGuestLink && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCreateGuestLink}
                disabled={guestInviteBusy}
                className="!bg-[#F5F2EB] !text-[#171614] hover:!bg-white border-transparent font-semibold"
              >
                {copiedType === 'guest' ? 'Guest link copied' : 'Copy guest link'}
              </Button>
            )}
            {onCopyInvite && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCopyInvite}
                className={onCreateGuestLink
                  ? "bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-100"
                  : "!bg-[#F5F2EB] !text-[#171614] hover:!bg-white border-transparent font-semibold"}
              >
                {copiedType === 'link' ? 'Invite link copied' : 'Copy invite link'}
              </Button>
            )}
            {onCopyId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCopyId}
                className="bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-100"
              >
                {copiedType === 'id' ? 'ID copied' : 'Copy ID'}
              </Button>
            )}
            {localHasGuestInvite && onRevokeGuestLink && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRevokeGuestLink}
                disabled={guestInviteBusy}
                className="border-[#E0523B]/40 bg-[#3A1D18] text-[#F0B8AC] hover:bg-[#3A1D18] hover:text-white hover:border-[#E0523B]/60"
              >
                Revoke Guest Link
              </Button>
            )}
          </div>
          {guestInviteError && (
            <p className="text-xs text-[#F0B8AC]">{guestInviteError}</p>
          )}
        </div>
      )}

      {/* Share recording links */}
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="booth-mono text-[11px] font-semibold text-[#F5F2EB]">02 Share recording</h3>
            <p className="text-[11px] text-[#9E9990] mt-0.5">
              Host-only links expire after 7 days and can be revoked any time. Guests never see these controls.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => fetchSessionRecordings()}
              disabled={loading}
              className="bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-200"
            >
              {loading ? '...' : 'Refresh'}
            </Button>
            {!embedded && onClose && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={onClose}
              >
                Close
              </Button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[#E0523B]/40 bg-[#3A1D18] px-3 py-2 text-xs text-[#F0B8AC]">
            {error}
          </div>
        )}

        {recordings.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-gray-900/60 p-3 space-y-2.5">
            <p className="text-xs text-gray-300">
              No recording yet. Start recording to generate a shareable link.
            </p>
            <Button type="button" variant="outline" size="sm" disabled>
              Create share link
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recordings.map((rec, idx) => {
              const shareUrl = rec.shareToken ? `${window.location.origin}/shared/${rec.shareToken}` : null;
              const isReady = Boolean(rec.mergedFileExists);
              const isInProgress = !rec.isComplete;
              const isActiveLiveMatch = isInProgress && activeFormattedTime && (
                (activeRecordingId && rec.id === activeRecordingId) ||
                (!activeRecordingId && isRoomRecording && idx === 0)
              );
              const durationDisplay = isActiveLiveMatch
                ? activeFormattedTime
                : (rec.duration > 0 ? formatDuration(rec.duration) : (isInProgress ? 'Live' : '00:00'));
              const statusLabel = isReady ? 'Ready' : isInProgress ? 'Recording' : 'Rendering';
              const statusClass = isReady
                ? 'bg-[#201E1B] border-[#3E3A34] text-[#F5F2EB]'
                : isInProgress
                  ? 'bg-[#D94126]/15 border-[#D94126]/40 text-[#F0B8AC]'
                  : 'bg-gray-800 border-white/15 text-[#9E9990]';
              const isBusy = busyId === rec.id;

              return (
                <div
                  key={rec.id}
                  data-recording-id={rec.id}
                  className="rounded-xl border border-white/10 bg-gray-900/70 p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-white break-words">
                          {rec.title}
                        </span>
                        <Badge className={`text-[11px] border ${statusClass}`}>
                          {statusLabel}
                        </Badge>
                      </div>
                      <div className="text-xs text-[#9E9990] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{rec.userName}</span>
                        <span>·</span>
                        <span className="tabular-nums">{durationDisplay}</span>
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
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleMintShare(rec.id, { autoCopy: true })}
                        className="!bg-[#F5F2EB] !text-[#171614] hover:!bg-white border-transparent font-semibold shrink-0"
                      >
                        {isBusy ? 'Creating...' : 'Create share link'}
                      </Button>
                    )}
                  </div>

                  {shareUrl && (
                    <div className="space-y-2">
                      <div
                        role="textbox"
                        aria-readonly="true"
                        aria-label={`Share URL for ${rec.title}`}
                        tabIndex={0}
                        className="w-full bg-gray-950 text-gray-200 font-mono text-[11px] leading-relaxed px-3 py-2 rounded-lg border border-white/15 break-all select-all focus:outline-none focus:ring-2 focus:ring-[#F5F2EB]"
                      >
                        {shareUrl}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => copyText(rec.id, shareUrl)}
                          className="bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-100"
                        >
                          {copiedId === rec.id ? 'Copied' : 'Copy'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          asChild
                          className="bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-100"
                        >
                          <a href={shareUrl} target="_blank" rel="noopener noreferrer">
                            Open
                          </a>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleRevokeShare(rec.id)}
                          className="border-[#E0523B]/40 bg-[#3A1D18] text-[#F0B8AC] hover:bg-[#3A1D18] hover:text-white hover:border-[#E0523B]/60"
                        >
                          {isBusy ? 'Revoking...' : 'Revoke'}
                        </Button>
                      </div>
                      {!isReady && (
                        <p className="text-[11px] text-amber-200/90 leading-snug">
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
    </div>
  );
}
