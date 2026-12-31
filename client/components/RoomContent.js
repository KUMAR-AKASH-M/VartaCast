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
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';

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
  // Room recording is only 'recording' after a local recorder actually
  // started; 'starting' while acquiring media. Never optimistic — a failed
  // start must not show Stop All / Recording badge / success toast.
  const [roomRecordingState, setRoomRecordingState] = useState('idle');
  const isRoomRecording = roomRecordingState === 'recording';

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
  const [isDesktopRailOpen, setIsDesktopRailOpen] = useState(true);
  const [isMobileRailOpen, setIsMobileRailOpen] = useState(false);
  const [railTab, setRailTab] = useState('host');
  const [shareRefreshTick, setShareRefreshTick] = useState(0);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [recordAllConfirm, setRecordAllConfirm] = useState(null);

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
      setRecordingError(localStream
        ? "Could not get HD stream, using standard quality instead"
        : "Camera/microphone permission was not granted, so recording cannot start. Allow access for this site and try again.");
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

    const canRecordHere = !effectiveIsGuest || (Boolean(guestInviteToken) && roomSettings?.allowGuestRecording !== false);
    let notifyTimer = null;
    const notify = () => {
      if (!latestCommand.message) return;
      setHostNotification({
        message: latestCommand.message,
        command: latestCommand.command,
        timestamp: latestCommand.timestamp
      });
      notifyTimer = setTimeout(() => setHostNotification(null), 5000);
    };

    if (latestCommand.command === 'start-recording') {
      desiredRoomRecordingRef.current = true;
      setShowRecordingOptions(false);
      if (deviceSettings?.isProducer || !canRecordHere || isLocalRecordingRef.current) {
        // Room-level truth: others are recording (or we already are).
        setRoomRecordingState('recording');
        notify();
      } else if (!isStartingRecordingRef.current) {
        setRoomRecordingState('starting');
        initHighQualityStream({ openModal: false }).then((stream) => {
          if (!desiredRoomRecordingRef.current) return;
          const startedId = stream ? handleStartRecording(stream) : null;
          if (startedId || isLocalRecordingRef.current) {
            setRoomRecordingState('recording');
            notify();
          } else {
            // Roll back: no badge, no toast, error banner only.
            desiredRoomRecordingRef.current = false;
            setRoomRecordingState('idle');
            setRecordingError((prev) => prev || 'Recording could not start — check camera/microphone permission for this site and try again.');
          }
        });
      }
    } else if (latestCommand.command === 'stop-recording') {
      desiredRoomRecordingRef.current = false;
      setRoomRecordingState('idle');
      setShowRecordingOptions(false);
      notify();
      if (!deviceSettings?.isProducer) {
        handleStopRecording();
      }
    }

    return () => {
      if (notifyTimer) clearTimeout(notifyTimer);
    };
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

  const handleStartRoomRecording = async () => {
    if (roomRecordingState !== 'idle') return;
    desiredRoomRecordingRef.current = true;
    setShowRecordingOptions(false);
    setRoomRecordingState('starting');
    setRecordingError(null);

    // Start our own recorder first. Only a successful start flips the UI
    // to recording and tells everyone else to start; failure rolls back
    // to idle with just the error banner.
    let startedId = null;
    if (isLocalRecordingRef.current) {
      startedId = recording.recordingId || 'already-recording';
    } else {
      const stream = await initHighQualityStream({ openModal: false });
      if (!desiredRoomRecordingRef.current) {
        setRoomRecordingState('idle');
        return;
      }
      startedId = stream ? handleStartRecording(stream) : null;
    }

    if (!startedId) {
      desiredRoomRecordingRef.current = false;
      setRoomRecordingState('idle');
      setRecordingError((prev) => prev || 'Recording could not start — check camera/microphone permission for this site and try again.');
      return;
    }

    setRoomRecordingState('recording');
    startRecordingForAll();
    socket.emit('host-action', {
      roomId,
      action: 'start-recording-all'
    });
  };

  const handleStopRoomRecording = () => {
    desiredRoomRecordingRef.current = false;
    setShowRecordingOptions(false);
    setRoomRecordingState('idle');
    stopRecordingForAll();
    socket.emit('host-action', {
      roomId,
      action: 'stop-recording-all'
    });
    if (isLocalRecordingRef.current) {
      handleStopRecording();
    }
  };

  const openHostRail = (tab) => {
    setRailTab(tab);
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setIsDesktopRailOpen(true);
    } else {
      setIsMobileRailOpen(true);
    }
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
  const showHostRailUi = isHost && !effectiveIsGuest;
  const anyRoomRecording = isRoomRecording || recording.isRecording;

  const renderRailTabs = (onCloseClick) => (
    <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2 border-b border-white/10 shrink-0">
      <div className="flex items-center gap-1" role="tablist" aria-label="Studio panel tabs">
        {[
          { key: 'host', label: 'Host' },
          { key: 'participants', label: `People (${participants.length || 1})` },
          { key: 'share', label: 'Share' }
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={railTab === tab.key}
            onClick={() => setRailTab(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              railTab === tab.key
                ? 'bg-gray-800 text-white border border-orange-500/50'
                : 'text-gray-300 hover:text-white border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {onCloseClick && (
        <button
          type="button"
          onClick={onCloseClick}
          aria-label="Collapse studio panel"
          className="text-gray-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );

  const renderRailBody = () => (
    <div className="flex-1 overflow-y-auto p-3.5 pb-8 lg:pb-4 flex flex-col gap-4">
      {railTab === 'share' ? (
        <ShareInMeetingPanel
          roomId={roomId}
          isOpen={true}
          embedded={true}
          isRoomRecording={anyRoomRecording}
          refreshTrigger={shareRefreshTick}
          activeRecordingId={recording.recordingId}
          activeFormattedTime={recording.isRecording ? recording.formattedTime : null}
          copiedType={copiedType}
          onCopyId={() => handleCopy('id')}
          onCopyInvite={() => handleCopy('link')}
          localHasGuestInvite={localHasGuestInvite}
          guestInviteBusy={guestInviteBusy}
          guestInviteError={guestInviteError}
          onCreateGuestLink={handleCreateGuestLink}
          onRevokeGuestLink={handleRevokeGuestLink}
        />
      ) : (
        <HostControls
          roomId={roomId}
          participants={participants}
          isHost={isHost}
          isRoomRecording={anyRoomRecording}
          onRemoveParticipant={removeParticipant}
          onMuteParticipant={muteParticipant}
          onDisableVideo={disableParticipantVideo}
          sessionSettings={roomSettings}
          onUpdateSettings={updateRoomSettings}
          view={railTab === 'participants' ? 'participants' : 'host'}
        />
      )}
      <div className="mt-auto rounded-xl border border-white/10 bg-gray-900/70 p-3.5 space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-300">Session</h4>
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
            <span className="text-gray-300 block">Recording</span>
            <span className="font-medium text-white">
              {recording.isRecording ? `Active · ${recording.formattedTime}` : roomRecordingState === 'starting' ? 'Starting…' : 'Ready'}
            </span>
          </div>
          <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
            <span className="text-gray-300 block">In studio</span>
            <span className="font-medium text-white tabular-nums">{participants.length || 1}</span>
          </div>
          <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
            <span className="text-gray-300 block">Camera</span>
            <span className="font-medium text-white">{isVideoOff ? 'Off' : 'On'}</span>
          </div>
          <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
            <span className="text-gray-300 block">Microphone</span>
            <span className="font-medium text-white">{isMuted ? 'Muted' : 'Live'}</span>
          </div>
        </div>
        <p className="text-[11px] text-gray-300 leading-relaxed">
          Each participant records a local track; merge finished tracks from Post-Production after stopping.
        </p>
      </div>
    </div>
  );

  const recorderSlot = !deviceSettings?.isProducer ? (
    effectiveIsGuest ? (
      anyRoomRecording ? (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-950/70 border border-red-500/40 text-red-100 text-xs font-medium tabular-nums">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block" />
          <span>{recording.isRecording ? `Recording · ${recording.formattedTime}` : 'Recording active'}</span>
          {uploadProgress.total > 0 && (
            <span className="text-red-200/80">
              ({uploadProgress.uploaded}/{uploadProgress.total})
            </span>
          )}
        </div>
      ) : null
    ) : (
      <>
        {showHostRailUi && (
          <Button
            type="button"
            variant={anyRoomRecording ? 'destructive' : 'outline'}
            size="sm"
            disabled={roomRecordingState === 'starting'}
            onClick={() => setRecordAllConfirm(anyRoomRecording ? 'stop' : 'start')}
            className={
              anyRoomRecording
                ? 'h-9 font-semibold'
                : 'h-9 bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-100 font-semibold'
            }
          >
            {roomRecordingState === 'starting' ? (
              <span>Starting…</span>
            ) : anyRoomRecording ? (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                  <rect x="5" y="5" width="10" height="10" rx="1" />
                </svg>
                <span>Stop All</span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                <span>Record All</span>
              </>
            )}
          </Button>
        )}

        <RecordingControls
          compact={true}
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
      </>
    )
  ) : null;

  const mobileRecorderSlot = !deviceSettings?.isProducer ? (
    effectiveIsGuest ? (
      anyRoomRecording ? (
        <span className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-950/70 border border-red-500/40 text-red-100 text-[11px] font-medium tabular-nums">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse inline-block" />
          {recording.isRecording ? recording.formattedTime : 'Live'}
        </span>
      ) : null
    ) : showHostRailUi ? (
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant={anyRoomRecording ? 'destructive' : 'outline'}
          size="sm"
          disabled={roomRecordingState === 'starting'}
          onClick={() => setRecordAllConfirm(anyRoomRecording ? 'stop' : 'start')}
          aria-label={anyRoomRecording ? 'Stop recording for all' : 'Start recording for all'}
          className={
            anyRoomRecording
              ? 'h-9 px-2.5 text-xs font-semibold shrink-0'
              : 'h-9 px-2.5 text-xs bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-100 font-semibold shrink-0'
          }
        >
          {roomRecordingState === 'starting' ? (
            <span>…</span>
          ) : anyRoomRecording ? (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                <rect x="4" y="4" width="12" height="12" rx="2" />
              </svg>
              <span>Stop</span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
              <span>Rec</span>
            </>
          )}
        </Button>
        {recording.isRecording && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-100 bg-red-950/70 border border-red-500/40 rounded-lg px-1.5 py-1.5 tabular-nums shrink-0">
            {recording.formattedTime}
          </span>
        )}
      </div>
    ) : (
      recording.isRecording ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-100 bg-red-950/70 border border-red-500/40 rounded-lg px-2 py-1.5 tabular-nums shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse inline-block" />
          {recording.formattedTime}
        </span>
      ) : null
    )
  ) : null;

  const mobileMenuItems = (!deviceSettings?.isProducer && !effectiveIsGuest) ? [
    recording.isRecording
      ? {
          key: 'stop-my-track',
          label: 'Stop My Track',
          onSelect: handleStopRecording
        }
      : {
          key: 'start-my-track',
          label: 'Record My Track (1080p)',
          disabled: !(isHost || roomSettings?.allowGuestRecording),
          onSelect: handlePrepareRecording
        },
    ...(recording.isRecording && uploadProgress.total > 0
      ? [{
          key: 'chunk-status',
          label: `${uploadProgress.uploaded}/${uploadProgress.total} chunks uploaded`,
          disabled: true
        }]
      : [])
  ] : [];

  return (
    <div className="flex-1 w-full flex flex-col lg:flex-row h-[calc(100dvh-76px)] overflow-hidden relative z-10">
      {/* Main Stage Column (Video-First on both Desktop and Mobile) */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col px-3 pt-3 pb-3 lg:p-4 relative">
        {/* Compact single-row studio header */}
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {isEditingTitle ? (
              <form onSubmit={handleSaveTitle} className="flex items-center gap-2">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="Enter studio name..."
                  autoFocus
                  maxLength={80}
                  className="bg-gray-800 border border-white/20 text-white text-base font-bold px-3 py-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <Button type="submit" size="xs">Save</Button>
                <Button type="button" variant="outline" size="xs" onClick={() => setIsEditingTitle(false)}>Cancel</Button>
              </form>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">{displayTitle}</h1>
                {effectiveIsGuest && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-gray-800 border border-white/15 text-gray-200 font-medium shrink-0">
                    Guest
                  </span>
                )}
                {showHostRailUi && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(roomTitle || '');
                      setIsEditingTitle(true);
                    }}
                    title="Rename studio"
                    className="text-[11px] px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-gray-300 hover:text-white border border-white/10 transition-colors shrink-0"
                  >
                    Rename
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 bg-gray-900/80 border border-white/10 rounded-lg px-2.5 py-1">
              <span className="text-[11px] text-gray-300">ID:</span>
              <code className="text-[11px] font-semibold text-orange-400">{roomId}</code>
            </div>

            {!deviceSettings?.isProducer && (
              recording.isRecording ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-950/70 border border-red-500/40 text-red-100 text-[11px] font-semibold tabular-nums">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block" />
                  Local Recording Active · {recording.formattedTime}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-900/80 border border-white/10 text-gray-300 text-[11px] font-medium">
                  <span className="w-2 h-2 rounded-full bg-gray-500 inline-block" />
                  {(isHost || roomSettings?.allowGuestRecording) ? 'Local Recording Ready' : 'Local Recording Off'}
                </span>
              )
            )}

            <ConnectionStatus
              compact={true}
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
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!showHostRailUi && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleCopy('id')}
                className="h-8 bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-200"
              >
                {copiedType === 'id' ? 'ID Copied' : 'Copy ID'}
              </Button>
            )}

            {showHostRailUi && (
              <div className="hidden lg:flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openHostRail('share')}
                  className={`h-8 border-white/15 text-gray-100 ${
                    (isDesktopRailOpen && railTab === 'share')
                      ? 'bg-gray-800 border-orange-500/60'
                      : 'bg-gray-900 hover:bg-gray-800'
                  }`}
                >
                  Share
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsDesktopRailOpen(prev => !prev)}
                  aria-expanded={isDesktopRailOpen}
                  className="h-8 bg-gray-900 hover:bg-gray-800 border-white/15 text-gray-100"
                >
                  {isDesktopRailOpen ? 'Hide Panel' : 'Studio Panel'}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Dominant Video Stage — fills remaining height; banners overlay
            it instead of pushing the transport below the fold */}
        <div className="flex-1 min-h-0 relative flex items-center justify-center py-2 lg:py-3">
          <div className="absolute top-2 inset-x-1 sm:inset-x-3 z-30 space-y-2 pointer-events-none [&>*]:pointer-events-auto">
          {/* Join / media warnings */}
          {(joinTimedOut && !hasJoinedRoom) && (
            <div className="shadow-lg bg-amber-500/15 border border-amber-500/30 text-amber-100 rounded-xl px-3.5 py-2 text-xs ">
              Connection is taking longer than expected. Make sure the studio server is running and your sign-in session is active.
            </div>
          )}
          {mediaWarning && (
            <div className="shadow-lg bg-gray-800/80 border border-white/15 text-gray-200 rounded-xl px-3.5 py-2 text-xs ">
              {mediaWarning}
            </div>
          )}

          {/* Recording error banner surfaced prominently above the stage */}
          {(recordingError || recording.recordingError) && (
            <div
              role="alert"
              className="shadow-lg p-3 bg-amber-950/70 border border-amber-500/40 rounded-xl text-sm text-amber-200 flex items-center justify-between gap-3"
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

          {/* Host notification */}
          {hostNotification && (
            <div className="shadow-lg p-2.5 bg-gray-900/90 border border-white/20 rounded-xl text-gray-100 flex items-center gap-2.5">
              {hostNotification.command === 'start-recording' && (
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
              )}
              <p className="text-xs sm:text-sm font-medium text-gray-100">Host: {hostNotification.message}</p>
            </div>
          )}

          {/* Network quality indicator for poor connections */}
          {networkQuality === 'poor' && (
            <div className="shadow-lg p-2.5 bg-amber-950/70 border border-amber-500/30 rounded-xl text-xs text-amber-100/90">
              Connection appears slow — close unused apps or move closer to Wi-Fi for smoother preview.
            </div>
          )}

          </div>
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
            onInvite={showHostRailUi ? () => openHostRail('share') : null}
          />
        </div>

        {/* Mobile-only compact Host Controls / Share launcher (above transport so transport stays pinned) */}
        {showHostRailUi && (
          <div className="mt-2 flex lg:hidden shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openHostRail('host')}
              className="flex-1 h-10 bg-gray-900/90 border-white/15 text-gray-100"
            >
              Host Controls
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openHostRail('share')}
              className="flex-1 h-10 bg-gray-900/90 border-white/15 text-gray-100"
            >
              Share &amp; Invite
            </Button>
          </div>
        )}
        {/* Unified Bottom Transport Bar — pinned to viewport bottom */}
        <div className="mt-2 shrink-0 sticky bottom-0 z-20">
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
            recorderSlot={recorderSlot}
            mobileRecorderSlot={mobileRecorderSlot}
            mobileMenuItems={mobileMenuItems}
          />
        </div>

      </div>

      {/* Desktop Collapsible Right Rail (Host Only) */}
      {showHostRailUi && isDesktopRailOpen && (
        <aside
          aria-label="Studio controls rail"
          className="hidden lg:flex lg:w-80 xl:w-[360px] shrink-0 border-l border-white/10 bg-gray-950/75 backdrop-blur-md flex-col h-full min-h-0"
        >
          {renderRailTabs(() => setIsDesktopRailOpen(false))}
          {renderRailBody()}
        </aside>
      )}

      {/* Mobile Host / People / Share Bottom Sheet (Host Only) */}
      {showHostRailUi && (
        <Sheet open={isMobileRailOpen} onOpenChange={setIsMobileRailOpen}>
          <SheetContent
            side="bottom"
            className="lg:hidden bg-gray-950 border-white/15 text-white p-0 max-h-[85vh] flex flex-col rounded-t-2xl"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Studio Controls</SheetTitle>
              <SheetDescription>Manage studio settings, participants, and share links.</SheetDescription>
            </SheetHeader>
            {renderRailTabs(() => setIsMobileRailOpen(false))}
            {renderRailBody()}
          </SheetContent>
        </Sheet>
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

      {/* In-app confirm dialog for Start / Stop Recording for All */}
      <Dialog open={Boolean(recordAllConfirm)} onOpenChange={(open) => { if (!open) setRecordAllConfirm(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {recordAllConfirm === 'stop' ? 'Stop recording for all?' : 'Start recording for all?'}
            </DialogTitle>
            <DialogDescription>
              {recordAllConfirm === 'stop'
                ? 'This stops active local recording for every participant and begins final upload and merging.'
                : 'This starts synced local 1080p recording on every participant’s device.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRecordAllConfirm(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const action = recordAllConfirm;
                setRecordAllConfirm(null);
                if (action === 'stop') {
                  handleStopRoomRecording();
                } else {
                  handleStartRoomRecording();
                }
              }}
            >
              {recordAllConfirm === 'stop' ? 'Stop Recording' : 'Start Recording'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
