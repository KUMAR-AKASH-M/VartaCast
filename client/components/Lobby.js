"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { Mic, MicOff, Video, VideoOff, ChevronDown, Copy, Check } from 'lucide-react';
import HeaderProfile from './HeaderProfile';

export default function Lobby({ roomId, userName, onJoin, studioTitle = '' }) {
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
  const [displayName, setDisplayName] = useState(userName || '');

  useEffect(() => { setDisplayName(userName || ''); }, [userName]);

  const playTestTone = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 440;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
      osc.onended = () => ctx.close().catch(() => {});
    } catch (e) { /* test tone is best-effort */ }
  };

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
      displayName: displayName.trim() || userName,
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

  const segOn = Math.round((audioLevel / 100) * 28);
  const deviceSelect = (value, onChange, list, emptyLabel, disabled) => (
    <div className="relative">
      <select className="booth-select" value={value} onChange={onChange} disabled={disabled}>
        {list.length === 0 ? (
          <option value="">{emptyLabel}</option>
        ) : list.map((device, index) => (
          <option key={device.deviceId || index} value={device.deviceId}>
            {device.label || `${emptyLabel.replace('No ', '').replace(' detected', '')} ${index + 1}`}
          </option>
        ))}
      </select>
      <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#A6A096]" aria-hidden="true" />
    </div>
  );

  return (
    <div className="booth flex-1 flex flex-col min-h-[100dvh]">
      <header className="flex items-center gap-3 h-14 px-4 border-b border-[#2D2A26] bg-[#171614] shrink-0">
        <Link href="/" className="flex items-center gap-2 font-bold text-[15px] text-[#F5F2EB]" aria-label="Back to home">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D94126]" aria-hidden="true" />
          VartaCast
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => handleCopy('link')} title="Copy invite link" className="booth-pill booth-id">
            {roomId}
            {copiedType === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <HeaderProfile compact />
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1080px] mx-auto px-4 py-8 lg:py-10 grid lg:grid-cols-[1.35fr_1fr] gap-8 lg:gap-10 items-center">
        {/* Preview */}
        <div className="relative aspect-video max-h-[58vh] w-full rounded-xl bg-[#201E1B] border border-[#2D2A26] overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            aria-label="Local camera preview"
            className={`absolute inset-0 w-full h-full object-cover transform scale-x-[-1] ${(!isMounted || isVideoOff || !hasPreviewVideo) ? 'invisible' : ''}`}
          />
          {(!isMounted || isVideoOff || !hasPreviewVideo) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <div className="w-16 h-16 rounded-full bg-[#2D2A26] flex items-center justify-center text-2xl font-semibold text-[#F5F2EB] mb-3">
                {displayName ? displayName.charAt(0).toUpperCase() : '?'}
              </div>
              <span className="text-xs text-[#A6A096] max-w-xs">{previewOverlayText}</span>
            </div>
          )}
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <span className="booth-mono text-[10px] px-2 py-1 rounded-full bg-[#171614]/90 border border-[#2D2A26] text-[#A6A096]">
              {isMuted ? 'Mic muted' : hasPreviewAudio ? 'Mic ready' : 'Mic off'}
            </span>
            <span className="booth-mono text-[10px] px-2 py-1 rounded-full bg-[#171614]/90 border border-[#2D2A26] text-[#A6A096]">
              {isVideoOff ? 'Cam off' : hasPreviewVideo ? 'Cam ready' : 'No camera'}
            </span>
          </div>
          <span className="booth-namepill" style={{ maxWidth: '42%' }}><span className="truncate min-w-0">{displayName || userName}</span></span>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2 max-[479px]:left-auto max-[479px]:right-3 max-[479px]:translate-x-0">
            <button type="button" onClick={() => setIsMuted(!isMuted)} aria-pressed={isMuted}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'} title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-10 h-10 rounded-full grid place-items-center border ${isMuted ? 'bg-[#3A1D18] border-[#E0523B]/60 text-[#E0523B]' : 'bg-[#171614]/90 border-[#3E3A34] text-[#F5F2EB]'}`}>
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button type="button" onClick={() => setIsVideoOff(!isVideoOff)} aria-pressed={isVideoOff}
              aria-label={isVideoOff ? 'Turn camera on' : 'Turn camera off'} title={isVideoOff ? 'Turn camera on' : 'Turn camera off'}
              className={`w-10 h-10 rounded-full grid place-items-center border ${isVideoOff ? 'bg-[#3A1D18] border-[#E0523B]/60 text-[#E0523B]' : 'bg-[#171614]/90 border-[#3E3A34] text-[#F5F2EB]'}`}>
              {isVideoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="w-full max-w-[420px] lg:max-w-[360px] mx-auto lg:mx-0">
          <p className="booth-label !text-[#9E9990]">01 Green Room</p>
          <h1 className="text-[32px] leading-tight font-medium tracking-[-0.02em] mt-2">{studioTitle || 'Your studio'}</h1>
          <p className="booth-serif text-[#A6A096] text-[17px] mt-1">Local tracks record straight to your device.</p>

          {error && (
            <div role="alert" className="mt-4 p-3 rounded-lg bg-[#3A1D18] border border-[#E0523B]/50 text-[#F0B8AC] text-xs leading-relaxed">
              {error}
            </div>
          )}

          <div className="mt-5 space-y-4">
            <input
              className="booth-input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value.slice(0, 50))}
              aria-label="Display name"
              placeholder="Your name"
            />
            <div>
              <label className="booth-label !text-[#9E9990] block mb-2">02 Microphone</label>
              {deviceSelect(selectedDevices.audioInput,
                (e) => setSelectedDevices({ ...selectedDevices, audioInput: e.target.value }),
                devices.audioInputs, 'No microphone detected', devices.audioInputs.length === 0)}
              <div className="booth-seg mt-2" aria-hidden="true">
                {Array.from({ length: 28 }).map((_, i) => (
                  <i key={i} className={i < segOn ? (i > 23 ? 'on3' : i > 17 ? 'on2' : 'on1') : ''} />
                ))}
              </div>
              <p className="booth-mono text-[10px] text-[#9E9990] mt-1.5">
                {isMuted ? 'Muted' : hasPreviewAudio ? 'Speak to test' : 'No signal'}
              </p>
            </div>
            <div>
              <label className="booth-label !text-[#9E9990] block mb-2">03 Camera</label>
              {deviceSelect(selectedDevices.videoInput,
                (e) => setSelectedDevices({ ...selectedDevices, videoInput: e.target.value }),
                devices.videoInputs, 'No camera detected', isVideoOff || devices.videoInputs.length === 0)}
            </div>
            {devices.audioOutputs.length > 0 && (
              <div>
                <label className="booth-label !text-[#9E9990] block mb-2">04 Speakers</label>
                <div className="flex gap-2">
                  <div className="flex-1 min-w-0">
                    {deviceSelect(selectedDevices.audioOutput,
                      (e) => setSelectedDevices({ ...selectedDevices, audioOutput: e.target.value }),
                      devices.audioOutputs, 'No speaker detected', false)}
                  </div>
                  <button type="button" onClick={playTestTone} className="booth-pill h-10 shrink-0">Test tone</button>
                </div>
              </div>
            )}
            <label className="flex items-start gap-3 cursor-pointer pt-1">
              <span className="relative mt-0.5 shrink-0 inline-flex">
                <input type="checkbox" checked={isProducer} onChange={(e) => setIsProducer(e.target.checked)}
                  className="peer h-[18px] w-[18px] appearance-none rounded-[4px] border border-[#3E3A34] bg-[#201E1B] checked:bg-[#F5F2EB] checked:border-[#F5F2EB] cursor-pointer" />
                <Check className="w-3.5 h-3.5 absolute inset-0 m-auto text-[#171614] opacity-0 peer-checked:opacity-100 pointer-events-none" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-medium">Join as Producer</span>
                <span className="block text-xs text-[#A6A096] mt-0.5">Invisible &amp; not recorded. Manage the room and chat only.</span>
              </span>
            </label>
          </div>

          <button type="button" onClick={handleJoinClick} disabled={isJoining}
            className="mt-6 w-full h-11 rounded-full bg-[#F5F2EB] text-[#171614] font-semibold text-[15px] disabled:opacity-60">
            {isJoining ? 'Connecting to Studio…' : 'Enter Studio'}
          </button>
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="booth-mono text-[10px] text-[#9E9990]">
              {devices.audioInputs.length} mic · {devices.videoInputs.length} cam · Headphones recommended
            </p>
            <button type="button" onClick={detectDevices} disabled={isCheckingDevices}
              className="booth-mono text-[10px] text-[#A6A096] hover:text-[#F5F2EB] shrink-0">
              {isCheckingDevices ? 'Checking…' : 'Retry devices'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
