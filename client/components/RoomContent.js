"use client";

import { useState, useEffect, useCallback } from 'react';
import socket from '../utils/socket';
import Controls from './Controls';
import ConnectionStatus from './ConnectionStatus';
import VideoArea from './VideoArea';
import Chat from './Chat';
import HostControls from './HostControls';
import RecordingControls from './RecordingControls';
import useWebRTC from '../hooks/useWebRTC';
import useNetworkQuality from '../hooks/useNetworkQuality';
import useChunkedRecording from '../hooks/useChunkedRecording';
import { uploadChunk, completeRecording } from '../utils/chunkUploader';
import { getSessionUser } from '../utils/auth';

export default function RoomContent({ roomId, userName, deviceSettings }) {
  // Use our custom hooks
  const {
    isConnected,
    connectionStatus,
    reconnectAttempt,
    localStream,
    remoteStreams,
    screenStream,
    participants,
    isMuted,
    isVideoOff,
    isScreenSharing,
    peerConnectionRef,
    forceReconnect,
    toggleMute,
    toggleVideo,
    toggleScreenShare,
    setVideoQuality,
    // Chat related props
    messages,
    unreadCount,
    sendMessage,
    markMessagesAsRead,
    // Host related props
    isHost,
    roomSettings,
    hostCommands,
    removeParticipant,
    muteParticipant,
    disableParticipantVideo,
    startRecordingForAll,
    stopRecordingForAll,
    updateRoomSettings
  } = useWebRTC(roomId, userName, deviceSettings);

  // Network quality monitoring
  const { networkQuality = 'unknown', stats = {} } = useNetworkQuality(peerConnectionRef) || {};

  // Recording state
  const [highQualityStream, setHighQualityStream] = useState(null);
  const [uploadProgress, setUploadProgress] = useState({ uploaded: 0, total: 0 });
  const [showRecordingOptions, setShowRecordingOptions] = useState(false);
  const [recordingError, setRecordingError] = useState(null);
  
  // The user id is the verified Google id from the session when signed
  // in — that is what the server stores as Recording.userId. The random
  // local id below is only a fallback for sessions created before auth.
  const getUserId = useCallback(() => {
    if (typeof window === 'undefined') return '';
    const sessionUser = getSessionUser();
    if (sessionUser?.id) return sessionUser.id;
    let storedId = localStorage.getItem("userId");
    if (!storedId) {
      storedId = `user-${Math.random().toString(36).substring(2, 9)}`;
      localStorage.setItem("userId", storedId);
    }
    return storedId;
  }, []);
  
  const [userId, setUserId] = useState('');

  useEffect(() => {
    setUserId(getUserId());
  }, [getUserId]);
  
  // Prepare high-quality stream for recording
  const initHighQualityStream = useCallback(async () => {
    console.log('Preparing high quality stream');
    try {
      // Request high-quality stream for recording
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 },
          ...(deviceSettings?.videoInput ? { deviceId: { exact: deviceSettings.videoInput } } : {})
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000,
          ...(deviceSettings?.audioInput ? { deviceId: { exact: deviceSettings.audioInput } } : {})
        }
      });
      
      console.log('Successfully acquired high-quality stream');
      setHighQualityStream(stream);
      setShowRecordingOptions(true);
    } catch (error) {
      console.error('Failed to get high-quality stream:', error);
      // Fallback to using the regular stream for recording
      console.log('Falling back to regular stream for recording');
      setHighQualityStream(localStream);
      setShowRecordingOptions(true);
      setRecordingError("Could not get HD stream, using standard quality instead");
    }
  }, [localStream, deviceSettings]);
  
  // Handle chunk ready for upload
  const handleChunkReady = useCallback(async (chunk) => {
    console.log(`Chunk ${chunk.chunkIndex} ready for upload:`, chunk);
    
    // Update upload progress
    setUploadProgress(prev => ({
      ...prev,
      total: prev.total + 1
    }));
    
    try {
      // Upload the chunk
      await uploadChunk(
        chunk,
        roomId,
        userId,
        chunk.recordingId, // Use recordingId from the chunk metadata instead of closure
        userName
      );
      
      console.log(`Chunk ${chunk.chunkIndex} uploaded successfully`);
      
      // We emit a custom event to mark it as uploaded since we can't safely access the recording object in this closure
      const event = new CustomEvent('chunk-uploaded', { detail: { chunkId: chunk.id } });
      window.dispatchEvent(event);
      
      // Update upload progress
      setUploadProgress(prev => ({
        ...prev,
        uploaded: prev.uploaded + 1
      }));
    } catch (error) {
      console.error(`Failed to upload chunk ${chunk.chunkIndex}:`, error);
    }
  }, [roomId, userId, userName]);

  // Initialize recording with stream dependency
  const recording = useChunkedRecording(isScreenSharing && screenStream ? screenStream : (highQualityStream || null), {
    roomId,
    userId, 
    userName,
    chunkDuration: 10000, // 10 seconds per chunk
    onChunkReady: handleChunkReady,
    highQuality: true
  });

  // Listen for chunk-uploaded events to safely update the recording object
  useEffect(() => {
    if (!recording?.markChunkAsUploaded) return;
    
    const onChunkUploaded = (e) => {
      recording.markChunkAsUploaded(e.detail.chunkId);
    };
    
    window.addEventListener('chunk-uploaded', onChunkUploaded);
    return () => window.removeEventListener('chunk-uploaded', onChunkUploaded);
  }, [recording?.markChunkAsUploaded]);
  
  // Handle start recording button
  const handlePrepareRecording = useCallback(() => {
    console.log("Prepare recording clicked");
    initHighQualityStream();
  }, [initHighQualityStream]);
  
  // Start the actual recording
  const handleStartRecording = useCallback(() => {
    console.log("Start recording clicked");
    
    if (!highQualityStream && !screenStream) {
      console.error("No stream available for recording");
      setRecordingError("No stream available. Please try again.");
      return;
    }
    
    try {
      recording.startRecording();
      setShowRecordingOptions(false);
      console.log("Recording started successfully");
    } catch (error) {
      console.error("Error starting recording:", error);
      setRecordingError(`Recording failed to start: ${error.message}`);
    }
  }, [recording, highQualityStream, screenStream]);
  
  // Stop recording and finalize - wait for last chunk upload and compute duration from timestamps (C-B7)
  const handleStopRecording = useCallback(async () => {
    console.log("Stop recording clicked");
    
    try {
      const stopResult = await recording.stopRecording();
      const recId = recording.recordingId || stopResult?.recordingId;
      
      // Complete the recording on server
      if (recId) {
        const totalDuration = stopResult?.totalDuration || (
          recording.chunks && recording.chunks.length > 0
            ? Math.max(...recording.chunks.map(c => c.endTime)) - Math.min(...recording.chunks.map(c => c.startTime))
            : 0
        );
        const totalSize = stopResult?.totalSize || recording.recordingStats?.totalSize || 0;

        await completeRecording(
          recId,
          roomId,
          userId,
          totalDuration,
          totalSize
        );
        
        console.log('Recording completed and finalized on server with duration:', totalDuration);
      }
      
      // Reset upload progress
      setUploadProgress({ uploaded: 0, total: 0 });
    } catch (error) {
      console.error('Failed to stop recording:', error);
      setRecordingError(`Failed to stop recording: ${error.message}`);
    }
  }, [recording, roomId, userId]);

  // Local state to force video refresh
  const [videoKey, setVideoKey] = useState(0);

  // Effect to force video component refresh when video is toggled
  useEffect(() => {
    if (localStream) {
      setVideoKey(prev => prev + 1);
    }
  }, [isVideoOff, localStream]);

  // Add host notification state
  const [hostNotification, setHostNotification] = useState(null);
  
  // Watch for host commands and show notifications
  useEffect(() => {
    if (hostCommands.length > 0) {
      const latestCommand = hostCommands[hostCommands.length - 1];
      
      // Only show notification for commands with messages
      if (latestCommand.message) {
        setHostNotification({
          message: latestCommand.message,
          command: latestCommand.command,
          timestamp: latestCommand.timestamp
        });
        
        // Execute the command locally for recording
        if (latestCommand.command === 'start-recording' && !deviceSettings?.isProducer) {
          // Add a small delay to let state settle
          setTimeout(() => {
            initHighQualityStream().then(() => {
              // Wait a bit for stream to initialize then start
              setTimeout(() => {
                const btn = document.getElementById('hidden-start-recording-btn');
                if (btn) btn.click();
              }, 1500);
            });
          }, 500);
        } else if (latestCommand.command === 'stop-recording' && !deviceSettings?.isProducer) {
          handleStopRecording();
        }
        
        // Clear notification after 5 seconds
        const timer = setTimeout(() => {
          setHostNotification(null);
        }, 5000);
        
        return () => clearTimeout(timer);
      }
    }
  }, [hostCommands, initHighQualityStream, handleStopRecording, deviceSettings?.isProducer]);

  // Show loading state
  if (!isConnected) {
    return (
      <div className="flex-1 flex items-center justify-center h-full min-h-[60vh]">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-orange-500 mb-4"></div>
          <p className="text-gray-300 font-medium tracking-wide">{connectionStatus}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto flex-1 w-full flex flex-col relative z-10">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-white tracking-tight">Studio: <span className="text-orange-400 font-medium">{roomId}</span></h1>
      </div>
      
      {/* Connection status with network quality */}
      <ConnectionStatus 
        status={connectionStatus}
        reconnectAttempt={reconnectAttempt}
        onReconnect={forceReconnect}
        networkQuality={networkQuality}
        stats={stats}
      />

      {/* Host controls */}
      {isHost && (
        <HostControls
          roomId={roomId}
          participants={participants}
          isHost={isHost}
          onRemoveParticipant={removeParticipant}
          onMuteParticipant={muteParticipant}
          onDisableVideo={disableParticipantVideo}
          onStartRecordingForAll={startRecordingForAll}
          onStopRecordingForAll={stopRecordingForAll}
          sessionSettings={roomSettings}
          onUpdateSettings={updateRoomSettings}
        />
      )}
      
      {/* Host notification */}
      {hostNotification && (
        <div className="mb-4 p-3 bg-indigo-50 border border-indigo-100 rounded-md">
          <div className="flex items-center">
            <div className="mr-3">
              {hostNotification.command === 'kicked' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              )}
              {(hostNotification.command === 'mute' || hostNotification.command === 'video') && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-500" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2h-1V9a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              )}
              {hostNotification.command === 'start-recording' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500" viewBox="0 0 20 20" fill="currentColor">
                  <circle cx="10" cy="10" r="8" />
                </svg>
              )}
              {hostNotification.command === 'stop-recording' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                  <rect width="16" height="16" x="2" y="2" rx="2" />
                </svg>
              )}
            </div>
            <div>
              <p className="text-sm font-medium">Host: {hostNotification.message}</p>
            </div>
          </div>
        </div>
      )}

      {/* Video streams */}
      <VideoArea 
        localStream={localStream}
        remoteStreams={remoteStreams}
        userName={userName}
        participants={participants}
        socketId={socket.id}
        isVideoOff={isVideoOff}
        networkQuality={networkQuality}
        isHost={isHost}
        isProducer={deviceSettings?.isProducer}
      />
      
      {/* Media controls */}
      <Controls 
        isMuted={isMuted}
        isVideoOff={isVideoOff}
        isScreenSharing={isScreenSharing}
        isProducer={deviceSettings?.isProducer}
        onToggleMute={toggleMute}
        onToggleVideo={toggleVideo}
        onToggleScreenShare={toggleScreenShare}
      />
      
      {/* Recording controls */}
      {!deviceSettings?.isProducer && (
        <>
          <button 
            id="hidden-start-recording-btn" 
            style={{display: 'none'}} 
            onClick={handleStartRecording}
          />
          <RecordingControls
            isRecording={recording.isRecording}
            recordingTime={recording.recordingTime}
            formattedTime={recording.formattedTime}
            recordingStats={recording.recordingStats}
            onPrepareRecording={handlePrepareRecording}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
            uploadProgress={uploadProgress}
            showRecordingOptions={showRecordingOptions}
            setShowRecordingOptions={setShowRecordingOptions}
            allowRecording={isHost || roomSettings?.allowGuestRecording}
          />
        </>
      )}

      {/* Network quality indicator for poor connections */}
      {networkQuality === 'poor' && (
        <div className="mt-4 p-3 bg-yellow-50 border border-yellow-100 rounded-md">
          <h3 className="text-sm font-medium text-yellow-800">Connection Issue Detected</h3>
          <p className="text-xs text-yellow-700 mt-1">
            Your network connection appears to be slow. For a better experience:
          </p>
          <ul className="text-xs text-yellow-700 mt-1 list-disc ml-5">
            <li>Close other applications using your internet</li>
            <li>Move closer to your Wi-Fi router</li>
            <li>Consider using a wired connection</li>
          </ul>
        </div>
      )}
      
      {/* Chat component */}
      <Chat 
        messages={messages}
        unreadCount={unreadCount}
        sendMessage={sendMessage}
        markMessagesAsRead={markMessagesAsRead}
        userName={userName}
        isHost={isHost}
        hostOnlyChat={roomSettings?.hostOnlyChat}
      />
    </div>
  );
}

