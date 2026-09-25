"use client";

import { useState, useEffect, useRef } from 'react';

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
  const [error, setError] = useState(null);
  const [isJoining, setIsJoining] = useState(false);
  const [isProducer, setIsProducer] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Enumerate devices
  useEffect(() => {
    const getDevices = async () => {
      try {
        // Request permissions first to get device labels
        await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        
        const audioInputs = allDevices.filter(d => d.kind === 'audioinput');
        const videoInputs = allDevices.filter(d => d.kind === 'videoinput');
        const audioOutputs = allDevices.filter(d => d.kind === 'audiooutput');

        setDevices({ audioInputs, videoInputs, audioOutputs });

        // Set defaults if not already set
        setSelectedDevices(prev => ({
          audioInput: prev.audioInput || (audioInputs[0]?.deviceId || ''),
          videoInput: prev.videoInput || (videoInputs[0]?.deviceId || ''),
          audioOutput: prev.audioOutput || (audioOutputs[0]?.deviceId || '')
        }));
      } catch (err) {
        console.error("Error enumerating devices:", err);
        setError("Could not access camera or microphone. Please check permissions.");
      }
    };

    getDevices();

    // Listen for device changes (e.g. plugging in a mic)
    navigator.mediaDevices.addEventListener('devicechange', getDevices);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', getDevices);
    };
  }, []);

  // Update stream when devices change
  useEffect(() => {
    const updateStream = async () => {
      if (!selectedDevices.audioInput && !selectedDevices.videoInput) return;

      // Stop previous stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      try {
        const constraints = {
          audio: selectedDevices.audioInput ? { deviceId: { exact: selectedDevices.audioInput } } : true,
          video: selectedDevices.videoInput && !isVideoOff ? { deviceId: { exact: selectedDevices.videoInput } } : false
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;

        // Apply mute state
        if (isMuted) {
          stream.getAudioTracks().forEach(t => t.enabled = false);
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        // Setup Audio Analyser for the volume meter
        if (audioContextRef.current) {
          audioContextRef.current.close();
        }
        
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
          if (!analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArray);
          
          // Calculate average volume
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const average = sum / dataArray.length;
          
          // Normalize to 0-100
          setAudioLevel(isMuted ? 0 : Math.min(100, (average / 128) * 100));
          
          animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
        };

        updateAudioLevel();
        setError(null);

      } catch (err) {
        console.error("Error getting user media:", err);
        setError("Error starting media devices.");
      }
    };

    updateStream();

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, [selectedDevices, isVideoOff, isMuted]);

  const handleJoinClick = () => {
    setIsJoining(true);
    // Cleanup local preview stream before joining so the actual room can use it
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    onJoin({
      ...selectedDevices,
      isMutedInitial: isMuted,
      isVideoOffInitial: isVideoOff,
      isProducer
    });
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 w-full h-full">
      <div className="max-w-5xl w-full backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.36)] overflow-hidden flex flex-col md:flex-row relative">
        {/* Subtle glow behind form */}
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-orange-500 rounded-full mix-blend-screen filter blur-[50px] opacity-20 pointer-events-none"></div>
        
        {/* Left Side - Video Preview */}
        <div className="w-full md:w-3/5 bg-gray-900/60 relative border-r border-white/10">
          <div className="aspect-video flex items-center justify-center relative overflow-hidden">
            {(!isMounted || isVideoOff) ? (
              <div className="text-gray-300 flex flex-col items-center">
                <div className="w-24 h-24 bg-gradient-to-br from-orange-500 to-red-600 rounded-full flex items-center justify-center text-4xl font-bold mb-4 shadow-[0_0_20px_rgba(249,115,22,0.4)] text-white">
                  {userName ? userName.charAt(0).toUpperCase() : '?'}
                </div>
                <span>Camera is off</span>
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform scale-x-[-1]"
              />
            )}

            {/* In-preview controls */}
            <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-4">
              <button
                onClick={() => setIsMuted(!isMuted)}
                className={`p-3 rounded-full flex items-center justify-center transition-colors ${
                  isMuted ? 'bg-red-500 text-white' : 'bg-gray-800/80 text-white hover:bg-gray-700'
                }`}
              >
                {isMuted ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" clipRule="evenodd" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                )}
              </button>
              
              <button
                onClick={() => setIsVideoOff(!isVideoOff)}
                className={`p-3 rounded-full flex items-center justify-center transition-colors ${
                  isVideoOff ? 'bg-red-500 text-white' : 'bg-gray-800/80 text-white hover:bg-gray-700'
                }`}
              >
                {isVideoOff ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Side - Settings & Join */}
        <div className="w-full md:w-2/5 p-8 flex flex-col bg-gray-900/40 relative z-10">
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-white mb-2">Ready to enter?</h2>
            <p className="text-orange-400 font-medium">Studio ID: {roomId}</p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 text-red-700 rounded text-sm border border-red-100">
              {error}
            </div>
          )}

          <div className="space-y-6 flex-grow">
            {/* Camera Selection */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Camera</label>
              <select 
                className="w-full bg-gray-900/50 border border-white/10 text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none"
                value={selectedDevices.videoInput}
                onChange={(e) => setSelectedDevices({...selectedDevices, videoInput: e.target.value})}
                disabled={isVideoOff}
              >
                {devices.videoInputs.map(device => (
                  <option key={device.deviceId} value={device.deviceId} className="bg-gray-800">
                    {device.label || `Camera ${devices.videoInputs.indexOf(device) + 1}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Microphone Selection */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Microphone</label>
              <select 
                className="w-full bg-gray-900/50 border border-white/10 text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none"
                value={selectedDevices.audioInput}
                onChange={(e) => setSelectedDevices({...selectedDevices, audioInput: e.target.value})}
              >
                {devices.audioInputs.map(device => (
                  <option key={device.deviceId} value={device.deviceId} className="bg-gray-800">
                    {device.label || `Microphone ${devices.audioInputs.indexOf(device) + 1}`}
                  </option>
                ))}
              </select>
              
              {/* Audio meter */}
              <div className="mt-3 h-1.5 w-full bg-gray-800 rounded-full overflow-hidden flex">
                <div 
                  className={`h-full transition-all duration-75 ${audioLevel > 10 ? 'bg-green-500' : 'bg-green-400'}`}
                  style={{ width: `${audioLevel}%` }}
                ></div>
              </div>
            </div>

            {/* Speaker Selection (if supported by browser) */}
            {devices.audioOutputs.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">Speaker</label>
                <select 
                  className="w-full bg-gray-900/50 border border-white/10 text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none"
                  value={selectedDevices.audioOutput}
                  onChange={(e) => setSelectedDevices({...selectedDevices, audioOutput: e.target.value})}
                >
                  {devices.audioOutputs.map(device => (
                    <option key={device.deviceId} value={device.deviceId} className="bg-gray-800">
                      {device.label || `Speaker ${devices.audioOutputs.indexOf(device) + 1}`}
                    </option>
                  ))}
                </select>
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
              <p className="text-xs text-gray-500 mt-2 pl-8">Producers can manage the room and chat, but their camera and microphone will not be transmitted or recorded.</p>
            </div>
          </div>

          <div className="mt-8">
            <button
              onClick={handleJoinClick}
              disabled={isJoining}
              className="w-full group relative flex justify-center items-center py-4 px-4 border border-transparent text-base font-bold rounded-xl text-white bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-400 hover:to-red-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 focus:ring-offset-gray-900 transition-all shadow-[0_0_20px_rgba(249,115,22,0.4)] hover:shadow-[0_0_30px_rgba(249,115,22,0.6)] disabled:opacity-50 disabled:shadow-none"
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
            </button>
            <p className="text-center text-xs text-gray-500 mt-4">Entering as <span className="font-semibold text-orange-400">{userName}</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
