"use client";

import { useState, useEffect, useRef, useCallback } from 'react';

export default function useAudioProcessor(tracks = []) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [audioNodes, setAudioNodes] = useState({});
  
  // References
  const audioContextRef = useRef(null);
  const trackSourcesRef = useRef({});
  const gainNodesRef = useRef({});
  const mediaElementsRef = useRef({});
  const startTimeRef = useRef(null);
  const animationFrameRef = useRef(null);
  const processingStateRef = useRef({ initialized: false });
  
  // Initialize audio context and nodes
  useEffect(() => {
    // Safari support requires window.webkitAudioContext fallback
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    
    return () => {
      if (audioContextRef.current) {
        // Cancel animation frame if active
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
        
        // Close audio context on unmount
        audioContextRef.current.close();
      }
    };
  }, []);

  // Set up or update audio graph when tracks change
  useEffect(() => {
    if (!audioContextRef.current || tracks.length === 0) return;
    
    const setupAudioGraph = async () => {
      setIsLoading(true);
      const ctx = audioContextRef.current;
      
      // Resume audio context if suspended (needed for browser autoplay restrictions)
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      
      // Clean up previous sources and nodes
      Object.values(trackSourcesRef.current).forEach(source => {
        if (source && typeof source.disconnect === 'function') {
          source.disconnect();
        }
      });
      
      trackSourcesRef.current = {};
      gainNodesRef.current = {};
      mediaElementsRef.current = {};
      
      // Find max duration among all tracks
      let maxDuration = 0;
      
      // Create new nodes for each track
      const newAudioNodes = {};
      
      for (const track of tracks) {
        if (!track.url) continue;
        
        try {
          // Create media element (audio or video)
          const element = document.createElement(track.type === 'video' ? 'video' : 'audio');
          element.crossOrigin = 'anonymous';
          element.src = track.url;
          element.preload = 'auto';
          
          // Create media element source
          const source = ctx.createMediaElementSource(element);
          
          // Create gain node for volume control
          const gainNode = ctx.createGain();
          gainNode.gain.value = track.initialVolume || 1;
          
          // Connect nodes: source -> gain -> destination
          source.connect(gainNode);
          gainNode.connect(ctx.destination);
          
          // Store references
          trackSourcesRef.current[track.id] = source;
          gainNodesRef.current[track.id] = gainNode;
          mediaElementsRef.current[track.id] = element;
          
          // Get duration for this track
          await new Promise(resolve => {
            element.onloadedmetadata = () => {
              if (element.duration && !isNaN(element.duration)) {
                maxDuration = Math.max(maxDuration, element.duration);
              }
              resolve();
            };
            
            // Handle loading errors
            element.onerror = () => {
              console.error(`Error loading track: ${track.id}`);
              resolve();
            };
          });
          
          newAudioNodes[track.id] = {
            element,
            source,
            gainNode
          };
        } catch (error) {
          console.error(`Error setting up audio for track ${track.id}:`, error);
        }
      }
      
      setAudioNodes(newAudioNodes);
      setDuration(maxDuration);
      processingStateRef.current.initialized = true;
      setIsLoading(false);
    };
    
    setupAudioGraph();
  }, [tracks]);

  // Update time display while playing
  const updateTimeDisplay = useCallback(() => {
    if (!isPlaying) return;
    
    // Get current time from first available media element
    const firstElement = Object.values(mediaElementsRef.current)[0];
    if (firstElement) {
      setCurrentTime(firstElement.currentTime);
    }
    
    // Continue animation loop
    animationFrameRef.current = requestAnimationFrame(updateTimeDisplay);
  }, [isPlaying]);

  // Play all tracks in sync
  const play = useCallback(() => {
    if (isPlaying || !processingStateRef.current.initialized) return;
    
    const startPlayback = async () => {
      try {
        // Resume audio context if needed
        if (audioContextRef.current.state === 'suspended') {
          await audioContextRef.current.resume();
        }
        
        // Play all media elements in sync
        const mediaElements = Object.values(mediaElementsRef.current);
        if (mediaElements.length === 0) return;
        
        const playPromises = mediaElements.map(element => {
          // Set all elements to the same time before playing
          element.currentTime = currentTime;
          return element.play();
        });
        
        await Promise.all(playPromises);
        setIsPlaying(true);
        
        // Start animation frame for time updates
        animationFrameRef.current = requestAnimationFrame(updateTimeDisplay);
      } catch (error) {
        console.error('Error starting playback:', error);
      }
    };
    
    startPlayback();
  }, [isPlaying, currentTime, updateTimeDisplay]);

  // Pause all tracks
  const pause = useCallback(() => {
    if (!isPlaying) return;
    
    // Pause all media elements
    Object.values(mediaElementsRef.current).forEach(element => {
      element.pause();
    });
    
    // Cancel animation frame
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    
    setIsPlaying(false);
  }, [isPlaying]);

  // Seek to specific time
  const seekTo = useCallback((timeInSeconds) => {
    const validTime = Math.max(0, Math.min(timeInSeconds, duration));
    
    // Set time for all media elements
    Object.values(mediaElementsRef.current).forEach(element => {
      element.currentTime = validTime;
    });
    
    setCurrentTime(validTime);
  }, [duration]);

  // Set volume for a specific track
  const setTrackVolume = useCallback((trackId, volume) => {
    const gainNode = gainNodesRef.current[trackId];
    if (gainNode) {
      // Volume should be between 0 and 1
      const safeVolume = Math.max(0, Math.min(1, volume));
      gainNode.gain.value = safeVolume;
    }
  }, []);

  // Mute/unmute a specific track
  const setTrackMuted = useCallback((trackId, muted) => {
    const gainNode = gainNodesRef.current[trackId];
    if (gainNode) {
      // Store previous volume if muting
      if (muted) {
        gainNode._previousVolume = gainNode.gain.value;
        gainNode.gain.value = 0;
      } else {
        // Restore previous volume or default to 1
        gainNode.gain.value = gainNode._previousVolume || 1;
      }
    }
  }, []);

  return {
    isPlaying,
    currentTime,
    duration,
    isLoading,
    audioNodes,
    play,
    pause,
    seekTo,
    setTrackVolume,
    setTrackMuted
  };
}
