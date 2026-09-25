import { useState, useEffect, useRef, useCallback } from 'react';

export default function useNetworkQuality(peerConnectionRef) {
  const [networkQuality, setNetworkQuality] = useState('unknown'); // unknown, poor, moderate, good
  const [stats, setStats] = useState({
    bitrate: 0,
    packetLoss: 0,
    roundTripTime: 0,
    jitter: 0
  });
  
  const statsIntervalRef = useRef(null);
  const lastBytesReceivedRef = useRef(0);
  const lastTimestampRef = useRef(0);
  
  // Calculate bitrate based on bytes received
  const calculateBitrate = useCallback((newBytesReceived, newTimestamp) => {
    if (lastBytesReceivedRef.current && lastTimestampRef.current) {
      const bytesReceived = newBytesReceived - lastBytesReceivedRef.current;
      const timeDiff = newTimestamp - lastTimestampRef.current;
      
      if (timeDiff > 0) {
        // Convert to kbps
        return Math.floor((bytesReceived * 8) / timeDiff);
      }
    }
    return 0;
  }, []);

  // Determine network quality based on metrics
  const determineNetworkQuality = useCallback((bitrate, packetLoss, roundTripTime) => {
    // If we don't have enough data yet
    if (bitrate <= 0 && packetLoss <= 0 && roundTripTime <= 0) {
      return 'unknown';
    }
    
    if (packetLoss > 5 || roundTripTime > 500 || bitrate < 100) {
      return 'poor';
    } else if (packetLoss > 2 || roundTripTime > 200 || bitrate < 300) {
      return 'moderate';
    } else {
      return 'good';
    }
  }, []);

  // Monitor connection statistics
  useEffect(() => {
    const checkStats = async () => {
      try {
        if (!peerConnectionRef?.current || 
            peerConnectionRef.current.connectionState === 'closed') {
          return;
        }
        
        const stats = await peerConnectionRef.current.getStats().catch(() => null);
        if (!stats) return;
        
        let bytesReceived = 0;
        let timestamp = Date.now();
        let packetLoss = 0;
        let roundTripTime = 0;
        let jitter = 0;
        let foundValidStats = false;
        
        stats.forEach(report => {
          // For video statistics
          if (report.type === 'inbound-rtp' && report.kind === 'video') {
            foundValidStats = true;
            bytesReceived = report.bytesReceived;
            timestamp = report.timestamp;
            
            if (report.packetsLost && report.packetsReceived) {
              packetLoss = (report.packetsLost / 
                            (report.packetsLost + report.packetsReceived)) * 100;
            }
            
            if (report.jitter) {
              jitter = report.jitter * 1000; // Convert to ms
            }
          }
          
          // For RTT measurement
          if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            if (report.currentRoundTripTime) {
              roundTripTime = report.currentRoundTripTime * 1000; // Convert to ms
            }
          }
        });
        
        if (foundValidStats) {
          // Calculate bitrate
          const bitrate = calculateBitrate(bytesReceived, timestamp);
          
          // Update references for next calculation
          lastBytesReceivedRef.current = bytesReceived;
          lastTimestampRef.current = timestamp;
          
          // Determine network quality
          const quality = determineNetworkQuality(bitrate, packetLoss, roundTripTime);
          
          // Update state with new stats
          setStats({
            bitrate,
            packetLoss: Math.round(packetLoss * 10) / 10, // Round to 1 decimal place
            roundTripTime: Math.round(roundTripTime),
            jitter: Math.round(jitter)
          });
          
          setNetworkQuality(quality);
        }
      } catch (error) {
        console.error('Error getting WebRTC stats:', error);
      }
    };
    
    // Clear any existing interval
    if (statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
    }
    
    // Check stats periodically
    statsIntervalRef.current = setInterval(checkStats, 3000);
    
    // Initial check
    checkStats();
    
    // Cleanup on unmount
    return () => {
      if (statsIntervalRef.current) {
        clearInterval(statsIntervalRef.current);
        statsIntervalRef.current = null;
      }
    };
  }, [peerConnectionRef, calculateBitrate, determineNetworkQuality]);

  return {
    networkQuality,
    stats
  };
}
