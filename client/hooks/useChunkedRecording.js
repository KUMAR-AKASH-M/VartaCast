import { useState, useRef, useCallback, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { queueChunkForRetry, storeRecordingForRetry } from '../utils/uploadService';

/**
 * Hook for managing chunked recording of media streams
 * 
 * @param {MediaStream} stream - The media stream to record
 * @param {Object} options - Recording options
 * @param {string} options.roomId - Room ID for the recording
 * @param {string} options.userId - User ID for the recording
 * @param {string} options.userName - User name for the recording
 * @param {number} options.chunkDuration - Duration of each chunk in ms (default: 10000ms)
 * @param {Function} options.onChunkReady - Callback when a chunk is ready
 * @param {boolean} options.highQuality - Whether to record in high quality
 */
export default function useChunkedRecording(stream, {
  roomId,
  userId,
  userName,
  chunkDuration = 10000, // Default to 10 seconds
  onChunkReady,
  highQuality = true
}) {
  const [isRecording, setIsRecording] = useState(false);
  const isRecordingRef = useRef(false);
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

  // Refs
  const mediaRecorderRef = useRef(null);
  const chunkDataRef = useRef([]);
  const timerRef = useRef(null);
  const chunkTimerRef = useRef(null);
  const recordingIdRef = useRef(null);
  const chunkIndexRef = useRef(0);
  const chunkStartTimeRef = useRef(0);
  const recordingStartTimeRef = useRef(0);
  const chunksRef = useRef([]);
  const pendingUploadsRef = useRef([]);

  // Get supported MIME type for recording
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
    
    const typesToTry = highQuality ? [...highQualityTypes, ...standardTypes] : standardTypes;
    
    for (const type of typesToTry) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    
    return 'video/webm'; // Default fallback
  }, [highQuality]);

  // Format time for display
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

  // Start a new recording chunk
  const startNewChunk = useCallback(() => {
    if (!stream || !isRecordingRef.current) {
      console.log('Cannot start chunk: stream or recording state invalid', { 
        hasStream: !!stream, 
        isRecording: isRecordingRef.current 
      });
      return;
    }
    
    try {
      console.log('Starting new recording chunk');
      
      // Clean up any previous recorder
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      
      // Reset chunk data
      chunkDataRef.current = [];
      
      // Create new MediaRecorder for this chunk
      const mimeType = getSupportedMimeType();
      console.log('Using MIME type:', mimeType);
      
      const options = { 
        mimeType,
        videoBitsPerSecond: highQuality ? 2500000 : 1000000 // 2.5 Mbps for HD, 1 Mbps for standard
      };
      
      // Check if MediaRecorder is available
      if (typeof MediaRecorder === 'undefined') {
        throw new Error('MediaRecorder not supported in this browser');
      }
      
      mediaRecorderRef.current = new MediaRecorder(stream, options);
      console.log('MediaRecorder created with options:', options);
      
      // Set current chunk start time
      chunkStartTimeRef.current = Date.now();
      
      // Create chunk metadata
      setCurrentChunk({
        chunkIndex: chunkIndexRef.current,
        startTime: chunkStartTimeRef.current,
        estimatedEndTime: chunkStartTimeRef.current + chunkDuration,
        inProgress: true
      });
      
      // Handle data available event
      mediaRecorderRef.current.ondataavailable = (event) => {
        console.log(`Data available event - data size: ${event.data?.size || 0} bytes`);
        if (event.data && event.data.size > 0) {
          chunkDataRef.current.push(event.data);
        }
      };
      
      // Handle chunk completion
      mediaRecorderRef.current.onstop = () => {
        console.log('MediaRecorder stopped for chunk', chunkIndexRef.current);
        
        const endTime = Date.now();
        const duration = endTime - chunkStartTimeRef.current;
        
        if (chunkDataRef.current.length > 0) {
          const blob = new Blob(chunkDataRef.current, { type: mimeType });
          const chunkId = `${recordingIdRef.current}-chunk-${chunkIndexRef.current}`;
          const fileName = `${chunkId}.webm`;
          
          console.log(`Chunk ${chunkIndexRef.current} complete: ${blob.size} bytes, duration: ${duration}ms`);
          
          const chunkInfo = {
            id: chunkId,
            chunkIndex: chunkIndexRef.current,
            startTime: chunkStartTimeRef.current,
            endTime: endTime,
            duration: duration,
            blob: blob,
            size: blob.size,
            fileName: fileName,
            mimeType: mimeType,
            uploaded: false,
            roomId,
            userId,
            userName,
            recordingId: recordingIdRef.current,
          };
          
          // Add to chunks array
          setChunks(prevChunks => [...prevChunks, chunkInfo]);
          chunksRef.current.push(chunkInfo);
          
          // Update stats
          setRecordingStats(prev => ({
            ...prev,
            totalSize: prev.totalSize + blob.size,
            chunkCount: prev.chunkCount + 1
          }));
          
          // Store recording metadata for potential failure recovery
          storeRecordingForRetry({
            id: recordingIdRef.current,
            roomId,
            userId,
            userName,
            startedAt: new Date(recordingStartTimeRef.current),
            totalDuration: endTime - recordingStartTimeRef.current,
            totalSize: recordingStats.totalSize + blob.size,
            chunkCount: recordingStats.chunkCount + 1
          });
          
          // Call onChunkReady callback if provided
          if (onChunkReady) {
            console.log(`Calling onChunkReady for chunk ${chunkIndexRef.current}`);
            
            // Create a copy of the chunk data for later retry if needed
            const chunkWithData = {
              ...chunkInfo,
              data: blob
            };
            
            // Attempt upload, track pending upload promise (C-B7), handle failures
            const uploadPromise = Promise.resolve(onChunkReady(chunkInfo)).catch(error => {
              console.error(`Upload failed for chunk ${chunkId}, queueing for retry`, error);
              queueChunkForRetry(chunkWithData);
            });
            pendingUploadsRef.current.push(uploadPromise);
          }
          
          // Increment chunk index for next chunk
          chunkIndexRef.current++;
          
          // If still recording, start next chunk
          if (isRecordingRef.current) {
            console.log('Still recording, starting next chunk');
            startNewChunk();
          }
        } else {
          console.warn('No data collected for chunk', chunkIndexRef.current);
        }
      };
      
      // Start recording
      mediaRecorderRef.current.start();
      console.log(`MediaRecorder started for chunk ${chunkIndexRef.current}`);
      
      // Set timer to stop this chunk after chunkDuration
      chunkTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          console.log(`Stopping chunk ${chunkIndexRef.current} after duration: ${chunkDuration}ms`);
          mediaRecorderRef.current.stop();
        }
      }, chunkDuration);
      
    } catch (error) {
      console.error('Error starting new recording chunk:', error);
      setRecordingError(`Recording error: ${error.message}`);
    }
  }, [stream, getSupportedMimeType, chunkDuration, onChunkReady, highQuality, roomId, userId, userName, recordingStats]);

  // Start recording
  const startRecording = useCallback(() => {
    if (!stream) {
      console.error('No stream available for recording');
      setRecordingError('No stream available for recording');
      return;
    }
    
    try {
      console.log('Starting chunked recording with stream:', stream.id);
      
      // Reset recording state
      setRecordingError(null);
      setRecordingTime(0);
      chunkIndexRef.current = 0;
      recordingStartTimeRef.current = Date.now();
      recordingIdRef.current = uuidv4(); // Generate unique recording ID
      
      // Update recording status
      setIsRecording(true);
      isRecordingRef.current = true;
      
      // Reset chunks if starting a new recording
      setChunks([]);
      chunksRef.current = [];
      pendingUploadsRef.current = [];
      setRecordingStats({
        totalSize: 0,
        chunkCount: 0,
        uploadedChunks: 0,
        recordingQuality: highQuality ? 'high' : 'standard'
      });
      
      // Start timer to track recording duration
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartTimeRef.current) / 1000);
        setRecordingTime(elapsed);
      }, 1000);
      
      // Start first chunk
      startNewChunk();
      console.log('Recording started successfully');
    } catch (error) {
      console.error('Error starting recording:', error);
      setRecordingError(`Failed to start recording: ${error.message}`);
    }
  }, [stream, startNewChunk, highQuality]);

  // Stop recording - wait for the last chunk upload and compute duration from chunk timestamps (C-B7)
  const stopRecording = useCallback(async () => {
    // Clear timers
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    
    if (chunkTimerRef.current) {
      clearTimeout(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }

    // Stop current chunk recording and wait for onstop
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      await new Promise((resolve) => {
        const recorder = mediaRecorderRef.current;
        const origOnStop = recorder.onstop;
        recorder.onstop = (e) => {
          try {
            if (origOnStop) origOnStop(e);
          } finally {
            resolve();
          }
        };
        recorder.stop();
      });
    }

    // Wait for all chunk uploads including the final chunk to complete (C-B7)
    if (pendingUploadsRef.current.length > 0) {
      await Promise.all(pendingUploadsRef.current);
    }

    // Compute duration from chunk timestamps instead of missing totalDuration field (C-B7)
    const allChunks = chunksRef.current;
    let totalDuration = 0;
    let totalSize = 0;
    if (allChunks.length > 0) {
      const minStart = Math.min(...allChunks.map(c => c.startTime));
      const maxEnd = Math.max(...allChunks.map(c => c.endTime));
      totalDuration = maxEnd - minStart;
      totalSize = allChunks.reduce((acc, c) => acc + (c.size || 0), 0);
    } else if (recordingStartTimeRef.current) {
      totalDuration = Date.now() - recordingStartTimeRef.current;
    }

    // Update recording status
    setIsRecording(false);
    isRecordingRef.current = false;
    setCurrentChunk(null);

    return {
      recordingId: recordingIdRef.current,
      totalDuration,
      totalSize,
      chunkCount: allChunks.length,
      chunks: allChunks
    };
  }, []);

  // Mark a chunk as uploaded
  const markChunkAsUploaded = useCallback((chunkId) => {
    setChunks(prevChunks => prevChunks.map(chunk => 
      chunk.id === chunkId ? { ...chunk, uploaded: true } : chunk
    ));
    
    setRecordingStats(prev => ({
      ...prev,
      uploadedChunks: prev.uploadedChunks + 1
    }));
  }, []);

  // Clean up resources on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (chunkTimerRef.current) {
        clearTimeout(chunkTimerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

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
