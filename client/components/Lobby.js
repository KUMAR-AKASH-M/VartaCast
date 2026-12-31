"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function Lobby({ roomId, userName, onJoin }) {
  const videoRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);
  const streamRef = useRef(null);

  const [devices, setDevices] = useState({
    audioInputs: [],
    videoInputs: [],
    audioOutputs: []
  });

  const [selectedDevices, setSelectedDevices] = useState({
    audioInput: '',
    videoInput: '',
    audioOutput: ''
  });

  const [audioLevel, setAudioLevel] = useState(0);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [hasPreviewVideo, setHasPreviewVideo] = useState(false);
  const [hasPreviewAudio, setHasPreviewAudio] = useState(false);
  const [isCheckingDevices, setIsCheckingDevices] = useState(true);
  const [error, setError] = useState(null);
  const [isJoining, setIsJoining] = useState(false);
  const [isProducer, setIsProducer] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [copiedType, setCopiedType] = useState(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Safe permission probe + device enumeration (stops probe stream immediately so hardware camera is never locked)
  const detectDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      setError("Media devices are unavailable in this browser. You can still enter in listen-only or Producer mode.");
      setIsCheckingDevices(false);
      return;
    }

    setIsCheckingDevices(true);
    let permissionError = null;

    const tryProbe = async (constraints) => {
      const s = await navigator.mediaDevices.getUserMedia(constraints);
      s.getTracks().forEach(t => t.stop());
    };

    try {
      await tryProbe({ audio: true, video: true });
    } catch (err) {
      // One device may exist without the other; probe individually before giving up
      let anyGranted = false;
      try {
        await tryProbe({ audio: true });
        anyGranted = true;
      } catch (e) { /* audio unavailable */ }
      try {
        await tryProbe({ video: true });
        anyGranted = true;
      } catch (e) { /* video unavailable */ }

      if (!anyGranted) {
        permissionError = "Camera and microphone permissions were not granted or no devices were found. You can still enter with them off.";
      }
    }

    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = allDevices.filter(d => d.kind === 'audioinput');
      const videoInputs = allDevices.filter(d => d.kind === 'videoinput');
      const audioOutputs = allDevices.filter(d => d.kind === 'audiooutput');

      setDevices({ audioInputs, videoInputs, audioOutputs });
      setSelectedDevices(prev => ({
        audioInput: audioInputs.some(d => d.deviceId === prev.audioInput)
          ? prev.audioInput : (audioInputs[0]?.deviceId || ''),
        videoInput: videoInputs.some(d => d.deviceId === prev.videoInput)
          ? prev.videoInput : (videoInputs[0]?.deviceId || ''),
        audioOutput: audioOutputs.some(d => d.deviceId === prev.audioOutput)
          ? prev.audioOutput : (audioOutputs[0]?.deviceId || '')
      }));

      if (videoInputs.length === 0 && audioInputs.length === 0) {
        setError(permissionError || "No camera or microphone detected. You can still join without media.");
      } else {
        setError(permissionError);
      }
    } catch (err) {
      console.error("Error enumerating devices:", err);
      setError("Could not list camera or microphone devices. You can still enter the studio.");
    } finally {
      setIsCheckingDevices(false);
    }
  }, []);

  useEffect(() => {
    detectDevices();
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', detectDevices);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', detectDevices);
      };
    }
  }, [detectDevices]);

  // Update local preview stream when selected devices or toggles change
  useEffect(() => {
    let cancelled = false;

    const cleanupPreview = () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      analyserRef.current = null;
    };

    const updateStream = async () => {
      cleanupPreview();

      if (isCheckingDevices || (!selectedDevices.audioInput && !selectedDevices.videoInput && devices.audioInputs.length === 0 && devices.videoInputs.length === 0)) {
        setHasPreviewVideo(false);
        setHasPreviewAudio(false);
        setAudioLevel(0);
        return;
      }

      if (isVideoOff && isMuted) {
        setHasPreviewVideo(false);
        setHasPreviewAudio(false);
        setAudioLevel(0);
        return;
      }

      try {
        const audioConstraint = !isMuted
          ? (selectedDevices.audioInput ? { deviceId: { exact: selectedDevices.audioInput } } : true)
          : false;
        const videoConstraint = !isVideoOff && devices.videoInputs.length > 0
          ? (selectedDevices.videoInput ? { deviceId: { exact: selectedDevices.videoInput } } : true)
          : false;

        if (!audioConstraint && !videoConstraint) {
          setHasPreviewVideo(false);
          setHasPreviewAudio(false);
          return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: videoConstraint
        });

        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }

        streamRef.current = stream;
        const syncPreviewState = () => {
          if (cancelled || streamRef.current !== stream) return;
          setHasPreviewVideo(stream.getVideoTracks().some(
            t => t.readyState === 'live' && t.enabled && !t.muted));
          setHasPreviewAudio(stream.getAudioTracks().some(
            t => t.readyState === 'live' && t.enabled && !t.muted));
        };
        syncPreviewState();
        stream.getTracks().forEach(t => {
          t.addEventListener('mute', syncPreviewState);
          t.addEventListener('unmute', syncPreviewState);
          t.addEventListener('ended', syncPreviewState);
        });
        const liveVideo = stream.getVideoTracks().length > 0;
        const liveAudio = stream.getAudioTracks().some(t => t.readyState === 'live' && t.enabled);

        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.playsInline = true;
          if (videoRef.current.srcObject !== stream) {
            videoRef.current.srcObject = stream;
          }
          if (liveVideo) {
            videoRef.current.play().catch(() => {});
          }
        }

        if (liveAudio) {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          const audioContext = new AudioContext();
          audioContextRef.current = audioContext;

          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          analyserRef.current = analyser;

          const source = audioContext.createMediaStreamSource(stream);
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateAudioLevel = () => {
            if (!analyserRef.current || cancelled) return;
            analyserRef.current.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const average = sum / dataArray.length;
            setAudioLevel(isMuted ? 0 : Math.min(100, (average / 128) * 100));
            animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
          };
          updateAudioLevel();
        } else {
          setAudioLevel(0);
        }

        setError(null);
      } catch (err) {
        console.error("Error getting preview media:", err);
        setHasPreviewVideo(false);
        setHasPreviewAudio(false);
        setAudioLevel(0);
        if (!cancelled) {
          setError("Camera/microphone preview unavailable — check browser permission for this site, then Retry Device Access. You can still enter with them off.");
        }
      }
    };

    updateStream();

    return () => {
      cancelled = true;
      cleanupPreview();
    };
  }, [selectedDevices, isVideoOff, isMuted, isCheckingDevices, devices.audioInputs.length, devices.videoInputs.length]);

  const handleCopy = async (type) => {
    const text = type === 'link'
      ? `${window.location.origin}/room/${roomId}`
      : roomId;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch (e) {
      console.error('Copy failed:', e);
    }
  };

  const handleJoinClick = () => {
    setIsJoining(true);
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    onJoin({
      ...selectedDevices,
      isMutedInitial: isMuted,
      isVideoOffInitial: isVideoOff,
      mediaUnavailable: !hasPreviewAudio && !hasPreviewVideo && devices.audioInputs.length === 0 && devices.videoInputs.length === 0,
      isProducer
    });
  };

  const previewOverlayText = !isMounted
    ? "Preparing preview..."
    : isVideoOff
      ? "Camera is off"
      : isCheckingDevices
        ? "Checking camera & microphone..."
        : "Camera unavailable — you can still enter without video";

  return (
    <div className="flex-1 flex items-center justify-center p-4 w-full">
      <div className="max-w-5xl w-full backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.36)] overflow-hidden flex flex-col md:flex-row relative">
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-orange-500 rounded-full mix-blend-screen filter blur-[50px] opacity-20 pointer-events-none"></div>

        {/* Left Side - Video Preview + Status Footer (no dead black space) */}
        <div className="w-full md:w-3/5 bg-gray-900/70 p-6 flex flex-col justify-between gap-4 border-b md:border-b-0 md:border-r border-white/10">
          <div className="aspect-video w-full rounded-2xl bg-gray-950 border border-white/10 flex items-center justify-center relative overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label="Local camera preview"
              className={`absolute inset-0 w-full h-full object-cover transform scale-x-[-1] ${(!isMounted || isVideoOff || !hasPreviewVideo) ? 'invisible' : ''}`}
            />
            {(!isMounted || isVideoOff || !hasPreviewVideo) && (
              <div className="relative text-gray-200 flex flex-col items-center text-center px-6">
                <div className="w-24 h-24 bg-gradient-to-br from-orange-500 to-red-600 rounded-full flex items-center justify-center text-4xl font-bold mb-3 shadow-[0_0_20px_rgba(249,115,22,0.4)] text-white">
                  {userName ? userName.charAt(0).toUpperCase() : '?'}
                </div>
                <span className="font-medium text-base text-white">{userName}</span>
                <span className="text-xs text-gray-300 mt-1 max-w-xs">{previewOverlayText}</span>
              </div>
            )}

            {/* Status badges top-left */}
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <span className={`text-xs px-2.5 py-1 rounded-full font-medium border ${
                isMuted
                  ? 'bg-red-500/20 text-red-200 border-red-500/40'
                  : hasPreviewAudio
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40'
                    : 'bg-gray-800/80 text-gray-300 border-white/15'
              }`}>
                {isMuted ? 'Mic Muted' : hasPreviewAudio ? 'Mic Ready' : 'Mic Off/Unavailable'}
              </span>
              <span className={`text-xs px-2.5 py-1 rounded-full font-medium border ${
                isVideoOff
                  ? 'bg-red-500/20 text-red-200 border-red-500/40'
                  : hasPreviewVideo
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40'
                    : 'bg-gray-800/80 text-gray-300 border-white/15'
              }`}>
                {isVideoOff ? 'Cam Off' : hasPreviewVideo ? 'Cam Ready' : 'No Camera Feed'}
              </span>
            </div>

            {/* Labeled in-preview toggles */}
            <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-3 px-4">
              <button
                type="button"
                onClick={() => setIsMuted(!isMuted)}
                aria-pressed={isMuted}
                title={isMuted ? "Unmute microphone" : "Mute microphone"}
                className={`px-4 py-2 rounded-full flex items-center gap-2 text-sm font-medium border transition-colors shadow-lg ${
                  isMuted
                    ? 'bg-red-600 text-white border-red-400/50 hover:bg-red-500'
                    : 'bg-gray-900/90 text-white border-white/20 hover:bg-gray-800'
                }`}
              >
                {isMuted ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    <line x1="4" y1="4" x2="20" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                )}
                <span>{isMuted ? 'Mic Muted' : 'Mic On'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsVideoOff(!isVideoOff)}
                aria-pressed={isVideoOff}
                title={isVideoOff ? "Turn camera on" : "Turn camera off"}
                className={`px-4 py-2 rounded-full flex items-center gap-2 text-sm font-medium border transition-colors shadow-lg ${
                  isVideoOff
                    ? 'bg-red-600 text-white border-red-400/50 hover:bg-red-500'
                    : 'bg-gray-900/90 text-white border-white/20 hover:bg-gray-800'
                }`}
              >
                {isVideoOff ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                )}
                <span>{isVideoOff ? 'Camera Off' : 'Camera On'}</span>
              </button>
            </div>
          </div>

          {/* Readiness & troubleshooting strip below preview */}
          <div className="bg-gray-950/60 border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-200">Audio & Video Check</p>
              <p className="text-xs text-gray-300">
                {devices.audioInputs.length} microphone{devices.audioInputs.length === 1 ? '' : 's'}, {devices.videoInputs.length} camera{devices.videoInputs.length === 1 ? '' : 's'} detected
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={detectDevices}
              disabled={isCheckingDevices}
            >
              {isCheckingDevices ? 'Checking...' : 'Retry Device Access'}
            </Button>
          </div>
        </div>

        {/* Right Side - Settings & Join */}
        <div className="w-full md:w-2/5 p-6 md:p-8 flex flex-col bg-gray-900/40 relative z-10">
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-2xl md:text-3xl font-bold text-white">Ready to enter?</h2>
              <Link
                href="/"
                className="text-xs font-medium text-gray-300 hover:text-white px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
              >
                ← Back
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2 bg-gray-950/60 border border-white/10 rounded-xl px-3 py-2">
              <span className="text-xs text-gray-300">Studio ID:</span>
              <code className="text-sm font-semibold text-orange-400 break-all">{roomId}</code>
              <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto sm:ml-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => handleCopy('id')}
                >
                  {copiedType === 'id' ? 'Copied!' : 'Copy ID'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => handleCopy('link')}
                >
                  {copiedType === 'link' ? 'Link Copied!' : 'Copy Invite'}
                </Button>
              </div>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-amber-500/15 text-amber-200 rounded-xl text-xs border border-amber-500/30">
              {error}
            </div>
          )}

          <div className="space-y-5 flex-grow">
            {/* Camera Selection */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Camera</label>
              <div className="relative">
                <select
                  className="w-full bg-gray-800 border border-white/20 text-white px-4 py-3 pr-10 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none disabled:opacity-60"
                  value={selectedDevices.videoInput}
                  onChange={(e) => setSelectedDevices({ ...selectedDevices, videoInput: e.target.value })}
                  disabled={isVideoOff || devices.videoInputs.length === 0}
                >
                  {devices.videoInputs.length === 0 ? (
                    <option value="" className="bg-gray-800 text-gray-300">
                      No camera detected
                    </option>
                  ) : (
                    devices.videoInputs.map((device, index) => (
                      <option key={device.deviceId || `cam-${index}`} value={device.deviceId} className="bg-gray-800 text-white">
                        {device.label || `Camera ${index + 1}`}
                      </option>
                    ))
                  )}
                </select>
                <svg className="w-4 h-4 text-gray-300 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {devices.videoInputs.length === 0 && (
                <p className="mt-1.5 text-xs text-gray-300 leading-snug break-words">
                  Camera permission or a connected device is needed to preview video.
                </p>
              )}
            </div>

            {/* Microphone Selection */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Microphone</label>
              <div className="relative">
                <select
                  className="w-full bg-gray-800 border border-white/20 text-white px-4 py-3 pr-10 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none disabled:opacity-60"
                  value={selectedDevices.audioInput}
                  onChange={(e) => setSelectedDevices({ ...selectedDevices, audioInput: e.target.value })}
                  disabled={devices.audioInputs.length === 0}
                >
                  {devices.audioInputs.length === 0 ? (
                    <option value="" className="bg-gray-800 text-gray-300">
                      No microphone detected
                    </option>
                  ) : (
                    devices.audioInputs.map((device, index) => (
                      <option key={device.deviceId || `mic-${index}`} value={device.deviceId} className="bg-gray-800 text-white">
                        {device.label || `Microphone ${index + 1}`}
                      </option>
                    ))
                  )}
                </select>
                <svg className="w-4 h-4 text-gray-300 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {devices.audioInputs.length === 0 && (
                <p className="mt-1.5 text-xs text-gray-300 leading-snug break-words">
                  Microphone permission or a connected device is needed for audio.
                </p>
              )}

              {/* Audio meter */}
              <div className="mt-2.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 bg-gray-800 rounded-full overflow-hidden flex">
                  <div
                    className={`h-full transition-all duration-75 ${audioLevel > 10 ? 'bg-green-500' : 'bg-green-400'}`}
                    style={{ width: `${audioLevel}%` }}
                  ></div>
                </div>
                <span className="text-[11px] text-gray-300">
                  {isMuted ? 'Muted' : hasPreviewAudio ? 'Live' : 'Silent'}
                </span>
              </div>
            </div>

            {/* Speaker Selection (if supported by browser) */}
            {devices.audioOutputs.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Speaker</label>
                <div className="relative">
                  <select
                    className="w-full bg-gray-800 border border-white/20 text-white px-4 py-3 pr-10 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none"
                    value={selectedDevices.audioOutput}
                    onChange={(e) => setSelectedDevices({ ...selectedDevices, audioOutput: e.target.value })}
                  >
                    {devices.audioOutputs.map((device, index) => (
                      <option key={device.deviceId || `spk-${index}`} value={device.deviceId} className="bg-gray-800 text-white">
                        {device.label || `Speaker ${index + 1}`}
                      </option>
                    ))}
                  </select>
                  <svg className="w-4 h-4 text-gray-300 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            )}

            {/* Producer Mode Toggle */}
            <div className="pt-4 border-t border-white/10">
              <label className="flex items-center space-x-3 cursor-pointer group">
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={isProducer}
                    onChange={(e) => setIsProducer(e.target.checked)}
                    className="peer sr-only"
                  />
                  <div className="h-5 w-5 bg-gray-900/50 border border-white/20 rounded-md peer-checked:bg-orange-500 peer-checked:border-orange-500 transition-all"></div>
                  <svg className="absolute inset-0 w-5 h-5 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
                <span className="text-sm font-semibold text-gray-300 group-hover:text-white transition-colors">Join as Producer (Invisible & Not Recorded)</span>
              </label>
              <p className="text-xs text-gray-300 mt-2 pl-8">Producers can manage the room and chat, but their camera and microphone will not be transmitted or recorded.</p>
            </div>
          </div>

          <div className="mt-8">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleJoinClick}
              disabled={isJoining}
              className="w-full group font-bold py-6"
            >
              {isJoining ? (
                <>
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Connecting to Studio...
                </>
              ) : (
                <>
                  Enter Studio
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 ml-2 group-hover:translate-x-1 transition-transform" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </>
              )}
            </Button>
            <p className="text-center text-xs text-gray-300 mt-4">Entering as <span className="font-semibold text-orange-400">{userName}</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
