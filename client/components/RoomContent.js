"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import socket from '../utils/socket';
import Controls from './Controls';
import ConnectionStatus from './ConnectionStatus';
import VideoArea from './VideoArea';
import Chat from './Chat';
import HostControls from './HostControls';
import RecordingControls from './RecordingControls';
import ShareInMeetingPanel from './ShareInMeetingPanel';
import useWebRTC from '../hooks/useWebRTC';
import useNetworkQuality from '../hooks/useNetworkQuality';
import useChunkedRecording from '../hooks/useChunkedRecording';
import { registerRecordingStart, uploadChunk, completeRecording } from '../utils/chunkUploader';
import { apiFetch, getSessionUser } from '../utils/auth';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function RoomContent({ roomId, userName, deviceSettings, guestInviteToken = null, isGuest: isGuestProp = false }) {
  const router = useRouter();
  const {
    isConnected,
    hasJoinedRoom,
    connectionStatus,
    joinTimedOut,
    joinError,
    mediaWarning,
    reconnectAttempt,
    localStream,
    remoteStreams,
    screenStream,
    participants,
    roomTitle,
    isMuted,
    isVideoOff,
    isScreenSharing,
    peerConnectionRef,
    forceReconnect,
    leaveRoom,
    updateRoomTitle,
    toggleMute,
    toggleVideo,
    toggleScreenShare,
    messages,
    unreadCount,
    sendMessage,
    markMessagesAsRead,
    isHost,
    isGuest,
    hasGuestInvite,
    roomSettings,
    hostCommands,
    removeParticipant,
    muteParticipant,
    disableParticipantVideo,
    startRecordingForAll,
    stopRecordingForAll,
    updateRoomSettings
  } = useWebRTC(roomId, userName, deviceSettings, guestInviteToken);

  const effectiveIsGuest = Boolean(isGuestProp || isGuest);

  const { networkQuality = 'unknown', stats = {} } = useNetworkQuality(peerConnectionRef) || {};

  // Recording state
  const [highQualityStream, setHighQualityStream] = useState(null);
  const [uploadProgress, setUploadProgress] = useState({ uploaded: 0, total: 0 });
  const [showRecordingOptions, setShowRecordingOptions] = useState(false);
  const [recordingError, setRecordingError] = useState(null);
  const [isRoomRecording, setIsRoomRecording] = useState(false);

  // Refs to guard double-start, dedupe host commands, and prevent double-complete
  const lastHandledCommandKeyRef = useRef(null);
  const desiredRoomRecordingRef = useRef(false);
  const isStartingRecordingRef = useRef(false);
  const completedRecordingIdsRef = useRef(new Set());
  const isLocalRecordingRef = useRef(false);

  // Room UI state
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [copiedType, setCopiedType] = useState(null);
  const [guestInviteBusy, setGuestInviteBusy] = useState(false);
  const [guestInviteError, setGuestInviteError] = useState('');
  const [localHasGuestInvite, setLocalHasGuestInvite] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [isSharePanelOpen, setIsSharePanelOpen] = useState(false);
  const [shareRefreshTick, setShareRefreshTick] = useState(0);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  useEffect(() => {
    setLocalHasGuestInvite(Boolean(hasGuestInvite));
  }, [hasGuestInvite]);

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

  const initHighQualityStream = useCallback(async ({ openModal = true } = {}) => {
    console.log('Preparing high quality stream');
    try {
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
      if (openModal) {
        setShowRecordingOptions(true);
      }
      return stream;
    } catch (error) {
      console.error('Failed to get high-quality stream:', error);
      console.log('Falling back to regular stream for recording');
      if (localStream) {
        setHighQualityStream(localStream);
      }
      if (openModal) {
        setShowRecordingOptions(true);
      }
      setRecordingError("Could not get HD stream, using standard quality instead");
      return localStream || null;
    }
  }, [localStream, deviceSettings]);

  const handleChunkReady = useCallback(async (chunk) => {
    console.log(`Chunk ${chunk.chunkIndex} ready for upload:`, chunk);
    setUploadProgress(prev => ({ ...prev, total: prev.total + 1 }));

    try {
      await uploadChunk(
        chunk,
        roomId,
        userId,
        chunk.recordingId,
        userName,
        effectiveIsGuest ? guestInviteToken : null
      );
      console.log(`Chunk ${chunk.chunkIndex} uploaded successfully`);
      window.dispatchEvent(new CustomEvent('chunk-uploaded', { detail: { chunkId: chunk.id } }));
      setUploadProgress(prev => ({ ...prev, uploaded: prev.uploaded + 1 }));
    } catch (error) {
      console.error(`Failed to upload chunk ${chunk.chunkIndex}:`, error);
      throw error;
    }
  }, [roomId, userId, userName, effectiveIsGuest, guestInviteToken]);

  const recording = useChunkedRecording(
    isScreenSharing && screenStream ? screenStream : (highQualityStream || null),
    {
      roomId,
      userId,
      userName,
      chunkDuration: 10000,
      onChunkReady: handleChunkReady,
      highQuality: true
    }
  );

  useEffect(() => {
    if (!recording?.markChunkAsUploaded) return;
    const onChunkUploaded = (e) => {
      recording.markChunkAsUploaded(e.detail.chunkId);
    };
    window.addEventListener('chunk-uploaded', onChunkUploaded);
    return () => window.removeEventListener('chunk-uploaded', onChunkUploaded);
  }, [recording?.markChunkAsUploaded]);

  useEffect(() => {
    isLocalRecordingRef.current = Boolean(recording.isRecording);
  }, [recording.isRecording]);

  const handlePrepareRecording = useCallback(() => {
    if (recording.isRecording || isStartingRecordingRef.current) return;
    initHighQualityStream({ openModal: true });
  }, [initHighQualityStream, recording.isRecording]);

  const handleStartRecording = useCallback((overrideStream = null) => {
    if (isLocalRecordingRef.current || isStartingRecordingRef.current) {
      return null;
    }
    const streamToRecord = overrideStream && overrideStream.getTracks
      ? overrideStream
      : (isScreenSharing && screenStream ? screenStream : (highQualityStream || localStream));
    if (!streamToRecord) {
      setRecordingError("No camera or microphone stream available for recording. Check your device permissions and try again.");
      return null;
    }
    isStartingRecordingRef.current = true;
    try {
      setRecordingError(null);
      const startedId = recording.startRecording(streamToRecord);
      if (startedId) {
        isLocalRecordingRef.current = true;
        setShowRecordingOptions(false);
        registerRecordingStart(
          startedId,
          roomId,
          userName,
          Date.now(),
          effectiveIsGuest ? guestInviteToken : null
        )
          .then(() => setShareRefreshTick(t => t + 1))
          .catch((err) => console.warn('Could not pre-register recording start:', err));
        return startedId;
      }
      setRecordingError("Recording could not start in this browser. Check microphone/camera permissions and try again.");
      return null;
    } catch (error) {
      console.error("Error starting recording:", error);
      setRecordingError(`Recording failed to start: ${error.message}`);
      return null;
    } finally {
      isStartingRecordingRef.current = false;
    }
  }, [recording, isScreenSharing, screenStream, highQualityStream, localStream, roomId, userName, effectiveIsGuest, guestInviteToken]);

  const handleStopRecording = useCallback(async () => {
    // Modal is start/configure-only — never leave or open it when stopping
    setShowRecordingOptions(false);
    try {
      const stopResult = await recording.stopRecording();
      isLocalRecordingRef.current = false;
      const recId = stopResult?.recordingId || recording.recordingId;

      if (recId && !completedRecordingIdsRef.current.has(recId) && (stopResult?.chunkCount > 0 || recording.chunks?.length > 0)) {
        completedRecordingIdsRef.current.add(recId);
        const totalDuration = stopResult?.totalDuration || (
          recording.chunks && recording.chunks.length > 0
            ? Math.max(...recording.chunks.map(c => c.endTime)) - Math.min(...recording.chunks.map(c => c.startTime))
            : 0
        );
        const totalSize = stopResult?.totalSize || recording.recordingStats?.totalSize || 0;

        await completeRecording(recId, roomId, userId, totalDuration, totalSize, {
          guestInviteToken: effectiveIsGuest ? guestInviteToken : null,
          userName
        });
        console.log('Recording completed and finalized on server with duration:', totalDuration);
        setShareRefreshTick(t => t + 1);
      }

      setUploadProgress({ uploaded: 0, total: 0 });
    } catch (error) {
      console.error('Failed to stop recording:', error);
      setRecordingError(`Failed to stop recording: ${error.message}`);
    }
  }, [recording, roomId, userId, effectiveIsGuest, guestInviteToken, userName]);

  const handleCreateGuestLink = async () => {
    setGuestInviteBusy(true);
    setGuestInviteError('');
    try {
      const response = await apiFetch(`/api/room/${roomId}/guest-invite`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.inviteToken) {
        throw new Error(data.message || 'Failed to create guest link');
      }
      setLocalHasGuestInvite(true);
      const guestUrl = `${window.location.origin}/room/${roomId}?invite=${encodeURIComponent(data.inviteToken)}`;
      await navigator.clipboard.writeText(guestUrl).catch(() => {});
      setCopiedType('guest');
      setTimeout(() => setCopiedType(null), 2000);
    } catch (err) {
      console.error('Error creating guest invite link:', err);
      setGuestInviteError(err.message);
    } finally {
      setGuestInviteBusy(false);
    }
  };

  const handleRevokeGuestLink = async () => {
    setGuestInviteBusy(true);
    setGuestInviteError('');
    try {
      const response = await apiFetch(`/api/room/${roomId}/guest-invite`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to revoke guest link');
      }
      setLocalHasGuestInvite(false);
      setCopiedType(null);
    } catch (err) {
      console.error('Error revoking guest invite link:', err);
      setGuestInviteError(err.message);
    } finally {
      setGuestInviteBusy(false);
    }
  };

  const [hostNotification, setHostNotification] = useState(null);

  useEffect(() => {
    if (hostCommands.length === 0) return;
    const latestCommand = hostCommands[hostCommands.length - 1];
    const commandKey = `${latestCommand.timestamp}:${latestCommand.command}`;
    if (lastHandledCommandKeyRef.current === commandKey) {
      return;
    }
    lastHandledCommandKeyRef.current = commandKey;

    if (latestCommand.command === 'start-recording') {
      desiredRoomRecordingRef.current = true;
      setIsRoomRecording(true);
      setShowRecordingOptions(false);
    } else if (latestCommand.command === 'stop-recording') {
      desiredRoomRecordingRef.current = false;
      setIsRoomRecording(false);
      setShowRecordingOptions(false);
    }

    if (latestCommand.message) {
      setHostNotification({
        message: latestCommand.message,
        command: latestCommand.command,
        timestamp: latestCommand.timestamp
      });
    }

    const canRecordHere = !effectiveIsGuest || (Boolean(guestInviteToken) && roomSettings?.allowGuestRecording !== false);
    if (
      latestCommand.command === 'start-recording' &&
      !deviceSettings?.isProducer &&
      canRecordHere &&
      !isLocalRecordingRef.current &&
      !isStartingRecordingRef.current
    ) {
      initHighQualityStream({ openModal: false }).then((stream) => {
        if (!desiredRoomRecordingRef.current || isLocalRecordingRef.current || isStartingRecordingRef.current) {
          return;
        }
        if (stream) {
          handleStartRecording(stream);
        }
      });
    } else if (latestCommand.command === 'stop-recording' && !deviceSettings?.isProducer) {
      handleStopRecording();
    }

    if (latestCommand.message) {
      const timer = setTimeout(() => {
        setHostNotification(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [hostCommands, initHighQualityStream, handleStartRecording, handleStopRecording, deviceSettings?.isProducer, effectiveIsGuest, guestInviteToken, roomSettings?.allowGuestRecording]);

  const handleCopy = async (type) => {
    const text = type === 'link'
      ? `${window.location.origin}/room/${roomId}`
      : roomId;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch (e) {
      console.error('Failed to copy:', e);
    }
  };

  const handleLeaveStudio = () => {
    setShowLeaveConfirm(true);
  };

  const confirmLeaveStudio = () => {
    setShowLeaveConfirm(false);
    if (recording.isRecording) {
      handleStopRecording();
    }
    leaveRoom();
    router.push('/');
  };

  const handleStartRoomRecording = () => {
    if (isRoomRecording) return;
    desiredRoomRecordingRef.current = true;
    setShowRecordingOptions(false);
    setIsRoomRecording(true);
    startRecordingForAll();
  };

  const handleStopRoomRecording = () => {
    desiredRoomRecordingRef.current = false;
    setShowRecordingOptions(false);
    setIsRoomRecording(false);
    stopRecordingForAll();
  };

  const handleSaveTitle = (e) => {
    e.preventDefault();
    updateRoomTitle(titleDraft);
    setIsEditingTitle(false);
  };

  if (!isConnected) {
    return (
      <div className="flex-1 flex items-center justify-center h-full min-h-[60vh] p-4">
        <div className="max-w-md w-full bg-gray-900/90 border border-white/15 rounded-2xl p-6 text-center shadow-2xl">
          {!joinError ? (
            <div className="inline-block animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-orange-500 mb-4" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 flex items-center justify-center mx-auto mb-4 font-bold">
              !
            </div>
          )}
          <h2 className="text-lg font-semibold text-white mb-1">
            {joinError ? 'Unable to Enter Studio' : 'Entering Studio...'}
          </h2>
          <p className="text-gray-300 text-sm mb-5">{connectionStatus}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={forceReconnect}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-sm font-medium transition-colors"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 text-sm font-medium border border-white/15 transition-colors"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const displayTitle = roomTitle || 'Live Studio';

  return (
    <div className="p-3 md:px-8 md:py-4 max-w-7xl mx-auto flex-1 w-full flex flex-col relative z-10">
      {/* Studio Header with friendly name, host rename, and copyable ID / invite */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-3">
          {isEditingTitle ? (
            <form onSubmit={handleSaveTitle} className="flex items-center gap-2">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="Enter studio name..."
                autoFocus
                maxLength={80}
                className="bg-gray-800 border border-white/20 text-white text-lg font-bold px-3 py-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="submit"
                className="px-3 py-1 bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold rounded-lg"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setIsEditingTitle(false)}
                className="px-3 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg border border-white/15"
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white tracking-tight">{displayTitle}</h1>
              {effectiveIsGuest && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 font-medium">
                  Guest
                </span>
              )}
              {isHost && !effectiveIsGuest && (
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(roomTitle || '');
                    setIsEditingTitle(true);
                  }}
                  title="Rename studio"
                  className="text-xs px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-gray-300 hover:text-white border border-white/10 transition-colors"
                >
                  Rename
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 bg-gray-900/80 border border-white/15 rounded-xl px-3 py-1.5">
            <span className="text-xs text-gray-400">Studio ID:</span>
            <code className="text-xs font-semibold text-orange-400">{roomId}</code>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy('id')}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-800 hover:bg-gray-700 text-gray-100 border border-white/15 transition-colors"
          >
            {copiedType === 'id' ? 'ID Copied!' : 'Copy Studio ID'}
          </button>
          <button
            type="button"
            onClick={() => handleCopy('link')}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-orange-500/20 hover:bg-orange-500/30 text-orange-200 border border-orange-500/30 transition-colors"
          >
            {copiedType === 'link' ? 'Invite Link Copied!' : 'Copy Invite Link'}
          </button>
          {isHost && !effectiveIsGuest && (
            <>
              <button
                type="button"
                onClick={handleCreateGuestLink}
                disabled={guestInviteBusy}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 transition-colors disabled:opacity-50"
              >
                {copiedType === 'guest' ? 'Guest link copied!' : 'Guest link'}
              </button>
              <button
                type="button"
                onClick={() => setIsSharePanelOpen(prev => !prev)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  isSharePanelOpen
                    ? 'bg-orange-500 text-white border-orange-400'
                    : 'bg-gray-800 hover:bg-gray-700 text-gray-100 border-white/15'
                }`}
              >
                Share recording
              </button>
              {localHasGuestInvite && (
                <button
                  type="button"
                  onClick={handleRevokeGuestLink}
                  disabled={guestInviteBusy}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/15 hover:bg-red-500/25 text-red-200 border border-red-400/30 transition-colors disabled:opacity-50"
                >
                  Revoke guest link
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {guestInviteError && (
        <p className="text-xs text-red-300 mb-2">{guestInviteError}</p>
      )}

      {/* Connection status with network quality + media fallback info */}
      <ConnectionStatus
        status={connectionStatus}
        hasJoinedRoom={hasJoinedRoom}
        joinTimedOut={joinTimedOut}
        joinError={joinError}
        mediaWarning={mediaWarning}
        reconnectAttempt={reconnectAttempt}
        onReconnect={forceReconnect}
        networkQuality={networkQuality}
        stats={stats}
      />

      {/* Host-only in-meeting share recording panel */}
      {isHost && !effectiveIsGuest && (
        <ShareInMeetingPanel
          roomId={roomId}
          isOpen={isSharePanelOpen}
          onClose={() => setIsSharePanelOpen(false)}
          isRoomRecording={isRoomRecording || recording.isRecording}
          refreshTrigger={shareRefreshTick}
        />
      )}

      {/* Recording error banner surfaced prominently above the stage */}
      {(recordingError || recording.recordingError) && (
        <div
          role="alert"
          className="mb-3 p-3 bg-amber-950/70 border border-amber-500/40 rounded-xl text-sm text-amber-200 flex items-center justify-between gap-3"
        >
          <span>{recordingError || recording.recordingError}</span>
          <button
            type="button"
            onClick={() => setRecordingError(null)}
            className="text-xs text-amber-300 hover:text-amber-100 shrink-0 px-2 py-1 rounded border border-amber-500/30"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Host controls */}
      {isHost && !effectiveIsGuest && (
        <HostControls
          roomId={roomId}
          participants={participants}
          isHost={isHost}
          isRoomRecording={isRoomRecording || recording.isRecording}
          onRemoveParticipant={removeParticipant}
          onMuteParticipant={muteParticipant}
          onDisableVideo={disableParticipantVideo}
          onStartRecordingForAll={handleStartRoomRecording}
          onStopRecordingForAll={handleStopRoomRecording}
          sessionSettings={roomSettings}
          onUpdateSettings={updateRoomSettings}
        />
      )}

      {/* Host notification */}
      {hostNotification && (
        <div className="mb-4 p-3 bg-indigo-950/90 border border-indigo-400/40 rounded-xl text-indigo-100">
          <div className="flex items-center">
            <div className="mr-3">
              {hostNotification.command === 'kicked' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              )}
              {(hostNotification.command === 'mute' || hostNotification.command === 'video') && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-300" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2h-1V9a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              )}
              {hostNotification.command === 'start-recording' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <circle cx="10" cy="10" r="8" />
                </svg>
              )}
              {hostNotification.command === 'stop-recording' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-300" viewBox="0 0 20 20" fill="currentColor">
                  <rect width="16" height="16" x="2" y="2" rx="2" />
                </svg>
              )}
            </div>
            <p className="text-sm font-medium text-indigo-100">Host: {hostNotification.message}</p>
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
        isMuted={isMuted}
        isVideoOff={isVideoOff}
        networkQuality={networkQuality}
        isHost={isHost}
        isProducer={deviceSettings?.isProducer}
      />

      {/* Media, chat & leave controls */}
      <Controls
        isMuted={isMuted}
        isVideoOff={isVideoOff}
        isScreenSharing={isScreenSharing}
        isProducer={deviceSettings?.isProducer}
        isChatOpen={isChatOpen}
        unreadCount={unreadCount}
        onToggleMute={toggleMute}
        onToggleVideo={toggleVideo}
        onToggleScreenShare={toggleScreenShare}
        onToggleChat={() => {
          const next = !isChatOpen;
          setIsChatOpen(next);
          if (next) markMessagesAsRead();
        }}
        onLeaveStudio={handleLeaveStudio}
      />

      {/* Recording indicator for guests (no host controls) */}
      {!deviceSettings?.isProducer && effectiveIsGuest && (recording.isRecording || isRoomRecording) && (
        <div className="mt-4 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-100 w-fit">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse inline-block" />
          <span className="text-sm font-medium tabular-nums">
            {recording.isRecording ? `Recording your track · ${recording.formattedTime}` : 'Recording active'}
          </span>
          {uploadProgress.total > 0 && (
            <span className="text-xs text-red-200/80">
              ({uploadProgress.uploaded}/{uploadProgress.total} uploaded)
            </span>
          )}
        </div>
      )}

      {/* Recording controls (signed-in participants; guests record automatically on host start) */}
      {!deviceSettings?.isProducer && !effectiveIsGuest && (
        <RecordingControls
          isRecording={recording.isRecording}
          recordingTime={recording.recordingTime}
          formattedTime={recording.formattedTime}
          recordingStats={recording.recordingStats}
          recordingError={recordingError || recording.recordingError}
          onPrepareRecording={handlePrepareRecording}
          onStartRecording={() => handleStartRecording()}
          onStopRecording={handleStopRecording}
          uploadProgress={uploadProgress}
          showRecordingOptions={showRecordingOptions}
          setShowRecordingOptions={setShowRecordingOptions}
          allowRecording={isHost || roomSettings?.allowGuestRecording}
        />
      )}

      {/* Network quality indicator for poor connections */}
      {networkQuality === 'poor' && (
        <div className="mt-4 p-3 bg-amber-950/70 border border-amber-500/30 rounded-xl">
          <h3 className="text-sm font-medium text-amber-200">Connection Issue Detected</h3>
          <p className="text-xs text-amber-100/80 mt-1">
            Your network connection appears to be slow. For a better experience:
          </p>
          <ul className="text-xs text-amber-100/80 mt-1 list-disc ml-5">
            <li>Close other applications using your internet</li>
            <li>Move closer to your Wi-Fi router</li>
            <li>Consider using a wired connection</li>
          </ul>
        </div>
      )}

      {/* Chat panel */}
      <Chat
        messages={messages}
        unreadCount={unreadCount}
        sendMessage={sendMessage}
        markMessagesAsRead={markMessagesAsRead}
        userName={userName}
        isHost={isHost}
        hostOnlyChat={roomSettings?.hostOnlyChat}
        isOpen={isChatOpen}
        onToggle={(next) => setIsChatOpen(next)}
      />

      {/* In-app leave studio confirmation dialog */}
      <Dialog open={showLeaveConfirm} onOpenChange={setShowLeaveConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {recording.isRecording || isRoomRecording ? 'Leave while recording?' : 'Leave studio?'}
            </DialogTitle>
            <DialogDescription>
              {recording.isRecording || isRoomRecording
                ? 'A recording is still active. Leaving now will stop recording and exit the studio.'
                : 'You can rejoin this studio later using the same invite link or Studio ID.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowLeaveConfirm(false)}
            >
              Stay in Studio
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmLeaveStudio}
            >
              {recording.isRecording || isRoomRecording ? 'Stop & Leave' : 'Leave Studio'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
