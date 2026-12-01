"use client";

import { useEffect, useRef, useState, useCallback } from 'react';
import socket from '../utils/socket';
import { getSessionToken } from '../utils/auth';

export default function useWebRTC(roomId, userName, deviceSettings = {}) {
  // Refs for media elements
  const localStreamRef = useRef(null);
  // One peer connection and one remote stream per participant (mesh).
  // Both maps are keyed by the peer's socket id.
  const peerConnectionsRef = useRef(new Map());
  const remoteStreamsRef = useRef(new Map());
  // First peer connection, kept for the network-quality hook which reads a
  // single connection's stats. Updated whenever the map changes.
  const peerConnectionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  
  // Connection status states
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Initializing...");
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [participants, setParticipants] = useState([]);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [videoQuality, setVideoQuality] = useState('medium'); // low, medium, high
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenStream, setScreenStream] = useState(null);
  
  // Add state for chat messages
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  
  // Host-related state
  const [isHost, setIsHost] = useState(false);
  const [roomSettings, setRoomSettings] = useState({
    maxParticipants: 10,
    autoRecording: false,
    allowGuestRecording: true,
    hostOnlyChat: false
  });
  const [hostCommands, setHostCommands] = useState([]);

  // Remote streams, one entry per connected peer: { peerId, stream }.
  // Kept in state (not just a ref) so VideoArea re-renders as peers join.
  const [remoteStreams, setRemoteStreams] = useState([]);
  
  // Generate a consistent device ID for host persistence safely without breaking SSR
  const getDeviceId = useCallback(() => {
    if (typeof window === 'undefined') return '';
    const existingId = localStorage.getItem('deviceId');
    if (existingId) return existingId;
    
    const newId = `device-${Math.random().toString(36).substring(2, 15)}`;
    localStorage.setItem('deviceId', newId);
    return newId;
  }, []);
  
  // Read once at mount, not via a state update after mount: the old
  // '' -> id update re-ran the join effect (deviceId is in its deps) and
  // emitted join-room twice, which could kill room creation with a
  // duplicate-key error. getDeviceId is SSR-safe ('' on the server) and
  // this state is never rendered, so lazy init is hydration-safe.
  const [deviceId] = useState(() => getDeviceId());

  // Keep peerConnectionRef pointing at the first live peer connection.
  const updatePrimaryConnection = useCallback(() => {
    const first = peerConnectionsRef.current.values().next();
    peerConnectionRef.current = first.done ? null : first.value;
  }, []);

  const setRemoteStream = useCallback((peerId, stream) => {
    remoteStreamsRef.current.set(peerId, stream);
    setRemoteStreams(prev => {
      const next = prev.filter(s => s.peerId !== peerId);
      next.push({ peerId, stream });
      return next;
    });
  }, []);

  const removeRemoteStream = useCallback((peerId) => {
    remoteStreamsRef.current.delete(peerId);
    setRemoteStreams(prev => prev.filter(s => s.peerId !== peerId));
  }, []);

  // Close and forget one peer's connection and stream. Other peers untouched.
  const closePeerConnection = useCallback((peerId) => {
    const pc = peerConnectionsRef.current.get(peerId);
    if (pc) {
      try { pc.close(); } catch (e) { /* already closed */ }
      peerConnectionsRef.current.delete(peerId);
    }
    removeRemoteStream(peerId);
    updatePrimaryConnection();
  }, [removeRemoteStream, updatePrimaryConnection]);

  // Replace the outgoing video track on every peer connection (camera
  // re-acquire, screen share start/stop). The old code only replaced it on
  // the one connection, so other peers kept seeing the old track.
  const replaceVideoTrackOnAllPeers = useCallback((newVideoTrack) => {
    for (const pc of peerConnectionsRef.current.values()) {
      const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
      if (sender) {
        sender.replaceTrack(newVideoTrack).catch(err => {
          console.error('Error replacing video track:', err);
        });
      }
    }
  }, []);

  // Clean up all resources
  const cleanupResources = useCallback(() => {
    // Stop all media tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
    }

    // Close every peer connection and forget every remote stream
    for (const peerId of [...peerConnectionsRef.current.keys()]) {
      closePeerConnection(peerId);
    }
    setRemoteStreams([]);

    // Remove all socket listeners to prevent memory leaks
    socket.off("user-joined");
    socket.off("offer");
    socket.off("answer");
    socket.off("ice-candidate");
    socket.off("room-info");
    socket.off("user-left");
    socket.off("pong");
    socket.off("chat-message");
    socket.off("room-error");
    socket.off("disconnect");
    socket.off("host-command");
    socket.off("participant-updated");
    socket.off("participant-kicked");
    socket.off("room-settings-updated");
    socket.off("host-changed");
  }, [closePeerConnection]);

    // Get media constraints based on quality setting and device selection
    const getMediaConstraints = useCallback((forcedQuality) => {
      const activeQuality = forcedQuality || videoQuality;
      // Define different quality levels
      const qualities = {
        low: {
          video: {
            width: { ideal: 320, max: 480 },
            height: { ideal: 240, max: 360 },
            frameRate: { max: 15 },
            ...(deviceSettings?.videoInput ? { deviceId: { exact: deviceSettings.videoInput } } : {})
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            ...(deviceSettings?.audioInput ? { deviceId: { exact: deviceSettings.audioInput } } : {})
          }
        },
        medium: {
          video: {
            width: { ideal: 640, max: 960 },
            height: { ideal: 480, max: 720 },
            frameRate: { max: 24 },
            ...(deviceSettings?.videoInput ? { deviceId: { exact: deviceSettings.videoInput } } : {})
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            ...(deviceSettings?.audioInput ? { deviceId: { exact: deviceSettings.audioInput } } : {})
          }
        },
        high: {
          video: {
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 720, max: 1080 },
            frameRate: { max: 30 },
            ...(deviceSettings?.videoInput ? { deviceId: { exact: deviceSettings.videoInput } } : {})
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            ...(deviceSettings?.audioInput ? { deviceId: { exact: deviceSettings.audioInput } } : {})
          }
        }
      };
      
      return qualities[activeQuality] || qualities.medium;
    }, [videoQuality, deviceSettings]);

  // Apply bandwidth restrictions based on quality. With no argument it
  // applies to every peer connection; pass one pc to target just that peer.
  const applyBandwidthConstraints = useCallback(async (targetPc) => {
    const pcs = targetPc ? [targetPc] : [...peerConnectionsRef.current.values()];
    for (const pc of pcs) {
      try {
        const senders = pc.getSenders();
        const videoSender = senders.find(sender =>
          sender.track && sender.track.kind === 'video'
        );

        if (!videoSender) continue;

        const parameters = videoSender.getParameters();
        if (!parameters.encodings) {
          parameters.encodings = [{}];
        }

        // Set bitrate limits based on quality
        const maxBitrates = {
          low: 150000,    // 150kbps
          medium: 500000, // 500kbps
          high: 2500000   // 2.5Mbps
        };

        parameters.encodings[0].maxBitrate = maxBitrates[videoQuality];

        // Apply the changes
        await videoSender.setParameters(parameters);
        console.log(`Applied ${videoQuality} bandwidth constraints: ${maxBitrates[videoQuality] / 1000}kbps`);
      } catch (e) {
        console.error('Failed to apply bandwidth constraints:', e);
      }
    }
  }, [videoQuality]);

  // Create a peer connection to one participant. Each peer gets its own
  // connection; creating one must never close another peer's connection
  // (the old code closed peerConnectionRef, which is why a third joiner
  // broke the existing call).
  const createPeerConnection = useCallback((isInitiator, targetId) => {
    console.log(`Creating peer connection to ${targetId}, initiator: ${isInitiator}`);

    // Close any existing connection to THIS peer only
    const existing = peerConnectionsRef.current.get(targetId);
    if (existing) {
      try { existing.close(); } catch (e) { /* already closed */ }
    }

    // Create RTCPeerConnection with optimized STUN/TURN servers
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        // Public TURN servers for traversing difficult NATs
        {
          urls: "turn:openrelay.metered.ca:80",
          username: "openrelayproject",
          credential: "openrelayproject"
        },
        {
          urls: "turn:openrelay.metered.ca:443",
          username: "openrelayproject",
          credential: "openrelayproject"
        }
      ],
      iceCandidatePoolSize: 10,
      // Optimize for connectivity over quality initially
      iceTransportPolicy: 'all',
      bundlePolicy: 'max-bundle'
    });
    peerConnectionsRef.current.set(targetId, pc);
    updatePrimaryConnection();

    // Track connection state changes
    pc.onconnectionstatechange = () => {
      console.log(`Connection state changed for ${targetId}:`, pc.connectionState);
      setConnectionStatus(`Connection: ${pc.connectionState}`);

      // Apply bandwidth constraints when connected
      if (pc.connectionState === 'connected') {
        applyBandwidthConstraints(pc);
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log(`ICE connection state changed for ${targetId}:`, pc.iceConnectionState);

      // Handle ICE connection failures
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        console.warn(`ICE connection to ${targetId} failed or disconnected, may need to restart`);
      }
    };

    pc.onicegatheringstatechange = () => {
      console.log("ICE gathering state:", pc.iceGatheringState);
    };

    pc.onsignalingstatechange = () => {
      console.log("Signaling state:", pc.signalingState);
    };

    // Add local tracks to peer connection
    if (localStreamRef.current) {
      console.log("Adding local tracks to connection");
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    } else {
      console.warn("Local stream not available when creating peer connection");
    }

    // Handle incoming tracks (remote stream for this peer)
    pc.ontrack = (event) => {
      console.log(`Got remote track from ${targetId}:`, event.streams[0].id);
      setRemoteStream(targetId, event.streams[0]);
    };

    // ICE candidate handling
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log("Generated ICE candidate for", targetId);
        socket.emit("ice-candidate", {
          target: targetId,
          candidate: event.candidate,
        });
      } else {
        console.log("All ICE candidates gathered");
      }
    };

    // If we're the initiator, create and send an offer
    if (isInitiator) {
      // Create offer with parameters optimized for low bandwidth
      pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
        voiceActivityDetection: false,
        iceRestart: reconnectAttempt > 0
      })
      .then(offer => {
        // Manipulate SDP for better performance on slow networks
        offer.sdp = optimizeSdpForSlowNetwork(offer.sdp, videoQuality);
        return pc.setLocalDescription(offer);
      })
      .then(() => {
        console.log("Sending offer to", targetId);
        socket.emit("offer", {
          target: targetId,
          offer: pc.localDescription
        });
      })
      .catch(err => {
        console.error("Error creating offer:", err);
        setConnectionStatus(`Offer error: ${err.message}`);
      });
    }
  }, [applyBandwidthConstraints, reconnectAttempt, videoQuality, setRemoteStream, updatePrimaryConnection]);

  // Optimize SDP for slow networks
  const optimizeSdpForSlowNetwork = useCallback((sdp, quality) => {
    if (!sdp) return sdp;
    
    let modifiedSdp = sdp;
    const lines = modifiedSdp.split('\r\n');
    
    // Adjust the video bandwidth based on quality
    const maxBandwidths = {
      low: 150,     // kbps
      medium: 500,   // kbps
      high: 2500     // kbps
    };
    
    const bandwidth = maxBandwidths[quality] || 500;
    
    // Find the video media section
    const videoMLineIndex = lines.findIndex(line => line.startsWith('m=video'));
    if (videoMLineIndex !== -1) {
      // Add bandwidth limitation
      let bandwidthAdded = false;
      
      for (let i = videoMLineIndex; i < lines.length; i++) {
        if (lines[i].startsWith('m=audio') || i === lines.length - 1) {
          // We've reached the end of the video section
          if (!bandwidthAdded) {
            // Add the bandwidth line at the end of the video section
            lines.splice(i, 0, `b=AS:${bandwidth}`);
            bandwidthAdded = true;
          }
          break;
        }
        
        // If there's already a bandwidth line, replace it
        if (lines[i].startsWith('b=AS:')) {
          lines[i] = `b=AS:${bandwidth}`;
          bandwidthAdded = true;
        }
      }
    }
    
    return lines.join('\r\n');
  }, []);

  const setupSocketListeners = useCallback(() => {
    // Remove any existing listeners to avoid duplicates
    socket.off("user-joined");
    socket.off("offer");
    socket.off("answer");
    socket.off("ice-candidate");
    socket.off("room-info");
    socket.off("user-left");
    socket.off("pong");
    socket.off("chat-message");
    socket.off("room-error");
    socket.off("disconnect");
    socket.off("host-command");
    socket.off("participant-updated");
    socket.off("participant-kicked");
    socket.off("room-settings-updated");
    socket.off("host-changed");

    // Handle room error (C-B19)
    socket.on("room-error", ({ message }) => {
      console.error("Room error:", message);
      setConnectionStatus(message || "Error joining room");
      setIsConnected(false);
    });

    // When a new user joins: every existing peer offers to the newcomer, so
    // a room of N ends up with a connection between every pair (mesh).
    socket.on("user-joined", ({ id, name }) => {
      console.log(`User joined: ${name || 'Anonymous'} (${id})`);
      setConnectionStatus(`${name || 'Someone'} joined. Establishing connection...`);

      // Create peer connection as the initiator
      createPeerConnection(true, id);

      // Update participants list (dedupe: a rejoin must not add a second row)
      setParticipants(prev => prev.some(p => p.id === id)
        ? prev
        : [...prev, { id, name: name || 'Anonymous' }]);
    });

    // Receive room information
    socket.on("room-info", ({ participants: roomParticipants, isHost: hostStatus, settings, hostId }) => {
      console.log("Room info received:", roomParticipants);
      setParticipants(roomParticipants);
      setIsHost(hostStatus);
      
      if (settings) {
        setRoomSettings(settings);
      }
      
      // No need to initiate connections to existing peers here: each of
      // them receives our user-joined broadcast and offers to us. Initiating
      // from both sides would create duplicate connections (glare).
    });

    // Receive an offer
    socket.on("offer", async ({ offer, sender }) => {
      console.log(`Received offer from: ${sender}`);
      setConnectionStatus("Received connection offer...");

      try {
        // Create peer connection as the receiver
        createPeerConnection(false, sender);

        const pc = peerConnectionsRef.current.get(sender);
        if (!pc) return;

        // Set the remote description (the offer)
        await pc.setRemoteDescription(new RTCSessionDescription(offer));

        // Create an answer
        const answer = await pc.createAnswer();

        // Optimize SDP for slow networks
        answer.sdp = optimizeSdpForSlowNetwork(answer.sdp, videoQuality);

        await pc.setLocalDescription(answer);

        // Send the answer back to the offering peer
        console.log("Sending answer:", answer);
        socket.emit("answer", { target: sender, answer });
        setConnectionStatus("Connection established");
      } catch (err) {
        console.error("Error handling offer:", err);
        setConnectionStatus(`Connection error: ${err.message}`);
      }
    });

    // An answer must be routed to the connection that sent the offer. The
    // server now includes the sender (see server/index.js answer relay).
    socket.on("answer", async ({ answer, sender }) => {
      try {
        const pc = peerConnectionsRef.current.get(sender);
        if (pc && pc.signalingState !== "closed") {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          setConnectionStatus("Connection established");

          // Apply bandwidth constraints after connection is established
          applyBandwidthConstraints(pc);
        }
      } catch (err) {
        console.error("Error handling answer:", err);
      }
    });

    socket.on("ice-candidate", async ({ candidate, sender }) => {
      try {
        const pc = peerConnectionsRef.current.get(sender);
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch (err) {
        console.error("Error handling ICE candidate:", err);
      }
    });
    
    socket.on("user-left", ({ id }) => {
      setParticipants(prev => prev.filter(p => p.id !== id));
      closePeerConnection(id);
      if (peerConnectionsRef.current.size === 0) {
        setConnectionStatus("Waiting for participants...");
      }
    });

    // The host left and the server picked a new one (Phase 3 item 12).
    // Everyone learns the new host id; only the new host's isHost flips on.
    socket.on("host-changed", ({ hostId }) => {
      console.log(`Host changed: ${hostId}`);
      setIsHost(hostId === socket.id);
    });
    
    socket.on("disconnect", (reason) => {
      console.log(`Socket disconnected: ${reason}`);
      setConnectionStatus(`Connection lost: ${reason}. Attempting to reconnect...`);
    });

    // Add listener for chat messages
    socket.off("chat-message");
    socket.on("chat-message", ({ senderId, senderName, text, timestamp }) => {
      const newMessage = {
        id: `${senderId}-${timestamp}`,
        senderId,
        senderName,
        text,
        timestamp,
        isLocal: senderId === socket.id
      };
      
      setMessages(prev => [...prev, newMessage]);
      
      // Increment unread count if message is from someone else
      if (senderId !== socket.id) {
        setUnreadCount(count => count + 1);
      }
    });

    // Handle host commands
    socket.on("host-command", (command) => {
      console.log("Received host command:", command);
      
      // Add to commands history
      setHostCommands(prev => [...prev, { ...command, timestamp: Date.now() }]);
      
      // Execute command
      switch (command.command) {
        case 'kicked':
          // Handle being kicked - redirect to home
          if (window.location.pathname.includes('/room/')) {
            window.location.href = '/';
          }
          break;
          
        case 'mute':
          if (command.value) {
            // Mute our audio
            if (localStreamRef.current) {
              const audioTracks = localStreamRef.current.getAudioTracks();
              audioTracks.forEach(track => {
                track.enabled = false;
              });
              setIsMuted(true);
            }
          } else {
            // Unmute our audio
            if (localStreamRef.current) {
              const audioTracks = localStreamRef.current.getAudioTracks();
              audioTracks.forEach(track => {
                track.enabled = true;
              });
              setIsMuted(false);
            }
          }
          break;
          
        case 'video':
          if (command.value) {
            // Turn off our video
            if (localStreamRef.current) {
              const videoTracks = localStreamRef.current.getVideoTracks();
              videoTracks.forEach(track => {
                track.enabled = false;
              });
              setIsVideoOff(true);
            }
          } else {
            // Turn on our video
            if (localStreamRef.current) {
              const videoTracks = localStreamRef.current.getVideoTracks();
              videoTracks.forEach(track => {
                track.enabled = true;
              });
              setIsVideoOff(false);
            }
          }
          break;
          
        case 'start-recording':
          // Trigger recording start if we implement this feature
          // This would connect to the chunked recording system
          break;
          
        case 'stop-recording':
          // Trigger recording stop if we implement this feature
          // This would connect to the chunked recording system
          break;
      }
    });

    // Handle participant updates from host actions
    socket.on("participant-updated", (update) => {
      setParticipants(prev => prev.map(p => 
        p.id === update.id ? { ...p, ...update } : p
      ));
    });

    // Handle participant kicked
    socket.on("participant-kicked", ({ id }) => {
      setParticipants(prev => prev.filter(p => p.id !== id));
      closePeerConnection(id);
    });

    // Handle room settings updates
    socket.on("room-settings-updated", ({ settings }) => {
      setRoomSettings(settings);
    });
  }, [createPeerConnection, optimizeSdpForSlowNetwork, videoQuality, applyBandwidthConstraints, closePeerConnection]);

  const setupWebRTC = useCallback(async () => {
    try {
      setConnectionStatus("Accessing media...");
      
      // Get media constraints based on quality setting
      const constraints = getMediaConstraints();
      console.log(`Using ${videoQuality} quality constraints:`, constraints);
      
      let stream = null;
      
      if (!deviceSettings?.isProducer) {
        // Try to get user media with quality-based constraints
        try {
          // Try requested quality first
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          console.warn(`Failed to get media with ${videoQuality} quality:`, err.message);
          
          try {
            // Fall back to low quality
            const lowConstraints = getMediaConstraints('low');
            stream = await navigator.mediaDevices.getUserMedia(lowConstraints);
            setVideoQuality('low');
          } catch (err2) {
            // Last resort: audio only
            console.warn("Failed with low quality, trying audio only:", err2.message);
            const audioConstraints = {
              audio: deviceSettings?.audioInput ? { deviceId: { exact: deviceSettings.audioInput } } : true
            };
            stream = await navigator.mediaDevices.getUserMedia(audioConstraints);
            setIsVideoOff(true);
          }
        }
      }
      
      localStreamRef.current = stream;
      
      if (stream) {
        // Apply initial mute/video settings from lobby
        if (deviceSettings?.isMutedInitial) {
          stream.getAudioTracks().forEach(t => t.enabled = false);
          setIsMuted(true);
        }
        if (deviceSettings?.isVideoOffInitial) {
          stream.getVideoTracks().forEach(t => t.enabled = false);
          setIsVideoOff(true);
        }
      } else {
        // Producer is always muted and video off functionally
        setIsMuted(true);
        setIsVideoOff(true);
      }
      
      // Setup socket event listeners
      setupSocketListeners();
      
      // Join the room with user information
      setConnectionStatus("Joining room...");
      socket.emit("join-room", { roomId, userName, deviceId: deviceId || getDeviceId(), token: getSessionToken() });
      
      // Set up periodic keep-alive pings
      const pingInterval = setInterval(() => {
        if (socket.connected) {
          socket.emit("ping", { roomId });
        }
      }, 20000);
      
      // Store ping interval for cleanup
      window.pingInterval = pingInterval;
      
      setIsConnected(true);
    } catch (error) {
      console.error("Failed to setup WebRTC:", error);
      setConnectionStatus(`Error: ${error.message}`);
    }
  }, [roomId, userName, setupSocketListeners, getMediaConstraints, videoQuality]);

  // Handle changes to video quality
  useEffect(() => {
    if (isConnected && peerConnectionsRef.current.size > 0) {
      console.log(`Video quality changed to ${videoQuality}, applying constraints`);
      applyBandwidthConstraints();
    }
  }, [videoQuality, isConnected, applyBandwidthConstraints]);

  // Monitor connection state for reconnection attempts, per peer
  useEffect(() => {
    const connectionStateCheck = setInterval(() => {
      // Iterate a copy: the loop closes entries and may add new ones.
      for (const [peerId, pc] of [...peerConnectionsRef.current.entries()]) {
        if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'disconnected' ||
          pc.iceConnectionState === 'failed' ||
          pc.iceConnectionState === 'disconnected'
        ) {
          console.log(`Connection to ${peerId} appears to be failing, attempting to reconnect`);
          closePeerConnection(peerId);
          setReconnectAttempt(prev => prev + 1);
          // Polite-peer rule: only the side with the lower socket id
          // re-initiates, so both sides don't send offers at once (glare).
          // The other side answers the new offer.
          if (socket.id < peerId) {
            createPeerConnection(true, peerId);
          }
        }
      }
    }, 5000);

    return () => clearInterval(connectionStateCheck);
  }, [createPeerConnection, closePeerConnection]);

  // Initialize WebRTC connection
  useEffect(() => {
    // Ensure socket connection
    if (socket.disconnected) {
      console.log("Socket disconnected, reconnecting...");
      socket.connect();
    }
    
    // Initialize WebRTC
    setupWebRTC();
    
    // Handle window beforeunload to properly disconnect
    const handleBeforeUnload = () => {
      cleanupResources();
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);

    // Setup socket reconnection
    socket.io.on("reconnect", () => {
      console.log("Socket reconnected, rejoining room");
      if (roomId && userName) {
        socket.emit("join-room", { roomId, userName, deviceId, token: getSessionToken() });
      }
    });
    
    // Cleanup on unmount
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      cleanupResources();
      
      // Clear any intervals
      if (window.pingInterval) {
        clearInterval(window.pingInterval);
      }
    };
  }, [roomId, userName, setupWebRTC, cleanupResources, deviceId]);

  const forceReconnect = useCallback(() => {
    cleanupResources();
    setReconnectAttempt(prev => prev + 1);
    setupWebRTC();
  }, [cleanupResources, setupWebRTC]);

  const toggleMute = useCallback(() => {
    if (localStreamRef.current) {
      const audioTracks = localStreamRef.current.getAudioTracks();
      audioTracks.forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
    }
  }, [isMuted]);

  const toggleVideo = useCallback(() => {
    if (localStreamRef.current) {
      const videoTracks = localStreamRef.current.getVideoTracks();
      
      // If we're turning video back on, handle it specially
      if (isVideoOff) {
        // First enable all video tracks
        videoTracks.forEach(track => {
          track.enabled = true;
        });
        
        // If no video tracks or they're ended, try to get a new video stream
        const hasActiveVideoTrack = videoTracks.some(track => track.readyState === 'live');
        
        if (videoTracks.length === 0 || !hasActiveVideoTrack) {
          // Try to get a new video stream
          const constraints = {
            video: deviceSettings?.videoInput ? { deviceId: { exact: deviceSettings.videoInput } } : true
          };
          navigator.mediaDevices.getUserMedia(constraints)
            .then(newStream => {
              // Add new video track to existing stream
              const newVideoTrack = newStream.getVideoTracks()[0];
              if (newVideoTrack) {
                // Replace the video track on every peer connection
                console.log('Replacing video track on all peer connections');
                replaceVideoTrackOnAllPeers(newVideoTrack);
                
                // Remove any existing video tracks from local stream
                videoTracks.forEach(track => {
                  track.stop(); // Stop the track
                  localStreamRef.current.removeTrack(track);
                });
                
                // Add the new video track to local stream
                localStreamRef.current.addTrack(newVideoTrack);
                
                console.log('Successfully added new video track to local stream');
              }
            })
            .catch(err => {
              console.error('Failed to get new video stream:', err);
              // Revert video off state if we can't get a new stream
              setIsVideoOff(true);
              return;
            });
        }
      } else {
        // Simply disable existing tracks when turning off video
        videoTracks.forEach(track => {
          track.enabled = false;
        });
      }
      
      // Update state to reflect new video status
      setIsVideoOff(!isVideoOff);
    }
  }, [isVideoOff, replaceVideoTrackOnAllPeers]);

  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharing && screenStream) {
      screenStream.getTracks().forEach(t => t.stop());
      setScreenStream(null);
      setIsScreenSharing(false);
      
      // Restore original camera track on every peer connection
      if (localStreamRef.current) {
        const videoTrack = localStreamRef.current.getVideoTracks()[0];
        if (videoTrack) {
          replaceVideoTrackOnAllPeers(videoTrack);
        }
      }
    } else {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        setScreenStream(stream);
        setIsScreenSharing(true);
        
        // Handle browser "Stop sharing" button
        stream.getVideoTracks()[0].onended = () => {
          setScreenStream(null);
          setIsScreenSharing(false);
          if (localStreamRef.current) {
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (videoTrack) {
              replaceVideoTrackOnAllPeers(videoTrack);
            }
          }
        };

        // Replace video track on every peer connection
        replaceVideoTrackOnAllPeers(stream.getVideoTracks()[0]);
      } catch (err) {
        console.error("Error sharing screen", err);
      }
    }
  }, [isScreenSharing, screenStream, replaceVideoTrackOnAllPeers]);

  // Function to set video quality explicitly
  const setVideoQualityManually = useCallback((quality) => {
    if (quality === videoQuality) return;
    
    console.log(`Manually changing video quality to ${quality}`);
    setVideoQuality(quality);
  }, [videoQuality]);

  // Function to send chat messages
  const sendMessage = useCallback((text) => {
    if (!text.trim() || !socket.connected) return;
    
    const timestamp = Date.now();
    
    // Emit the message to the server
    socket.emit("chat-message", {
      roomId,
      text,
      timestamp
    });
    
    // No need to add to local state here as the server will broadcast it back to everyone including sender
  }, [roomId]);
  
  // Mark all messages as read
  const markMessagesAsRead = useCallback(() => {
    setUnreadCount(0);
  }, []);

  // Handle participant actions as host
  const removeParticipant = useCallback((participantId) => {
    if (!isHost) return;
    
    setParticipants(prev => prev.filter(p => p.id !== participantId));
  }, [isHost]);

  const muteParticipant = useCallback((participantId, muted) => {
    if (!isHost) return;
    
    setParticipants(prev => prev.map(p => 
      p.id === participantId ? { ...p, isMuted: muted } : p
    ));
  }, [isHost]);

  const disableParticipantVideo = useCallback((participantId, disabled) => {
    if (!isHost) return;
    
    setParticipants(prev => prev.map(p => 
      p.id === participantId ? { ...p, isVideoOff: disabled } : p
    ));
  }, [isHost]);

  const startRecordingForAll = useCallback(() => {
    if (!isHost) return;
    
    // Logic will be handled by server and host-command listeners
    console.log('Starting recording for all participants');
  }, [isHost]);

  const stopRecordingForAll = useCallback(() => {
    if (!isHost) return;
    
    // Logic will be handled by server and host-command listeners
    console.log('Stopping recording for all participants');
  }, [isHost]);

  const updateRoomSettings = useCallback((newSettings) => {
    if (!isHost) return;
    
    setRoomSettings(prev => ({ ...prev, ...newSettings }));
  }, [isHost]);
  
  // Make sure your return statement includes all necessary properties
  return {
    isConnected,
    connectionStatus,
    reconnectAttempt,
    localStream: localStreamRef.current,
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
    setVideoQuality: setVideoQualityManually,
    // Chat related properties
    messages,
    unreadCount,
    sendMessage,
    markMessagesAsRead,
    // Host related properties
    isHost,
    roomSettings,
    hostCommands,
    removeParticipant,
    muteParticipant,
    disableParticipantVideo,
    startRecordingForAll,
    stopRecordingForAll,
    updateRoomSettings
  };
}

