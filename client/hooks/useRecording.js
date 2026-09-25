import { useState, useRef, useCallback } from 'react';

export default function useRecording(stream) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordingError, setRecordingError] = useState(null);
  
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const timerIntervalRef = useRef(null);
  const startTimeRef = useRef(null);
  
  // Get supported MIME types
  const getSupportedMimeType = useCallback(() => {
    const types = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=h264,opus',
      'video/webm',
      'video/mp4'
    ];
    
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    
    return '';
  }, []);
  
  // Start recording function
  const startRecording = useCallback(() => {
    if (!stream) {
      setRecordingError('No stream available to record');
      return;
    }
    
    try {
      // Reset state
      setRecordingError(null);
      setRecordedBlob(null);
      recordedChunksRef.current = [];
      
      // Get proper MIME type
      const mimeType = getSupportedMimeType();
      if (!mimeType) {
        throw new Error('No supported recording format found on this browser');
      }
      
      // Create MediaRecorder instance
      const options = { mimeType };
      mediaRecorderRef.current = new MediaRecorder(stream, options);
      
      // Handle data available event
      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };
      
      // Handle recording stop
      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        setRecordedBlob(blob);
        clearInterval(timerIntervalRef.current);
      };
      
      // Handle errors
      mediaRecorderRef.current.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        setRecordingError('Recording error occurred');
        stopRecording();
      };
      
      // Start recording
      mediaRecorderRef.current.start(1000); // Capture in 1 second chunks
      startTimeRef.current = Date.now();
      
      // Update recording time display
      timerIntervalRef.current = setInterval(() => {
        const elapsedTime = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setRecordingTime(elapsedTime);
      }, 1000);
      
      setIsRecording(true);
    } catch (error) {
      console.error('Error starting recording:', error);
      setRecordingError(error.message || 'Failed to start recording');
    }
  }, [stream, getSupportedMimeType]);
  
  // Stop recording function
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
    
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }
  }, []);
  
  // Download recording function
  const downloadRecording = useCallback((customFilename = null) => {
    if (!recordedBlob) return;
    
    try {
      const url = URL.createObjectURL(recordedBlob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      
      // Generate filename using date and time
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      a.download = customFilename || `VartaCast-recording-${timestamp}.webm`;
      
      // Trigger download
      document.body.appendChild(a);
      a.click();
      
      // Cleanup
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 100);
      
      return true;
    } catch (error) {
      console.error('Error downloading recording:', error);
      setRecordingError('Failed to download recording');
      return false;
    }
  }, [recordedBlob]);
  
  // Format recording time for display (MM:SS)
  const formattedTime = useCallback(() => {
    const minutes = Math.floor(recordingTime / 60);
    const seconds = recordingTime % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }, [recordingTime]);
  
  return {
    isRecording,
    recordingTime,
    formattedTime: formattedTime(),
    recordedBlob,
    recordingError,
    startRecording,
    stopRecording,
    downloadRecording,
  };
}
