"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import socket from '../utils/socket';
import Controls from './Controls';
import VideoArea from './VideoArea';
import Chat from './Chat';
import HostControls from './HostControls';
import RecordingControls from './RecordingControls';
import ShareInMeetingPanel from './ShareInMeetingPanel';
import HeaderProfile from './HeaderProfile';
import { Copy, Check, PanelRight, UserPlus } from 'lucide-react';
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
  const [dismissedBanner, setDismissedBanner] = useState(null);
  // Room recording is only 'recording' after a local recorder actually
  // started; 'starting' while acquiring media. Never optimistic — a failed
  // start must not show Stop All / Recording badge / success toast.
  const [roomRecordingState, setRoomRecordingState] = useState('idle');
  const isRoomRecording = roomRecordingState === 'recording';
  const [roomElapsedSec, setRoomElapsedSec] = useState(0);
  const roomStartedAtRef = useRef(null);
  const railInitRef = useRef(false);

  // Single ON AIR timer (header pill only)
  useEffect(() => {
    if (roomRecordingState === 'recording') {
      if (!roomStartedAtRef.current) roomStartedAtRef.current = Date.now();
      const tick = () => setRoomElapsedSec(Math.floor((Date.now() - roomStartedAtRef.current) / 1000));
      tick();
      const id = setInterval(tick, 1000);
      return () => clearInterval(id);
    }
    if (roomRecordingState === 'idle') {
      roomStartedAtRef.current = null;
      setRoomElapsedSec(0);
    }
    return undefined;
  }, [roomRecordingState]);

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
  const [railTab, setRailTab] = useState('people');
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
      setShowRecordingOptions(false);
      notify();
      if (!deviceSettings?.isProducer && isLocalRecordingRef.current) {
        setRoomRecordingState('saving');
        Promise.resolve(handleStopRecording()).finally(() => setRoomRecordingState('idle'));
      } else {
        setRoomRecordingState('idle');
        if (!deviceSettings?.isProducer) handleStopRecording();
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

  const handleStopRoomRecording = async () => {
    desiredRoomRecordingRef.current = false;
    setShowRecordingOptions(false);
    stopRecordingForAll();
    socket.emit('host-action', {
      roomId,
      action: 'stop-recording-all'
    });
    if (isLocalRecordingRef.current) {
      setRoomRecordingState('saving');
      try {
        await handleStopRecording();
      } finally {
        setRoomRecordingState('idle');
      }
    } else {
      setRoomRecordingState('idle');
    }
  };

  const openHostRail = (tab) => {
    setRailTab(tab);
    if (tab === 'chat') markMessagesAsRead();
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setIsDesktopRailOpen(true);
    } else {
      setIsMobileRailOpen(true);
    }
  };

  const toggleInspector = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setIsDesktopRailOpen(prev => !prev);
    } else {
      setIsMobileRailOpen(prev => !prev);
    }
  };

  const chatVisible = railTab === 'chat' && (isDesktopRailOpen || isMobileRailOpen);
  const toggleChat = () => {
    if (chatVisible) {
      setIsDesktopRailOpen(false);
      setIsMobileRailOpen(false);
    } else {
      openHostRail('chat');
    }
  };

  // Rail defaults: open for host pre-record, closed for guests (once known)
  useEffect(() => {
    if (hasJoinedRoom && !railInitRef.current) {
      railInitRef.current = true;
      if (!(isHost && !effectiveIsGuest)) setIsDesktopRailOpen(false);
    }
  }, [hasJoinedRoom, isHost, effectiveIsGuest]);

  useEffect(() => {
    setIsChatOpen(chatVisible);
    if (chatVisible) markMessagesAsRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatVisible]);

  const handleSaveTitle = (e) => {
    e.preventDefault();
    updateRoomTitle(titleDraft);
    setIsEditingTitle(false);
  };

  if (!isConnected) {
    return (
      <div className="booth flex-1 flex items-center justify-center min-h-[100dvh] p-4">
        <div className="max-w-md w-full bg-[#171614] border border-[#2D2A26] rounded-xl p-6 text-center">
          {!joinError ? (
            <div className="inline-block animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#F5F2EB] mb-4" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#3A1D18] border border-[#E0523B]/50 text-[#E0523B] flex items-center justify-center mx-auto mb-4 font-bold">
              !
            </div>
          )}
          <h2 className="text-lg font-semibold text-[#F5F2EB] mb-1">
            {joinError ? 'Unable to Enter Studio' : 'Entering Studio…'}
          </h2>
          <p className="text-[#A6A096] text-sm mb-5">{connectionStatus}</p>
          <div className="flex justify-center gap-3">
            <button type="button" onClick={forceReconnect} className="booth-pill h-10 px-4">Retry Connection</button>
            <button type="button" onClick={() => router.push('/')} className="booth-pill h-10 px-4">Back to Home</button>
          </div>
        </div>
      </div>
    );
  }

  const displayTitle = roomTitle || 'Live Studio';
  const showHostRailUi = isHost && !effectiveIsGuest;
  const anyRoomRecording = isRoomRecording || recording.isRecording;

  const formatElapsed = (sec) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${String(h).padStart(2, '0')}:${mm}:${ss}` : `00:${mm}:${ss}`;
  };
  const onAirTime = recording.isRecording ? recording.formattedTime : formatElapsed(roomElapsedSec);
  const recError = (recordingError || recording.recordingError) && roomRecordingState === 'idle' && !recording.isRecording;

  const statusPill = (
    <span
      className={`booth-status ${roomRecordingState === 'recording' || recording.isRecording ? 'onair' : roomRecordingState === 'starting' ? 'arming' : roomRecordingState === 'saving' ? 'saving' : recError ? 'error' : ''}`}
      role="status"
      aria-label={
        anyRoomRecording ? `On air, recording ${onAirTime}`
          : roomRecordingState === 'starting' ? 'Arming recording'
          : roomRecordingState === 'saving' ? 'Saving tracks'
          : recError ? 'Recording error'
          : 'Standby, not recording'
      }
    >
      <span className="dot" aria-hidden="true" />
      {anyRoomRecording ? (
        <>ON AIR <span aria-hidden="true" className="opacity-60">·</span> <span className="tabular-nums">{onAirTime}</span></>
      ) : roomRecordingState === 'starting' ? (
        'ARMING'
      ) : roomRecordingState === 'saving' ? (
        <>SAVING TRACKS <span aria-hidden="true" className="opacity-60">·</span> <span className="tabular-nums">{onAirTime}</span></>
      ) : recError ? (
        '! REC ERROR'
      ) : (
        'STANDBY'
      )}
    </span>
  );

  const connHealthy = hasJoinedRoom && !joinError && !joinTimedOut;
  // Labelled connection pill (not a bare dot); hidden beside REC ERROR when
  // the connection itself is healthy so error state is not contradicted.
  const connDot = (recError && connHealthy) ? null : (
    <button
      type="button"
      onClick={connHealthy ? undefined : forceReconnect}
      title={connHealthy ? `Connected${networkQuality && networkQuality !== 'unknown' ? ` · ${networkQuality}` : ''}` : `${connectionStatus} — click to reconnect`}
      aria-label={connHealthy ? 'Connected' : 'Reconnect'}
      className="inline-flex items-center gap-1.5 h-6 px-2 rounded-full border border-[#2D2A26] bg-[#201E1B] shrink-0"
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" aria-hidden="true"
        style={{ background: joinError ? '#E0523B' : connHealthy ? '#4FA86F' : '#D99B26' }} />
      <span className="booth-mono text-[9px] text-[#9E9990] hidden min-[480px]:inline">
        {connHealthy ? 'Connected' : 'Reconnect'}
      </span>
    </button>
  );

  // One actionable media banner: recording error wins over the join-time
  // media warning instead of stacking two near-identical messages.
  const bannerText = (recordingError || recording.recordingError) || mediaWarning || null;
  const bannerIsError = Boolean(recordingError || recording.recordingError);
  const showBanner = Boolean(bannerText) && bannerText !== dismissedBanner;
  const bannerRetryable = Boolean(bannerText) && /permission|camera|microphone|media|stream/i.test(bannerText);
  const retryPermissions = async () => {
    setDismissedBanner(null);
    const stream = await initHighQualityStream({ openModal: false });
    if (stream) setRecordingError(null);
  };
  const hasLocalTrack = Boolean((isScreenSharing && screenStream) || localStream || highQualityStream);
  const recordUnavailable = !anyRoomRecording && !hasLocalTrack
    && Boolean(mediaWarning || deviceSettings?.mediaUnavailable || recError);

  const railTabs = showHostRailUi
    ? [
        { key: 'people', label: 'People' },
        { key: 'chat', label: 'Chat' },
        { key: 'studio', label: 'Studio' },
        { key: 'share', label: 'Share' }
      ]
    : [
        { key: 'people', label: 'People' },
        { key: 'chat', label: 'Chat' }
      ];

  const renderRailTabs = () => (
    <div className="booth-tabs" role="tablist" aria-label="Studio panel tabs">
      {railTabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={railTab === tab.key}
          onClick={() => { setRailTab(tab.key); if (tab.key === 'chat') markMessagesAsRead(); }}
        >
          {tab.label}
          {tab.key === 'chat' && unreadCount > 0 && railTab !== 'chat' && (
            <span className="absolute top-2 right-3 w-1.5 h-1.5 rounded-full bg-[#D94126]" aria-hidden="true" />
          )}
        </button>
      ))}
    </div>
  );

  const guestPeople = (
    <div>
      <p className="booth-label !text-[#9E9990]">01 In room</p>
      {(participants.length ? participants : [{ id: 'self', name: userName }]).map((participant) => (
        <div key={participant.id || participant.socketId} className="booth-row">
          <span className={`booth-avatar ${participant.name === userName ? '' : 'alt'}`}>
            {(participant.name || '?').charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 text-sm font-medium truncate">
            {participant.name}{participant.name === userName ? ' (You)' : ''}
          </span>
          <span className="booth-mono text-[10px] text-[#9E9990]">
            {participant.isMuted ? 'Muted' : 'Live'}
          </span>
        </div>
      ))}
      <p className="booth-label !text-[#9E9990] mt-5">02 Capacity</p>
      <div className="booth-row justify-between">
        <span className="text-sm">{participants.length || 1} of {roomSettings?.maxParticipants || 10} filled</span>
      </div>
    </div>
  );

  const renderRailBody = () => {
    if (railTab === 'chat') {
      return (
        <Chat
          embedded
          messages={messages}
          unreadCount={unreadCount}
          sendMessage={sendMessage}
          markMessagesAsRead={markMessagesAsRead}
          userName={userName}
          isHost={isHost}
          hostOnlyChat={roomSettings?.hostOnlyChat}
          isOpen={true}
          onToggle={() => {}}
        />
      );
    }
    return (
      <div className="flex-1 overflow-y-auto px-4 py-4 min-h-0">
        {railTab === 'share' && showHostRailUi ? (
          <ShareInMeetingPanel
            roomId={roomId}
            isOpen={true}
            embedded={true}
            isRoomRecording={anyRoomRecording}
            refreshTrigger={shareRefreshTick}
            activeRecordingId={recording.recordingId}
            activeFormattedTime={null}
            copiedType={copiedType}
            onCopyId={() => handleCopy('id')}
            onCopyInvite={() => handleCopy('link')}
            localHasGuestInvite={localHasGuestInvite}
            guestInviteBusy={guestInviteBusy}
            guestInviteError={guestInviteError}
            onCreateGuestLink={handleCreateGuestLink}
            onRevokeGuestLink={handleRevokeGuestLink}
          />
        ) : railTab === 'people' && !showHostRailUi ? (
          guestPeople
        ) : (
          <>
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
              view={railTab === 'people' ? 'participants' : 'host'}
              userName={userName}
            />
            {railTab === 'studio' && (
              <>
                <p className="booth-label !text-[#9E9990] mt-6">03 Session</p>
                {[
                  ['Recording', anyRoomRecording ? 'Active' : roomRecordingState === 'starting' ? 'Starting…' : roomRecordingState === 'saving' ? 'Saving…' : 'Ready'],
                  ['In studio', String(participants.length || 1)],
                  ['Camera', isVideoOff ? 'Off' : 'On'],
                  ['Microphone', isMuted ? 'Muted' : 'Live'],
                  ...(uploadProgress.total > 0 ? [['Chunks uploaded', `${uploadProgress.uploaded}/${uploadProgress.total}`]] : [])
                ].map(([label, value]) => (
                  <div key={label} className="booth-row !py-2.5 justify-between">
                    <span className="text-[13px] text-[#A6A096]">{label}</span>
                    <span className="text-[13px] font-medium tabular-nums">{value}</span>
                  </div>
                ))}
                <p className="text-[11px] text-[#9E9990] leading-relaxed mt-3">
                  Each participant records a local track; merge finished tracks from Post-Production after stopping.
                </p>
              </>
            )}
          </>
        )}
      </div>
    );
  };

  const recordButton = showHostRailUi && !deviceSettings?.isProducer ? (
    <button
      type="button"
      disabled={roomRecordingState === 'starting' || roomRecordingState === 'saving'}
      aria-disabled={recordUnavailable || undefined}
      title={recordUnavailable ? 'Recording unavailable — allow camera/microphone access first' : undefined}
      onClick={() => {
        if (recordUnavailable) {
          setDismissedBanner(null);
          if (!recordingError) {
            setRecordingError('Camera/microphone permission was not granted, so recording cannot start. Allow access for this site, then Retry permissions.');
          }
          return;
        }
        setRecordAllConfirm(anyRoomRecording ? 'stop' : 'start');
      }}
      aria-label={anyRoomRecording ? 'Stop recording for all' : 'Start recording for all'}
      className={anyRoomRecording ? 'booth-stop' : 'booth-record'}
      style={recordUnavailable ? { background: '#2D2A26', borderColor: '#3E3A34', color: '#9E9990', cursor: 'not-allowed' } : undefined}
    >
      {anyRoomRecording ? (
        <><i className="w-2.5 h-2.5 bg-[#D94126] inline-block shrink-0" aria-hidden="true" /><span>Stop All</span></>
      ) : (
        <><i className={`w-2.5 h-2.5 rounded-full inline-block shrink-0 ${recordUnavailable ? 'bg-[#9E9990]' : 'bg-[#F5F2EB]'}`} aria-hidden="true" /><span>{roomRecordingState === 'starting' ? 'Arming…' : 'Record'}</span></>
      )}
    </button>
  ) : null;

  const recorderSlot = !deviceSettings?.isProducer && !effectiveIsGuest ? (
    <>
      {recordButton}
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
        allowRecording={(isHost || roomSettings?.allowGuestRecording) && !recordUnavailable}
      />
    </>
  ) : null;

  const mobileRecorderSlot = recordButton;

  const mobileMenuItems = (!deviceSettings?.isProducer && !effectiveIsGuest) ? [
    recording.isRecording
      ? { key: 'stop-my-track', label: 'Stop My Track', onSelect: handleStopRecording }
      : {
          key: 'start-my-track',
          label: 'Record My Track (1080p)',
          disabled: !(isHost || roomSettings?.allowGuestRecording) || recordUnavailable,
          onSelect: handlePrepareRecording
        },
    ...(recording.isRecording && uploadProgress.total > 0
      ? [{ key: 'chunk-status', label: `${uploadProgress.uploaded}/${uploadProgress.total} chunks uploaded`, disabled: true }]
      : [])
  ] : [];

  return (
    <div className="booth flex-1 flex flex-col h-[100dvh] overflow-hidden relative">
      {/* One header row */}
      <header className="booth-header">
        <div className="flex items-center gap-3 min-w-0 justify-self-start">
          <span className="booth-wordmark items-center gap-2 font-bold text-[15px] hidden min-[1181px]:flex">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D94126]" aria-hidden="true" />
            VartaCast
          </span>
          <span className="hidden min-[1181px]:block w-px h-5 bg-[#2D2A26]" aria-hidden="true" />
          {isEditingTitle ? (
            <form onSubmit={handleSaveTitle} className="flex items-center gap-2 min-w-0">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="Enter studio name…"
                autoFocus
                maxLength={80}
                aria-label="Studio name"
                className="booth-input !h-8 max-w-[200px] text-sm font-semibold"
              />
              <button type="submit" className="booth-pill">Save</button>
              <button type="button" className="booth-pill" onClick={() => setIsEditingTitle(false)}>Cancel</button>
            </form>
          ) : showHostRailUi ? (
            <button
              type="button"
              onClick={() => { setTitleDraft(roomTitle || ''); setIsEditingTitle(true); }}
              title="Rename studio"
              className="text-[15px] font-semibold truncate text-left hover:text-white"
            >
              {displayTitle}
            </button>
          ) : (
            <h1 className="text-[15px] font-semibold truncate">{displayTitle}</h1>
          )}
          {effectiveIsGuest && (
            <span className="booth-mono text-[9px] text-[#A6A096] border border-[#2D2A26] rounded-full px-2 py-0.5 shrink-0">Guest</span>
          )}
          <button
            type="button"
            onClick={() => handleCopy('link')}
            title="Copy invite link"
            className="booth-pill booth-id booth-idpill"
          >
            {roomId}
            {copiedType === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex items-center gap-2 justify-self-center">
          {statusPill}
          {connDot}
        </div>

        <div className="flex items-center gap-2 justify-self-end">
          {showHostRailUi && (
            <button type="button" onClick={() => openHostRail('share')} className="booth-pill booth-invite">
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Invite
            </button>
          )}
          <button
            type="button"
            onClick={toggleInspector}
            aria-expanded={isDesktopRailOpen || isMobileRailOpen}
            aria-label="Inspector"
            className="booth-pill"
          >
            <PanelRight className="w-3.5 h-3.5 md:hidden" aria-hidden="true" />
            <span className="hidden sm:inline">Inspector</span>
          </button>
          <HeaderProfile compact />
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Stage + transport column */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 relative flex items-center justify-center p-2 md:p-4 bg-[#12110F]">
            <div className="absolute top-2 inset-x-2 sm:inset-x-4 z-30 space-y-2 pointer-events-none [&>*]:pointer-events-auto">
              {(joinTimedOut && !hasJoinedRoom) && (
                <div className="bg-[#171614] border border-[#D99B26]/50 text-[#E8C98A] rounded-lg px-3.5 py-2 text-xs">
                  Connection is taking longer than expected. Make sure the studio server is running and your sign-in session is active.
                </div>
              )}
              {showBanner && (
                <div role={bannerIsError ? 'alert' : 'status'}
                  className={bannerIsError
                    ? 'p-3 bg-[#3A1D18] border border-[#E0523B]/50 rounded-lg text-sm text-[#F0B8AC] flex flex-wrap items-center justify-between gap-3'
                    : 'bg-[#171614] border border-[#2D2A26] text-[#A6A096] rounded-lg px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-3'}>
                  <span className="min-w-0">{bannerText}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    {bannerRetryable && (
                      <button
                        type="button"
                        onClick={retryPermissions}
                        className="text-xs px-3 py-1.5 rounded-full bg-[#F5F2EB] text-[#171614] font-semibold hover:bg-white"
                      >
                        Retry permissions
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setDismissedBanner(bannerText); setRecordingError(null); }}
                      className={`text-xs px-2 py-1 rounded-full border hover:text-white ${bannerIsError ? 'border-[#E0523B]/40' : 'border-[#3E3A34]'}`}
                    >
                      Dismiss
                    </button>
                  </span>
                </div>
              )}
              {hostNotification && (
                <div className="p-2.5 bg-[#171614] border border-[#2D2A26] rounded-lg flex items-center gap-2.5">
                  {hostNotification.command === 'start-recording' && (
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D94126] shrink-0" />
                  )}
                  <p className="text-xs sm:text-sm font-medium">Host: {hostNotification.message}</p>
                </div>
              )}
              {networkQuality === 'poor' && (
                <div className="p-2.5 bg-[#171614] border border-[#D99B26]/40 rounded-lg text-xs text-[#E8C98A]">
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
              isGuest={effectiveIsGuest}
              isProducer={deviceSettings?.isProducer}
              isRecording={anyRoomRecording}
              onInvite={showHostRailUi ? () => openHostRail('share') : null}
            />
          </div>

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
            onToggleChat={toggleChat}
            onLeaveStudio={handleLeaveStudio}
            recorderSlot={recorderSlot}
            mobileRecorderSlot={mobileRecorderSlot}
            mobileMenuItems={mobileMenuItems}
          />
        </div>

        {/* Desktop inspector rail */}
        {isDesktopRailOpen && (
          <aside aria-label="Studio inspector" className="booth-rail">
            {renderRailTabs()}
            {renderRailBody()}
          </aside>
        )}
      </div>

      {/* Mobile inspector bottom sheet */}
      <Sheet open={isMobileRailOpen} onOpenChange={setIsMobileRailOpen}>
        <SheetContent
          side="bottom"
          className="booth lg:hidden bg-[#171614] border-[#2D2A26] text-[#F5F2EB] p-0 max-h-[75dvh] h-[75dvh] flex flex-col rounded-t-2xl"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Studio Inspector</SheetTitle>
            <SheetDescription>People, chat, studio settings, and share links.</SheetDescription>
          </SheetHeader>
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-[#3E3A34] shrink-0" aria-hidden="true" />
          {renderRailTabs()}
          {renderRailBody()}
        </SheetContent>
      </Sheet>

      {/* Start / Stop Recording for All confirm */}
      <Dialog open={Boolean(recordAllConfirm)} onOpenChange={(open) => { if (!open) setRecordAllConfirm(null); }}>
        <DialogContent className="booth-dialog max-w-md">
          <DialogHeader>
            <DialogTitle>
              {recordAllConfirm === 'stop' ? 'Stop recording for all?' : 'Start recording for all?'}
            </DialogTitle>
            <DialogDescription className="text-[#A6A096]">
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

      {/* Leave studio confirm */}
      <Dialog open={showLeaveConfirm} onOpenChange={setShowLeaveConfirm}>
        <DialogContent className="booth-dialog max-w-md">
          <DialogHeader>
            <DialogTitle>
              {recording.isRecording || isRoomRecording ? 'Leave while recording?' : 'Leave studio?'}
            </DialogTitle>
            <DialogDescription className="text-[#A6A096]">
              {recording.isRecording || isRoomRecording
                ? 'A recording is still active. Leaving now will stop recording and exit the studio.'
                : 'You can rejoin this studio later using the same invite link or Studio ID.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowLeaveConfirm(false)}>
              Stay in Studio
            </Button>
            <Button type="button" variant="destructive" onClick={confirmLeaveStudio}>
              {recording.isRecording || isRoomRecording ? 'Stop & Leave' : 'Leave Studio'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
