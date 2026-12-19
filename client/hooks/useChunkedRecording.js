import { useState, useRef, useCallback, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { queueChunkForRetry, storeRecordingForRetry } from '../utils/uploadService';

const MIN_TIMESLICE_MS = 5000;
const MAX_CONCURRENT_UPLOADS = 3;
const MAX_UPLOAD_RETRIES = 2;
const CIRCUIT_BREAKER_STREAK = 5;
const TINY_CHUNK_BYTES = 256;

/**
 * Hook for managing chunked recording of media streams.
 * Uses ONE MediaRecorder per recording session with timeslice, a generation
 * guard against stale callbacks, a stop-flag-first idempotent stop, a
 * tiny/fast-chunk circuit breaker, and a bounded upload queue (concurrency 3).
 */
export default function useChunkedRecording(stream, {
  roomId,
  userId,
  userName,
  chunkDuration = 10000,
  onChunkReady,
  highQuality = true
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordingError, setRecordingError] = useState(null);
  const [currentChunk, setCurrentChunk] = useState(null);
  const [chunks, setChunks] = useState([]);
  const [recordingStats, setRecordingStats] = useState({
    totalSize: 0,
    chunkCount: 0,
    uploadedChunks: 0,
    recordingQuality: highQuality ? 'high' : 'standard'
  });

  // Stable refs to prevent callback churn and stale closures
  const streamRef = useRef(stream);
  streamRef.current = stream;
  const roomIdRef = useRef(roomId);
  roomIdRef.current = roomId;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const userNameRef = useRef(userName);
  userNameRef.current = userName;
  const onChunkReadyRef = useRef(onChunkReady);
  onChunkReadyRef.current = onChunkReady;
  const highQualityRef = useRef(highQuality);
  highQualityRef.current = highQuality;

  // Lifecycle & session guards
  const isRecordingRef = useRef(false);
  const isStoppingRef = useRef(false);
  const isStartingRef = useRef(false);
  const stopPromiseRef = useRef(null);
  const sessionIdRef = useRef(0);

  const mediaRecorderRef = useRef(null);
  const timerRef = useRef(null);
  const recordingIdRef = useRef(null);
  const chunkIndexRef = useRef(0);
  const chunkStartTimeRef = useRef(0);
  const lastChunkAtRef = useRef(0);
  const badChunkStreakRef = useRef(0);
  const recordingStartTimeRef = useRef(0);
  const totalSizeRef = useRef(0);
  const chunkCountRef = useRef(0);
  const chunksRef = useRef([]);
  const mimeTypeRef = useRef('video/webm');

  // Bounded upload queue (max 3 concurrent uploads, retry with backoff)
  const uploadQueueRef = useRef([]);
  const activeUploadsRef = useRef(0);
  const queueIdleResolversRef = useRef([]);

  const notifyQueueIdleIfDone = useCallback(() => {
    if (activeUploadsRef.current === 0 && uploadQueueRef.current.length === 0) {
      const resolvers = queueIdleResolversRef.current.splice(0);
      resolvers.forEach(fn => fn());
    }
  }, []);

  const pumpUploadQueue = useCallback(() => {
    const uploadFn = onChunkReadyRef.current;
    if (!uploadFn) {
      uploadQueueRef.current = [];
      notifyQueueIdleIfDone();
      return;
    }

    while (activeUploadsRef.current < MAX_CONCURRENT_UPLOADS && uploadQueueRef.current.length > 0) {
      const chunkInfo = uploadQueueRef.current.shift();
      activeUploadsRef.current += 1;

      (async () => {
        let succeeded = false;
        let lastErr = null;
        for (let attempt = 0; attempt <= MAX_UPLOAD_RETRIES; attempt++) {
          try {
            await Promise.resolve(uploadFn(chunkInfo));
            succeeded = true;
            break;
          } catch (err) {
            lastErr = err;
            if (attempt < MAX_UPLOAD_RETRIES) {
              const backoffMs = 500 * Math.pow(3, attempt);
              await new Promise(res => setTimeout(res, backoffMs));
            }
          }
        }
        if (!succeeded) {
          console.error(`Upload failed for chunk ${chunkInfo.id} after retries, queueing for IndexedDB retry`, lastErr);
          queueChunkForRetry({ ...chunkInfo, data: chunkInfo.blob });
        }
      })().finally(() => {
        activeUploadsRef.current -= 1;
        pumpUploadQueue();
        notifyQueueIdleIfDone();
      });
    }
  }, [notifyQueueIdleIfDone]);

  const enqueueChunkUpload = useCallback((chunkInfo) => {
    if (!onChunkReadyRef.current) return;
    uploadQueueRef.current.push(chunkInfo);
    pumpUploadQueue();
  }, [pumpUploadQueue]);

  const waitForUploadQueue = useCallback(() => {
    if (activeUploadsRef.current === 0 && uploadQueueRef.current.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      queueIdleResolversRef.current.push(resolve);
      pumpUploadQueue();
    });
  }, [pumpUploadQueue]);

  const getSupportedMimeType = useCallback(() => {
    const highQualityTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=h264,opus',
      'video/webm;codecs=vp8,opus'
    ];
    const standardTypes = [
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const typesToTry = highQualityRef.current ? [...highQualityTypes, ...standardTypes] : standardTypes;
    if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
      for (const type of typesToTry) {
        if (MediaRecorder.isTypeSupported(type)) {
          return type;
        }
      }
    }
    return 'video/webm';
  }, []);

  const formatTime = useCallback((seconds) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    return [
      hrs > 0 ? String(hrs).padStart(2, '0') : null,
      String(mins).padStart(2, '0'),
      String(secs).padStart(2, '0')
    ].filter(Boolean).join(':');
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Stop recording idempotently: ALWAYS set flags & clear timers BEFORE recorder.stop()
  const stopRecording = useCallback(async () => {
    if (stopPromiseRef.current) {
      return stopPromiseRef.current;
    }

    if (!isRecordingRef.current && !mediaRecorderRef.current) {
      return {
        recordingId: recordingIdRef.current,
        totalDuration: 0,
        totalSize: totalSizeRef.current,
        chunkCount: chunksRef.current.length,
        chunks: chunksRef.current
      };
    }

    const runStop = async () => {
      // Stop-flag and timers MUST be cleared BEFORE calling recorder.stop()
      isStoppingRef.current = true;
      isRecordingRef.current = false;
      isStartingRef.current = false;
      clearTimer();

      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      const stoppingSessionId = sessionIdRef.current;

      if (recorder && recorder.state !== 'inactive') {
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          const safetyTimer = setTimeout(finish, 5000);
          const prevOnStop = recorder.onstop;
          recorder.onstop = (e) => {
            clearTimeout(safetyTimer);
            try {
              if (prevOnStop && sessionIdRef.current === stoppingSessionId) {
                prevOnStop(e);
              }
            } finally {
              finish();
            }
          };
          try {
            recorder.stop();
          } catch (_) {
            clearTimeout(safetyTimer);
            finish();
          }
        });
      }

      // Wait for all queued & in-flight chunk uploads including the final chunk
      await waitForUploadQueue();

      const allChunks = chunksRef.current;
      let totalDuration = 0;
      let totalSize = 0;
      if (allChunks.length > 0) {
        const minStart = Math.min(...allChunks.map(c => c.startTime));
        const maxEnd = Math.max(...allChunks.map(c => c.endTime));
        totalDuration = Math.max(0, maxEnd - minStart);
        totalSize = allChunks.reduce((acc, c) => acc + (c.size || 0), 0);
      } else if (recordingStartTimeRef.current) {
        totalDuration = Math.max(0, Date.now() - recordingStartTimeRef.current);
      }

      setIsRecording(false);
      setCurrentChunk(null);
      isStoppingRef.current = false;

      return {
        recordingId: recordingIdRef.current,
        totalDuration,
        totalSize,
        chunkCount: allChunks.length,
        chunks: allChunks
      };
    };

    const promise = runStop().finally(() => {
      stopPromiseRef.current = null;
    });
    stopPromiseRef.current = promise;
    return promise;
  }, [clearTimer, waitForUploadQueue]);

  // Start ONE MediaRecorder for the entire session using start(timeslice)
  const startRecording = useCallback((overrideStream = null) => {
    const activeStream = overrideStream || streamRef.current;
    if (!activeStream) {
      setRecordingError('No stream available for recording');
      return null;
    }

    // Double-start guard
    if (isRecordingRef.current || isStartingRef.current || isStoppingRef.current) {
      return recordingIdRef.current;
    }
    if (typeof MediaRecorder === 'undefined') {
      setRecordingError('MediaRecorder not supported in this browser');
      return null;
    }

    const liveTracks = activeStream.getTracks ? activeStream.getTracks().filter(t => t.readyState === 'live') : [];
    if (liveTracks.length === 0) {
      setRecordingError('No live audio or video tracks available for recording');
      return null;
    }

    isStartingRef.current = true;
    try {
      const sessionId = ++sessionIdRef.current;
      const newRecordingId = uuidv4();
      const timesliceMs = Math.max(MIN_TIMESLICE_MS, Number(chunkDuration) || 10000);
      const mimeType = getSupportedMimeType();
      mimeTypeRef.current = mimeType;

      const options = {
        mimeType,
        videoBitsPerSecond: highQualityRef.current ? 2500000 : 1000000
      };

      const recorder = new MediaRecorder(activeStream, options);

      // Reset session state
      recordingIdRef.current = newRecordingId;
      const startedAt = Date.now();
      recordingStartTimeRef.current = startedAt;
      chunkStartTimeRef.current = startedAt;
      lastChunkAtRef.current = startedAt;
      badChunkStreakRef.current = 0;
      chunkIndexRef.current = 0;
      totalSizeRef.current = 0;
      chunkCountRef.current = 0;
      chunksRef.current = [];

      setRecordingError(null);
      setRecordingTime(0);
      setChunks([]);
      setRecordingStats({
        totalSize: 0,
        chunkCount: 0,
        uploadedChunks: 0,
        recordingQuality: highQualityRef.current ? 'high' : 'standard'
      });
      setCurrentChunk({
        chunkIndex: 0,
        startTime: startedAt,
        estimatedEndTime: startedAt + timesliceMs,
        inProgress: true
      });

      mediaRecorderRef.current = recorder;
      isRecordingRef.current = true;
      isStoppingRef.current = false;
      setIsRecording(true);

      const handleChunkBlob = (blob) => {
        if (sessionId !== sessionIdRef.current) return;
        const now = Date.now();
        const elapsedSinceLast = now - lastChunkAtRef.current;
        const startTime = chunkStartTimeRef.current;
        const duration = Math.max(0, now - startTime);

        // Circuit breaker: only during active recording (not final flush on stop)
        if (!isStoppingRef.current) {
          const tooFast = elapsedSinceLast < Math.min(1000, timesliceMs * 0.2);
          const tooTiny = !blob || blob.size < TINY_CHUNK_BYTES;
          if (tooFast || tooTiny) {
            badChunkStreakRef.current += 1;
            if (badChunkStreakRef.current >= CIRCUIT_BREAKER_STREAK) {
              console.error('Recording circuit breaker tripped: repeated fast/tiny chunks');
              setRecordingError('Recording stopped automatically due to repeated empty or rapid chunks.');
              isRecordingRef.current = false;
              clearTimer();
              stopRecording();
              return;
            }
          } else {
            badChunkStreakRef.current = 0;
          }
        }

        if (!blob || blob.size === 0) return;

        lastChunkAtRef.current = now;
        chunkStartTimeRef.current = now;

        const chunkIndex = chunkIndexRef.current;
        chunkIndexRef.current += 1;
        const chunkId = `${newRecordingId}-chunk-${chunkIndex}`;
        const fileName = `${chunkId}.webm`;

        const chunkInfo = {
          id: chunkId,
          chunkIndex,
          startTime,
          endTime: now,
          duration,
          blob,
          size: blob.size,
          fileName,
          mimeType,
          uploaded: false,
          roomId: roomIdRef.current,
          userId: userIdRef.current,
          userName: userNameRef.current,
          recordingId: newRecordingId
        };

        chunksRef.current.push(chunkInfo);
        totalSizeRef.current += blob.size;
        chunkCountRef.current += 1;

        setChunks(prev => [...prev, chunkInfo]);
        setRecordingStats(prev => ({
          ...prev,
          totalSize: totalSizeRef.current,
          chunkCount: chunkCountRef.current
        }));

        if (isRecordingRef.current) {
          setCurrentChunk({
            chunkIndex: chunkIndexRef.current,
            startTime: now,
            estimatedEndTime: now + timesliceMs,
            inProgress: true
          });
        }

        storeRecordingForRetry({
          id: newRecordingId,
          roomId: roomIdRef.current,
          userId: userIdRef.current,
          userName: userNameRef.current,
          startedAt: new Date(recordingStartTimeRef.current),
          totalDuration: now - recordingStartTimeRef.current,
          totalSize: totalSizeRef.current,
          chunkCount: chunkCountRef.current
        });

        enqueueChunkUpload(chunkInfo);
      };

      recorder.ondataavailable = (event) => {
        if (sessionId !== sessionIdRef.current) return;
        handleChunkBlob(event.data);
      };

      recorder.onerror = (event) => {
        if (sessionId !== sessionIdRef.current) return;
        console.error('MediaRecorder error:', event?.error || event);
        setRecordingError(`Recording error: ${event?.error?.message || 'Recorder failed'}`);
        isRecordingRef.current = false;
        clearTimer();
        stopRecording();
      };

      recorder.onstop = () => {
        if (sessionId !== sessionIdRef.current) return;
        // Never restart recording on stop; clear state cleanly if ended externally (e.g. track ended)
        clearTimer();
        if (!isStoppingRef.current) {
          isRecordingRef.current = false;
          setIsRecording(false);
          setCurrentChunk(null);
          mediaRecorderRef.current = null;
        }
      };

      clearTimer();
      timerRef.current = setInterval(() => {
        if (sessionId !== sessionIdRef.current || !isRecordingRef.current) return;
        const elapsed = Math.floor((Date.now() - recordingStartTimeRef.current) / 1000);
        setRecordingTime(elapsed);
      }, 1000);

      recorder.start(timesliceMs);
      return newRecordingId;
    } catch (error) {
      console.error('Error starting recording:', error);
      setRecordingError(`Failed to start recording: ${error.message}`);
      isRecordingRef.current = false;
      setIsRecording(false);
      clearTimer();
      mediaRecorderRef.current = null;
      return null;
    } finally {
      isStartingRef.current = false;
    }
  }, [chunkDuration, clearTimer, enqueueChunkUpload, getSupportedMimeType, stopRecording]);

  const markChunkAsUploaded = useCallback((chunkId) => {
    setChunks(prev => prev.map(chunk => (
      chunk.id === chunkId ? { ...chunk, uploaded: true } : chunk
    )));
    setRecordingStats(prev => ({
      ...prev,
      uploadedChunks: prev.uploadedChunks + 1
    }));
  }, []);

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      isStoppingRef.current = true;
      isRecordingRef.current = false;
      clearTimer();
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch (_) {}
      }
    };
  }, [clearTimer]);

  return {
    isRecording,
    recordingTime,
    formattedTime: formatTime(recordingTime),
    recordingError,
    currentChunk,
    chunks,
    recordingStats,
    recordingId: recordingIdRef.current,
    startRecording,
    stopRecording,
    markChunkAsUploaded
  };
}
