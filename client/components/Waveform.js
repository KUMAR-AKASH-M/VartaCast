"use client";

import { useRef, useEffect } from 'react';

export default function Waveform({ audioUrl, height = 60, color = '#4f46e5', backgroundColor = '#f3f4f6' }) {
  const canvasRef = useRef(null);
  
  useEffect(() => {
    if (!audioUrl || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    // Create audio context
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const audioContext = new AudioContext();
    
    // Fetch and decode audio data
    fetch(audioUrl)
      .then(response => response.arrayBuffer())
      .then(arrayBuffer => audioContext.decodeAudioData(arrayBuffer))
      .then(audioBuffer => {
        // Get the audio data
        const channelData = audioBuffer.getChannelData(0); // Use first channel
        const samplesPerPixel = Math.floor(channelData.length / canvas.width);
        
        // Clear canvas
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Draw waveform
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        
        const middle = canvas.height / 2;
        
        // Draw the waveform
        for (let i = 0; i < canvas.width; i++) {
          // Get the sample for this pixel
          const startSample = i * samplesPerPixel;
          const endSample = startSample + samplesPerPixel;
          let min = 0;
          let max = 0;
          
          // Find min and max in this range
          for (let j = startSample; j < endSample; j++) {
            const sample = channelData[j];
            if (sample < min) min = sample;
            if (sample > max) max = sample;
          }
          
          // Draw the line for this pixel
          const y1 = middle + min * middle;
          const y2 = middle + max * middle;
          
          ctx.moveTo(i, y1);
          ctx.lineTo(i, y2);
        }
        
        ctx.stroke();
      })
      .catch(error => {
        console.error('Error generating waveform:', error);
        
        // Draw error state
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.fillStyle = '#ef4444';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Failed to load waveform', canvas.width / 2, canvas.height / 2);
      });
    
    return () => {
      audioContext.close();
    };
  }, [audioUrl, color, backgroundColor]);
  
  return (
    <canvas 
      ref={canvasRef}
      height={height}
      className="w-full rounded"
    />
  );
}
