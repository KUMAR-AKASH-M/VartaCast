"use client";

import { useEffect, useRef, useState, useCallback } from 'react';
import socket from '../utils/socket';

export default function useWebRTC(roomId, userName, deviceSettings = {}) {
  // Refs for media elements
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const remotePeerIdRef = useRef(null);
  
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
  
  // Generate a consistent device ID for host persistence safely without breaking SSR
  const getDeviceId = useCallback(() => {
    if (typeof window === 'undefined') return '';
    const existingId = localStorage.getItem('deviceId');
    if (existingId) return existingId;
    
    const newId = `device-${Math.random().toString(36).substring(2, 15)}`;
    localStorage.setItem('deviceId', newId);
    return newId;
  }, []);
  
  const [deviceId, setDeviceId] = useState('');

  useEffect(() => {
    setDeviceId(getDeviceId());
  }, [getDeviceId]);

  // Clean up all resources
  const cleanupResources = useCallback(() => {
    // Stop all media tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
    }
    
    // Close peer connection
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
    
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
  }, []);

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

  // Apply bandwidth restrictions based on quality
  const applyBandwidthConstraints = useCallback(async () => {
    if (!peerConnectionRef.current) return;
    
    try {
      const senders = peerConnectionRef.current.getSenders();
      const videoSender = senders.find(sender => 
        sender.track && sender.track.kind === 'video'
      );
      
      if (!videoSender) return;
      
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
  }, [videoQuality]);

  // Create peer connection with optimized settings
  const createPeerConnection = useCallback((isInitiator, targetId) => {
    console.log(`Creating peer connection, initiator: ${isInitiator}`);
    
    // Close any existing connection
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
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
    peerConnectionRef.current = pc;

    // Track connection state changes
    pc.onconnectionstatechange = () => {
      console.log("Connection state changed:", pc.connectionState);
      setConnectionStatus(`Connection: ${pc.connectionState}`);
      
      // Apply bandwidth constraints when connected
      if (pc.connectionState === 'connected') {
        applyBandwidthConstraints();
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log("ICE connection state changed:", pc.iceConnectionState);
      
      // Handle ICE connection failures
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        console.warn("ICE connection failed or disconnected, may need to restart");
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

    // Handle incoming tracks (remote stream)
    pc.ontrack = (event) => {
      console.log("Got remote track:", event.streams[0].id);
      remoteStreamRef.current = event.streams[0];
      setParticipants(prev => [...prev]); // Force re-render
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
  }, [applyBandwidthConstraints, reconnectAttempt, videoQuality]);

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

    // Handle room error (C-B19)
    socket.on("room-error", ({ message }) => {
      console.error("Room error:", message);
      setConnectionStatus(message || "Error joining room");
      setIsConnected(false);
    });

    // When a new user joins
    socket.on("user-joined", ({ id, name }) => {
      console.log(`User joined: ${name || 'Anonymous'} (${id})`);
      setConnectionStatus(`${name || 'Someone'} joined. Establishing connection...`);
      
      // Store the remote peer ID for potential reconnection
      remotePeerIdRef.current = id;
      
      // Create peer connection as the initiator
      createPeerConnection(true, id);
      
      // Update participants list
      setParticipants(prev => [...prev, { id, name: name || 'Anonymous' }]);
    });

    // Receive room information
    socket.on("room-info", ({ participants: roomParticipants, isHost: hostStatus, settings, hostId }) => {
      console.log("Room info received:", roomParticipants);
      setParticipants(roomParticipants);
      setIsHost(hostStatus);
      
      if (settings) {
        setRoomSettings(settings);
      }
      
      // Find potential existing peers to connect with
      const remotePeers = roomParticipants.filter(p => p.id !== socket.id);
      if (remotePeers.length > 0) {
        console.log("Found existing peers in the room:", remotePeers);
        // Store the first remote peer ID for potential reconnection
        remotePeerIdRef.current = remotePeers[0].id;
      }
    });

    // Receive an offer
    socket.on("offer", async ({ offer, sender }) => {
      console.log(`Received offer from: ${sender}`);
      setConnectionStatus("Received connection offer...");
      
      try {
        // Store the remote peer ID for potential reconnection
        remotePeerIdRef.current = sender;
        
        // Create peer connection as the receiver
        createPeerConnection(false, sender);
        
        // Set the remote description (the offer)
        await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(offer));
        
        // Create an answer
        const answer = await peerConnectionRef.current.createAnswer();
        
        // Optimize SDP for slow networks
        answer.sdp = optimizeSdpForSlowNetwork(answer.sdp, videoQuality);
        
        await peerConnectionRef.current.setLocalDescription(answer);
        
        // Send the answer back to the offering peer
        console.log("Sending answer:", answer);
        socket.emit("answer", { target: sender, answer });
        setConnectionStatus("Connection established");
      } catch (err) {
        console.error("Error handling offer:", err);
        setConnectionStatus(`Connection error: ${err.message}`);
      }
    });

    socket.on("answer", async ({ answer }) => {
      try {
        if (peerConnectionRef.current && peerConnectionRef.current.signalingState !== "closed") {
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(answer));
          setConnectionStatus("Connection established");
          
          // Apply bandwidth constraints after connection is established
          applyBandwidthConstraints();
        }
      } catch (err) {
        console.error("Error handling answer:", err);
      }
    });
    
    socket.on("ice-candidate", async ({ candidate }) => {
      try {
        if (peerConnectionRef.current && peerConnectionRef.current.remoteDescription) {
          await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch (err) {
        console.error("Error handling ICE candidate:", err);
      }
    });
    
    socket.on("user-left", ({ id }) => {
      setParticipants(prev => prev.filter(p => p.id !== id));
      
      if (remotePeerIdRef.current === id) {
        remotePeerIdRef.current = null;
        remoteStreamRef.current = null;
        setConnectionStatus("Remote peer disconnected");
      }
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
    });

    // Handle room settings updates
    socket.on("room-settings-updated", ({ settings }) => {
      setRoomSettings(settings);
    });
  }, [createPeerConnection, optimizeSdpForSlowNetwork, videoQuality, applyBandwidthConstraints]);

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
      socket.emit("join-room", { roomId, userName, deviceId: deviceId || getDeviceId() });
      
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
    if (isConnected && peerConnectionRef.current) {
      console.log(`Video quality changed to ${videoQuality}, applying constraints`);
      applyBandwidthConstraints();
    }
  }, [videoQuality, isConnected, applyBandwidthConstraints]);

  // Monitor connection state for reconnection attempts
  useEffect(() => {
    const connectionStateCheck = setInterval(() => {
      const pc = peerConnectionRef.current;
      if (pc && remotePeerIdRef.current) {
        if (
          (pc.connectionState === 'failed' || 
           pc.connectionState === 'disconnected' ||
           pc.iceConnectionState === 'failed' ||
           pc.iceConnectionState === 'disconnected')
        ) {
          console.log("Connection appears to be failing, attempting to reconnect");
          pc.close();
          peerConnectionRef.current = null;
          setReconnectAttempt(prev => prev + 1);
          createPeerConnection(true, remotePeerIdRef.current);
        }
      }
    }, 5000);

    return () => clearInterval(connectionStateCheck);
  }, [createPeerConnection]);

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
        socket.emit("join-room", { roomId, userName, deviceId });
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
                // Replace the existing video track if there is one
                if (peerConnectionRef.current) {
                  const sender = peerConnectionRef.current.getSenders()
                    .find(s => s.track && s.track.kind === 'video');
                  
                  if (sender) {
                    console.log('Replacing video track in RTCPeerConnection');
                    sender.replaceTrack(newVideoTrack).catch(err => {
                      console.error('Error replacing video track:', err);
                    });
                  }
                }
                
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
  }, [isVideoOff]);

  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharing && screenStream) {
      screenStream.getTracks().forEach(t => t.stop());
      setScreenStream(null);
      setIsScreenSharing(false);
      
      // Restore original camera track
      if (peerConnectionRef.current && localStreamRef.current) {
        const sender = peerConnectionRef.current.getSenders().find(s => s?.track?.kind === 'video');
        const videoTrack = localStreamRef.current.getVideoTracks()[0];
        if (sender && videoTrack) {
          sender.replaceTrack(videoTrack).catch(e => console.error("Error restoring track", e));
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
          if (peerConnectionRef.current && localStreamRef.current) {
            const sender = peerConnectionRef.current.getSenders().find(s => s?.track?.kind === 'video');
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (sender && videoTrack) {
              sender.replaceTrack(videoTrack).catch(e => console.error("Error restoring track", e));
            }
          }
        };

        // Replace video track for remote peer
        if (peerConnectionRef.current) {
          const sender = peerConnectionRef.current.getSenders().find(s => s?.track?.kind === 'video');
          if (sender) {
            sender.replaceTrack(stream.getVideoTracks()[0]).catch(e => console.error("Error replacing track", e));
          }
        }
      } catch (err) {
        console.error("Error sharing screen", err);
      }
    }
  }, [isScreenSharing, screenStream]);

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
    remoteStream: remoteStreamRef.current,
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
