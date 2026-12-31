"use client";

import { useEffect, useRef, useState, useCallback } from 'react';
import socket from '../utils/socket';
import { getSessionToken } from '../utils/auth';

export default function useWebRTC(roomId, userName, deviceSettings = {}, guestInviteToken = null) {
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
  const [hasJoinedRoom, setHasJoinedRoom] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Initializing...");
  const [joinTimedOut, setJoinTimedOut] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [mediaWarning, setMediaWarning] = useState(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [participants, setParticipants] = useState([]);
  const [roomTitle, setRoomTitle] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [videoQuality, setVideoQuality] = useState('medium'); // low, medium, high
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  // State mirror of localStreamRef so the local tile re-renders (and
  // re-attaches srcObject) when the stream is acquired or replaced.
  const [localStream, setLocalStream] = useState(null);
  const setLocalStreamBoth = useCallback((stream) => {
    localStreamRef.current = stream;
    setLocalStream(stream);
  }, []);
  const [screenStream, setScreenStream] = useState(null);

  // Refs that avoid re-running the main join effect when state updates
  const videoQualityRef = useRef(videoQuality);
  videoQualityRef.current = videoQuality;
  const reconnectAttemptRef = useRef(reconnectAttempt);
  reconnectAttemptRef.current = reconnectAttempt;
  const deviceSettingsRef = useRef(deviceSettings);
  deviceSettingsRef.current = deviceSettings;
  const guestInviteTokenRef = useRef(guestInviteToken);
  guestInviteTokenRef.current = guestInviteToken;
  const pingIntervalRef = useRef(null);
  const joinTimeoutRef = useRef(null);
  const hasJoinedRoomRef = useRef(false);
  
  // Add state for chat messages
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  
  // Host-related state
  const [isHost, setIsHost] = useState(false);
  const [isGuest, setIsGuest] = useState(Boolean(guestInviteToken));
  const [hasGuestInvite, setHasGuestInvite] = useState(false);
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
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (joinTimeoutRef.current) {
      clearTimeout(joinTimeoutRef.current);
      joinTimeoutRef.current = null;
    }
    hasJoinedRoomRef.current = false;

    // Stop all media tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      setLocalStreamBoth(null);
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
    socket.off("room-title-updated");
    socket.off("user-left");
    socket.off("pong");
    socket.off("chat-message");
    socket.off("room-error");
    socket.off("disconnect");
    socket.off("connect_error");
    socket.off("host-command");
    socket.off("participant-updated");
    socket.off("participant-kicked");
    socket.off("room-settings-updated");
    socket.off("host-changed");
    socket.off("guest-invite-updated");
  }, [closePeerConnection, setLocalStreamBoth]);

    // Get media constraints based on quality setting and device selection
    const getMediaConstraints = useCallback((forcedQuality, options = {}) => {
      const activeQuality = forcedQuality || videoQualityRef.current;
      const settings = deviceSettingsRef.current || {};
      const includeVideo = options.video !== false;
      const includeAudio = options.audio !== false;
      // Define different quality levels
      const videoQualities = {
        low: {
          width: { ideal: 320, max: 480 },
          height: { ideal: 240, max: 360 },
          frameRate: { max: 15 },
          ...(settings.videoInput ? { deviceId: { exact: settings.videoInput } } : {})
        },
        medium: {
          width: { ideal: 640, max: 960 },
          height: { ideal: 480, max: 720 },
          frameRate: { max: 24 },
          ...(settings.videoInput ? { deviceId: { exact: settings.videoInput } } : {})
        },
        high: {
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { max: 30 },
          ...(settings.videoInput ? { deviceId: { exact: settings.videoInput } } : {})
        }
      };

      const audioConfig = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(settings.audioInput ? { deviceId: { exact: settings.audioInput } } : {})
      };

      return {
        video: includeVideo ? (videoQualities[activeQuality] || videoQualities.medium) : false,
        audio: includeAudio ? audioConfig : false
      };
    }, []);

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
        iceRestart: reconnectAttemptRef.current > 0
      })
      .then(offer => {
        // Manipulate SDP for better performance on slow networks
        offer.sdp = optimizeSdpForSlowNetwork(offer.sdp, videoQualityRef.current);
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
  }, [applyBandwidthConstraints, setRemoteStream, updatePrimaryConnection]);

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
    socket.off("room-title-updated");
    socket.off("user-left");
    socket.off("pong");
    socket.off("chat-message");
    socket.off("room-error");
    socket.off("disconnect");
    socket.off("connect_error");
    socket.off("host-command");
    socket.off("participant-updated");
    socket.off("participant-kicked");
    socket.off("room-settings-updated");
    socket.off("host-changed");
    socket.off("guest-invite-updated");

    // Handle room error (C-B19)
    socket.on("room-error", ({ message }) => {
      console.error("Room error:", message);
      if (joinTimeoutRef.current) {
        clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      setJoinTimedOut(false);
      setJoinError(message || "Error joining room");
      setConnectionStatus(message || "Error joining room");
      setIsConnected(false);
    });

    socket.on("connect_error", (err) => {
      console.error("Socket connect error:", err);
      setConnectionStatus("Cannot reach studio server — retrying...");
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
    socket.on("room-info", ({ participants: roomParticipants, isHost: hostStatus, isGuest: guestStatus, hasGuestInvite: inviteActive, settings, title }) => {
      console.log("Room info received:", roomParticipants);
      if (joinTimeoutRef.current) {
        clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      hasJoinedRoomRef.current = true;
      setHasJoinedRoom(true);
      setJoinTimedOut(false);
      setJoinError(null);
      setIsConnected(true);
      setParticipants(roomParticipants);
      setIsHost(Boolean(hostStatus));
      setIsGuest(Boolean(guestStatus));
      setHasGuestInvite(Boolean(inviteActive));
      setRoomTitle(title || "");
      setConnectionStatus(
        roomParticipants.length > 1
          ? `Connected to studio (${roomParticipants.length} participants)`
          : "Connected — Waiting for participants to join"
      );

      if (settings) {
        setRoomSettings(settings);
      }

      // No need to initiate connections to existing peers here: each of
      // them receives our user-joined broadcast and offers to us. Initiating
      // from both sides would create duplicate connections (glare).
    });

    socket.on("room-title-updated", ({ title }) => {
      setRoomTitle(title || "");
    });

    socket.on("guest-invite-updated", ({ hasGuestInvite: active }) => {
      setHasGuestInvite(Boolean(active));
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
        answer.sdp = optimizeSdpForSlowNetwork(answer.sdp, videoQualityRef.current);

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
  }, [createPeerConnection, optimizeSdpForSlowNetwork, applyBandwidthConstraints, closePeerConnection]);

  // Bounded getUserMedia call so blocked or slow hardware prompts cannot wedge join indefinitely.
  const acquireMediaWithTimeout = useCallback((constraints, timeoutMs = 4500) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return Promise.reject(new Error('Camera and microphone APIs are unavailable in this browser'));
    }
    let timer;
    return Promise.race([
      navigator.mediaDevices.getUserMedia(constraints).finally(() => clearTimeout(timer)),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Timed out waiting for camera or microphone access'));
        }, timeoutMs);
      })
    ]);
  }, []);

  const setupWebRTC = useCallback(async () => {
    const settings = deviceSettingsRef.current || {};
    try {
      setJoinError(null);
      setJoinTimedOut(false);
      setMediaWarning(null);
      setConnectionStatus("Checking camera & microphone...");

      let stream = null;
      let fallbackReason = null;

      if (!settings.isProducer) {
        const wantVideo = !settings.isVideoOffInitial;
        const wantAudio = !settings.isMutedInitial;

        if (settings.mediaUnavailable && !wantVideo && !wantAudio) {
          fallbackReason = "Camera and microphone were off/unavailable — joined in listen-only mode.";
        } else if (!wantVideo && !wantAudio) {
          // Both toggled off in lobby: try lightweight audio probe only if devices exist, otherwise skip cleanly
          try {
            stream = await acquireMediaWithTimeout(getMediaConstraints(undefined, { video: false, audio: true }), 2500);
          } catch (err) {
            fallbackReason = "Joined with mic and camera off (no media permission required until you unmute).";
          }
        } else if (!wantVideo && wantAudio) {
          try {
            stream = await acquireMediaWithTimeout(getMediaConstraints(undefined, { video: false, audio: true }), 4000);
          } catch (err) {
            fallbackReason = "Microphone unavailable — joined in listen-only mode. Check browser permissions to unmute.";
          }
        } else {
          // Video requested (with or without audio)
          try {
            stream = await acquireMediaWithTimeout(getMediaConstraints(undefined, { video: true, audio: wantAudio }), 4500);
          } catch (err) {
            console.warn(`Failed to get media with ${videoQualityRef.current} quality:`, err.message);
            try {
              stream = await acquireMediaWithTimeout(getMediaConstraints('low', { video: true, audio: wantAudio }), 3500);
              setVideoQuality('low');
            } catch (err2) {
              console.warn("Failed with low quality, trying audio-only:", err2.message);
              if (wantAudio) {
                try {
                  stream = await acquireMediaWithTimeout(getMediaConstraints(undefined, { video: false, audio: true }), 3500);
                  fallbackReason = "Camera unavailable — joined with audio only.";
                } catch (err3) {
                  console.warn("Audio-only media also unavailable, joining without local media:", err3.message);
                  fallbackReason = "Camera and microphone unavailable — joined without local media. Check permissions or devices.";
                }
              } else {
                fallbackReason = "Camera unavailable — joined without local media.";
              }
            }
          }
        }
      }

      setLocalStreamBoth(stream);

      if (stream) {
        const audioTracks = stream.getAudioTracks();
        const videoTracks = stream.getVideoTracks();

        if (settings.isMutedInitial || audioTracks.length === 0) {
          audioTracks.forEach(t => { t.enabled = false; });
          setIsMuted(true);
        } else {
          setIsMuted(false);
        }

        if (settings.isVideoOffInitial || videoTracks.length === 0) {
          videoTracks.forEach(t => { t.enabled = false; });
          setIsVideoOff(true);
        } else {
          setIsVideoOff(false);
        }
      } else {
        setIsMuted(true);
        setIsVideoOff(true);
      }

      if (fallbackReason) {
        setMediaWarning(fallbackReason);
      }

      // Setup socket event listeners before joining
      setupSocketListeners();

      const emitJoin = () => {
        setConnectionStatus("Joining room...");
        const inviteToken = guestInviteTokenRef.current;
        socket.emit("join-room", {
          roomId,
          userName,
          deviceId: deviceId || getDeviceId(),
          token: inviteToken ? undefined : getSessionToken(),
          inviteToken: inviteToken || undefined
        });
      };

      if (joinTimeoutRef.current) {
        clearTimeout(joinTimeoutRef.current);
      }
      joinTimeoutRef.current = setTimeout(() => {
        if (!hasJoinedRoomRef.current) {
          setJoinTimedOut(true);
          setConnectionStatus("Still trying to join the studio — verify the server is running and you are signed in.");
        }
      }, 8000);

      if (socket.connected) {
        emitJoin();
      } else {
        setConnectionStatus("Connecting to studio server...");
        socket.once("connect", emitJoin);
        if (socket.disconnected) {
          socket.connect();
        }
      }

      // Set up periodic keep-alive pings
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
      }
      pingIntervalRef.current = setInterval(() => {
        if (socket.connected) {
          socket.emit("ping", { roomId });
        }
      }, 20000);

      // Render studio UI right away so ConnectionStatus + troubleshooting are visible
      // instead of stranding the user on a full-page spinner.
      setIsConnected(true);
    } catch (error) {
      console.error("Failed to setup WebRTC:", error);
      setJoinError(error.message || "Failed to connect to studio");
      setConnectionStatus(`Error: ${error.message}`);
    }
  }, [roomId, userName, deviceId, getDeviceId, setupSocketListeners, getMediaConstraints, acquireMediaWithTimeout, setLocalStreamBoth]);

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
    const handleSocketReconnect = () => {
      console.log("Socket reconnected, rejoining room");
      if (roomId && userName) {
        const inviteToken = guestInviteTokenRef.current;
        socket.emit("join-room", {
          roomId,
          userName,
          deviceId: deviceId || getDeviceId(),
          token: inviteToken ? undefined : getSessionToken(),
          inviteToken: inviteToken || undefined
        });
      }
    };
    socket.io.on("reconnect", handleSocketReconnect);
    
    // Cleanup on unmount
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      socket.io.off("reconnect", handleSocketReconnect);
      if (hasJoinedRoomRef.current && socket.connected) {
        socket.emit("leave-room", { roomId });
      }
      cleanupResources();
    };
  }, [roomId, userName, setupWebRTC, cleanupResources, deviceId, getDeviceId]);

  const forceReconnect = useCallback(() => {
    cleanupResources();
    setReconnectAttempt(prev => prev + 1);
    setupWebRTC();
  }, [cleanupResources, setupWebRTC]);

  const leaveRoom = useCallback(() => {
    if (socket.connected && roomId) {
      socket.emit("leave-room", { roomId });
    }
    cleanupResources();
  }, [roomId, cleanupResources]);

  const updateRoomTitle = useCallback((nextTitle) => {
    if (!isHost || typeof nextTitle !== 'string') return;
    const trimmed = nextTitle.trim().slice(0, 80);
    setRoomTitle(trimmed);
    if (socket.connected) {
      socket.emit("update-room-title", { roomId, title: trimmed });
    }
  }, [isHost, roomId]);

  const toggleMute = useCallback(async () => {
    if (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0) {
      if (!isMuted) {
        setIsMuted(true);
        return;
      }
      try {
        const audioStream = await acquireMediaWithTimeout(getMediaConstraints(undefined, { video: false, audio: true }), 4000);
        const audioTrack = audioStream.getAudioTracks()[0];
        if (!localStreamRef.current) {
          setLocalStreamBoth(new MediaStream());
        }
        if (audioTrack) {
          localStreamRef.current.addTrack(audioTrack);
          for (const pc of peerConnectionsRef.current.values()) {
            pc.addTrack(audioTrack, localStreamRef.current);
          }
          setIsMuted(false);
          setMediaWarning(null);
        }
      } catch (err) {
        setMediaWarning("Cannot unmute: no microphone access or device detected.");
      }
      return;
    }

    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach(track => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, [isMuted, acquireMediaWithTimeout, getMediaConstraints, setLocalStreamBoth]);

  const toggleVideo = useCallback(async () => {
    const settings = deviceSettingsRef.current || {};
    if (!localStreamRef.current) {
      if (!isVideoOff) {
        setIsVideoOff(true);
        return;
      }
      try {
        const newStream = await acquireMediaWithTimeout(getMediaConstraints(undefined, { video: true, audio: false }), 4000);
        const newVideoTrack = newStream.getVideoTracks()[0];
        if (newVideoTrack) {
          setLocalStreamBoth(newStream);
          setIsVideoOff(false);
          setMediaWarning(null);
        }
      } catch (err) {
        setMediaWarning("Cannot turn on camera: no camera access or device detected.");
      }
      return;
    }

    const videoTracks = localStreamRef.current.getVideoTracks();
    if (isVideoOff) {
      const hasActiveVideoTrack = videoTracks.some(track => track.readyState === 'live');
      if (videoTracks.length === 0 || !hasActiveVideoTrack) {
        const constraints = {
          video: settings.videoInput ? { deviceId: { exact: settings.videoInput } } : true
        };
        try {
          const newStream = await acquireMediaWithTimeout(constraints, 4000);
          const newVideoTrack = newStream.getVideoTracks()[0];
          if (newVideoTrack) {
            replaceVideoTrackOnAllPeers(newVideoTrack);
            videoTracks.forEach(track => {
              track.stop();
              localStreamRef.current.removeTrack(track);
            });
            localStreamRef.current.addTrack(newVideoTrack);
            setIsVideoOff(false);
            setMediaWarning(null);
          }
        } catch (err) {
          console.error('Failed to get new video stream:', err);
          setMediaWarning("Cannot turn on camera: no camera access or device detected.");
          setIsVideoOff(true);
        }
      } else {
        videoTracks.forEach(track => {
          track.enabled = true;
        });
        setIsVideoOff(false);
      }
    } else {
      videoTracks.forEach(track => {
        track.enabled = false;
      });
      setIsVideoOff(true);
    }
  }, [isVideoOff, replaceVideoTrackOnAllPeers, acquireMediaWithTimeout, getMediaConstraints, setLocalStreamBoth]);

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
    setVideoQuality: setVideoQualityManually,
    // Chat related properties
    messages,
    unreadCount,
    sendMessage,
    markMessagesAsRead,
    // Host related properties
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
  };
}

