"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { apiFetch, mintMediaToken, mediaUrl } from '../utils/auth';
import { formatDuration } from '../utils/formatters';
import { Button } from '@/components/ui/button';

function formatPreciseTime(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '00:00.0';
  const totalTenths = Math.round(ms / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export default function RecordingTimeline({ recording }) {
  const { id: recordingId, roomId, title } = recording;
  const initialDurationMs = recording.mediaDurationMs || recording.totalDuration || 1000;

  const videoRef = useRef(null);
  const trackRef = useRef(null);
  const previewingSelectionRef = useRef(false);

  const [durationMs, setDurationMs] = useState(initialDurationMs);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [startMs, setStartMs] = useState(0);
  const [endMs, setEndMs] = useState(initialDurationMs);
  const [isPlaying, setIsPlaying] = useState(false);
  const [peaks, setPeaks] = useState(null);
  const [draggingHandle, setDraggingHandle] = useState(null); // 'start' | 'end' | 'playhead'

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [exportedRecording, setExportedRecording] = useState(null);

  const [streamUrl, setStreamUrl] = useState(null);

  useEffect(() => {
    let cancelled = false;
    mintMediaToken(recordingId).then((token) => {
      if (!cancelled && token) {
        setStreamUrl(mediaUrl(`/api/recordings/stream/${roomId}/${recordingId}_merged.webm`, token));
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [roomId, recordingId]);

  // Decode waveform peaks once per source stream
  useEffect(() => {
    if (!streamUrl) return;
    let cancelled = false;
    const controller = new AbortController();
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return;

    const audioCtx = new AudioCtx();
    fetch(streamUrl, { signal: controller.signal })
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('Failed to load audio'))))
      .then((buf) => audioCtx.decodeAudioData(buf))
      .then((decoded) => {
        if (cancelled) return;
        const channel = decoded.getChannelData(0);
        const barCount = 96;
        const step = Math.max(1, Math.floor(channel.length / barCount));
        const nextPeaks = [];
        for (let i = 0; i < barCount; i++) {
          let max = 0;
          const offset = i * step;
          for (let j = 0; j < step && offset + j < channel.length; j++) {
            const v = Math.abs(channel[offset + j]);
            if (v > max) max = v;
          }
          nextPeaks.push(Math.max(0.08, Math.min(1, max)));
        }
        setPeaks(nextPeaks);
      })
      .catch(() => {
        if (!cancelled) setPeaks(null);
      })
      .finally(() => {
        audioCtx.close().catch(() => {});
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [streamUrl]);

  const seekTo = useCallback((ms) => {
    const clamped = Math.max(0, Math.min(durationMs, ms));
    setPlayheadMs(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped / 1000;
    }
  }, [durationMs]);

  const handleLoadedMetadata = () => {
    const mediaDur = videoRef.current?.duration;
    if (typeof mediaDur === 'number' && Number.isFinite(mediaDur) && mediaDur > 0) {
      const nextMs = Math.round(mediaDur * 1000);
      setDurationMs(nextMs);
      setEndMs((prev) => (prev === initialDurationMs || prev > nextMs ? nextMs : prev));
    }
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const nowMs = Math.round(videoRef.current.currentTime * 1000);
    setPlayheadMs(nowMs);
    if (previewingSelectionRef.current && nowMs >= endMs) {
      videoRef.current.pause();
      previewingSelectionRef.current = false;
      setIsPlaying(false);
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    previewingSelectionRef.current = false;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
    } else {
      videoRef.current.pause();
    }
  };

  const handlePreviewSelection = () => {
    if (!videoRef.current) return;
    previewingSelectionRef.current = true;
    seekTo(startMs);
    videoRef.current.play().catch(() => {});
  };

  const positionToMs = useCallback((clientX) => {
    if (!trackRef.current || durationMs <= 0) return 0;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * durationMs);
  }, [durationMs]);

  useEffect(() => {
    if (!draggingHandle) return;
    const onMove = (e) => {
      const ms = positionToMs(e.clientX);
      if (draggingHandle === 'start') {
        setStartMs(Math.max(0, Math.min(ms, endMs - 100)));
      } else if (draggingHandle === 'end') {
        setEndMs(Math.min(durationMs, Math.max(ms, startMs + 100)));
      } else if (draggingHandle === 'playhead') {
        seekTo(ms);
      }
    };
    const onUp = () => setDraggingHandle(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingHandle, positionToMs, startMs, endMs, durationMs, seekTo]);

  const handleStartInputChange = (secondsStr) => {
    const sec = parseFloat(secondsStr);
    if (!Number.isFinite(sec)) return;
    const nextMs = Math.max(0, Math.min(Math.round(sec * 1000), endMs - 100));
    setStartMs(nextMs);
  };

  const handleEndInputChange = (secondsStr) => {
    const sec = parseFloat(secondsStr);
    if (!Number.isFinite(sec)) return;
    const nextMs = Math.min(durationMs, Math.max(Math.round(sec * 1000), startMs + 100));
    setEndMs(nextMs);
  };

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    setExportedRecording(null);
    try {
      const response = await apiFetch(`/api/recordings/${recordingId}/trim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startMs, endMs })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.recording) {
        throw new Error(data.message || `Export failed (${response.status})`);
      }
      setExportedRecording(data.recording);
    } catch (err) {
      console.error('Error exporting trimmed recording:', err);
      setExportError(err.message);
    } finally {
      setExporting(false);
    }
  };

  const safeDur = Math.max(1, durationMs);
  const startPct = (startMs / safeDur) * 100;
  const endPct = (endMs / safeDur) * 100;
  const playheadPct = Math.max(0, Math.min(100, (playheadMs / safeDur) * 100));
  const bars = peaks || Array.from({ length: 72 }, (_, idx) => 0.25 + ((idx * 17) % 50) / 100);

  return (
    <div className="space-y-6">
      {/* Video Preview */}
      <div className="bg-gray-900/70 border border-white/10 rounded-2xl p-4 shadow-xl">
        <div className="aspect-video bg-black rounded-xl overflow-hidden border border-white/10 max-h-[420px] mx-auto">
          <video
            ref={videoRef}
            controls
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            onPlay={() => setIsPlaying(true)}
            onPause={() => {
              setIsPlaying(false);
              previewingSelectionRef.current = false;
            }}
            className="w-full h-full"
            src={streamUrl}
          >
            Your browser does not support the video tag.
          </video>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={togglePlay}>
              {isPlaying ? 'Pause' : 'Play'}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handlePreviewSelection}>
              Preview Trim
            </Button>
          </div>

          <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-4 text-xs text-[#9E9990]">
            <span className="font-mono text-gray-300">
              Playhead: {formatPreciseTime(playheadMs)} / {formatPreciseTime(durationMs)}
            </span>
            <span>
              Trim length: <span className="font-mono text-[#E0523B] font-semibold">{formatPreciseTime(endMs - startMs)}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Visual Waveform & Trim Bar */}
      <div className="bg-gray-900/70 border border-white/10 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Trim Timeline</h2>
            <p className="text-xs text-[#9E9990]">
              Drag the vermilion start/end handles or click the waveform to move the playhead. Exporting creates a new copy and keeps &ldquo;{title}&rdquo; unchanged.
            </p>
          </div>
        </div>

        <div
          ref={trackRef}
          onMouseDown={(e) => {
            if (e.target.dataset.handle) return;
            const ms = positionToMs(e.clientX);
            seekTo(ms);
            setDraggingHandle('playhead');
          }}
          className="relative h-24 bg-gray-950 border border-white/15 rounded-xl overflow-hidden cursor-pointer select-none"
          aria-label="Recording timeline"
        >
          {/* Waveform bars */}
          <div className="absolute inset-0 flex items-center justify-between px-1 pointer-events-none">
            {bars.map((val, idx) => (
              <div
                key={idx}
                className="w-1 rounded-full bg-[#8A857B]/70"
                style={{ height: `${Math.round(val * 78)}%` }}
              />
            ))}
          </div>

          {/* Excluded left/right shading */}
          <div
            className="absolute inset-y-0 left-0 bg-black/65 pointer-events-none"
            style={{ width: `${startPct}%` }}
          />
          <div
            className="absolute inset-y-0 right-0 bg-black/65 pointer-events-none"
            style={{ width: `${Math.max(0, 100 - endPct)}%` }}
          />

          {/* Selected trim region border */}
          <div
            className="absolute inset-y-0 border-y-2 border-[#D94126] bg-[#D94126]/10 pointer-events-none"
            style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
          />

          {/* Start handle */}
          <button
            type="button"
            data-handle="start"
            aria-label="Trim start handle"
            onMouseDown={(e) => { e.stopPropagation(); setDraggingHandle('start'); }}
            style={{ left: `${startPct}%` }}
            className="absolute inset-y-0 -ml-2.5 w-5 bg-[#D94126] hover:bg-[#E0523B] cursor-ew-resize z-10 flex items-center justify-center rounded-l"
            title={`Start: ${formatPreciseTime(startMs)}`}
          >
            <span className="flex gap-[3px] pointer-events-none" aria-hidden="true"><i className="w-[2px] h-8 bg-white/90 rounded" /><i className="w-[2px] h-8 bg-white/90 rounded" /></span>
          </button>

          {/* End handle */}
          <button
            type="button"
            data-handle="end"
            aria-label="Trim end handle"
            onMouseDown={(e) => { e.stopPropagation(); setDraggingHandle('end'); }}
            style={{ left: `${endPct}%` }}
            className="absolute inset-y-0 -ml-2.5 w-5 bg-[#D94126] hover:bg-[#E0523B] cursor-ew-resize z-10 flex items-center justify-center rounded-r"
            title={`End: ${formatPreciseTime(endMs)}`}
          >
            <span className="flex gap-[3px] pointer-events-none" aria-hidden="true"><i className="w-[2px] h-8 bg-white/90 rounded" /><i className="w-[2px] h-8 bg-white/90 rounded" /></span>
          </button>

          {/* Playhead line */}
          <div
            className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] pointer-events-none z-20"
            style={{ left: `${playheadPct}%` }}
          />
        </div>

        {/* Precision Trim Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
          <div className="bg-gray-800/70 border border-white/10 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="trim-start-sec" className="text-xs font-semibold uppercase tracking-wider text-gray-300">
                Start (seconds)
              </label>
              <button
                type="button"
                onClick={() => setStartMs(Math.max(0, Math.min(playheadMs, endMs - 100)))}
                className="text-xs text-[#F5F2EB] underline underline-offset-2 hover:text-white font-medium"
              >
                Set to playhead
              </button>
            </div>
            <input
              id="trim-start-sec"
              type="number"
              step="0.1"
              min="0"
              max={(Math.max(0, endMs - 100) / 1000).toFixed(1)}
              value={(startMs / 1000).toFixed(1)}
              onChange={(e) => handleStartInputChange(e.target.value)}
              className="w-full bg-gray-900 border border-white/15 rounded-lg px-3 py-2 text-white font-mono text-sm"
            />
          </div>

          <div className="bg-gray-800/70 border border-white/10 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="trim-end-sec" className="text-xs font-semibold uppercase tracking-wider text-gray-300">
                End (seconds)
              </label>
              <button
                type="button"
                onClick={() => setEndMs(Math.min(durationMs, Math.max(playheadMs, startMs + 100)))}
                className="text-xs text-[#F5F2EB] underline underline-offset-2 hover:text-white font-medium"
              >
                Set to playhead
              </button>
            </div>
            <input
              id="trim-end-sec"
              type="number"
              step="0.1"
              min={((startMs + 100) / 1000).toFixed(1)}
              max={(durationMs / 1000).toFixed(1)}
              value={(endMs / 1000).toFixed(1)}
              onChange={(e) => handleEndInputChange(e.target.value)}
              className="w-full bg-gray-900 border border-white/15 rounded-lg px-3 py-2 text-white font-mono text-sm"
            />
          </div>
        </div>

        {exportError && (
          <div className="mt-4 p-3 rounded-xl bg-red-900/30 border border-red-500/40 text-sm text-red-200">
            {exportError}
          </div>
        )}

        {exportedRecording && (
          <div className="mt-4 p-4 rounded-xl bg-[#201E1B] border border-[#3E3A34] flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#F5F2EB]">
                Trimmed copy created: {exportedRecording.title}
              </p>
              <p className="text-xs text-[#9E9990] mt-0.5">
                Duration: {formatDuration(exportedRecording.totalDuration)} · Original recording left untouched.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button asChild size="sm" className="!bg-[#F5F2EB] !text-[#171614] hover:!bg-white">
                <Link href={`/recordings/${exportedRecording.id}`}>Open Trimmed Episode</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/recordings">Back to Library</Link>
              </Button>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <Button asChild variant="outline" size="sm">
            <Link href={`/recordings/${recordingId}`}>Cancel</Link>
          </Button>
          <Button
            type="button"
            variant="primary"
            className="!bg-[#F5F2EB] !text-[#171614] hover:!bg-white"
            onClick={handleExport}
            disabled={exporting || startMs >= endMs || endMs - startMs < 100}
          >
            {exporting ? 'Exporting Trimmed Copy…' : 'Export Trimmed Copy'}
          </Button>
        </div>
      </div>
    </div>
  );
}
