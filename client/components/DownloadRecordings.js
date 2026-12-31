"use client";

import { useState, useEffect } from 'react';
import { formatDuration, formatDate, formatFileSize } from '../utils/formatters';
import { apiFetch, mintMediaToken, mediaUrl } from '../utils/auth';

export default function DownloadRecordings({ roomId, recordingId }) {
  const [recording, setRecording] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState(null);
  const [downloadStatus, setDownloadStatus] = useState('idle'); // idle, preparing, downloading, complete, error
  const [mp3Href, setMp3Href] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!recording?.mergedFileExists || !recordingId) {
      setMp3Href(null);
      return;
    }
    mintMediaToken(recordingId).then((token) => {
      if (!cancelled && token) {
        setMp3Href(mediaUrl(`/api/recordings/download-audio/${recordingId}`, token));
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [recording?.mergedFileExists, recordingId]);
  

  
  // Fetch recording info
  useEffect(() => {
    const fetchRecordingInfo = async () => {
      if (!roomId || !recordingId) return;
      
      try {
        setLoading(true);
        setError(null);
        
        const response = await apiFetch(`/api/recordings/download-info/${recordingId}`);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch recording info: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success && data.recording) {
          setRecording(data.recording);
        } else {
          throw new Error(data.message || 'Invalid response format');
        }
      } catch (err) {
        console.error('Error fetching recording info:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    
    fetchRecordingInfo();
  }, [roomId, recordingId, reloadKey]);
  
  // Handle download click
  const handleDownload = async () => {
    if (!recording) return;
    
    try {
      setDownloadStatus('preparing');
      
      // Use fetch to start the download process (authenticated: the
      // download endpoint requires a session since real auth).
      const response = await apiFetch(`/api/recordings/download/${recordingId}`);
      
      if (!response.ok) {
        throw new Error(`Download failed: ${response.status}`);
      }
      
      // Get the filename from Content-Disposition header or create a default one
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `recording-${recordingId}.webm`;
      
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="(.+)"/);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1];
        }
      }
      
      // Convert the response to a blob
      const blob = await response.blob();
      
      // Create a download link and trigger it
      setDownloadStatus('downloading');
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      
      // Clean up
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      setDownloadStatus('complete');
      
      // Reset status after a delay
      setTimeout(() => {
        setDownloadStatus('idle');
      }, 3000);
    } catch (err) {
      console.error('Error downloading recording:', err);
      setError(err.message);
      setDownloadStatus('error');
    }
  };
  
  if (loading) {
    return (
      <div className="p-5 bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl text-[#F5F2EB]">
        <div className="flex justify-center py-4">
          <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="p-5 bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl text-[#F5F2EB]">
        <div className="text-red-500 mb-2">Error: {error}</div>
        <button 
          className="text-sm text-[#F0B8AC] hover:text-white min-h-[44px] inline-flex items-center"
          onClick={() => { setError(null); setLoading(true); setReloadKey((k) => k + 1); }}
        >
          Try again
        </button>
      </div>
    );
  }
  
  if (!recording) {
    return (
      <div className="p-5 bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl text-[#F5F2EB]">
        <div className="text-gray-400 text-center">No recording found</div>
      </div>
    );
  }
  
  return (
    <div className="p-5 bg-[#1A1917] border border-white/10 rounded-2xl shadow-xl text-[#F5F2EB]">
      <h3 className="font-medium text-lg mb-4">Download Recording</h3>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <p className="text-sm text-gray-400">Recording Details</p>
          <p className="font-medium">{recording.userName}'s Recording</p>
          <p className="text-sm">Duration: {formatDuration(recording.totalDuration)}</p>
          <p className="text-sm">Recorded on: {formatDate(recording.startedAt)}</p>
        </div>
        <div>
          <p className="text-sm text-gray-400">File Information</p>
          <p className="font-medium">Chunks: {recording.chunkCount ?? recording.chunks?.length ?? 0}</p>
          <p className="text-sm">Total size: {formatFileSize(recording.totalSize)}</p>
          {recording.mergedFileExists && (
            <p className="text-sm">Merged file: {formatFileSize(recording.mergedFileSize)}</p>
          )}
        </div>
      </div>
      
      <div className="flex flex-col gap-3 items-stretch">
        <button
          onClick={handleDownload}
          disabled={downloadStatus === 'preparing' || downloadStatus === 'downloading'}
          className={`px-4 min-h-[44px] rounded-full font-semibold flex items-center justify-center w-full whitespace-nowrap ${
            downloadStatus === 'preparing' || downloadStatus === 'downloading'
              ? 'bg-gray-400 text-white cursor-not-allowed'
              : 'bg-[#F5F2EB] text-[#171614] hover:bg-white'
          }`}
        >
          {downloadStatus === 'preparing' && (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white mr-2"></div>
              Preparing Download...
            </>
          )}
          
          {downloadStatus === 'downloading' && (
            <>
              <svg className="animate-pulse w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
              </svg>
              Downloading...
            </>
          )}
          
          {downloadStatus === 'idle' && (
            <>
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
              </svg>
              Download Full Recording
            </>
          )}
          
          {downloadStatus === 'complete' && (
            <>
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
              </svg>
              Download Complete
            </>
          )}
          
          {downloadStatus === 'error' && "Retry Download"}
        </button>

        {/* Audio-only MP3 mixdown (item 15). A plain link, not the
            fetch-into-a-blob flow above — the browser streams the file
            straight to disk. Only shown once the merged file exists:
            the endpoint 404s "still being rendered" before that and
            never triggers a merge on its own. */}
        {recording.mergedFileExists && mp3Href && (
          <a
            href={mp3Href}
            className="min-h-[44px] px-4 py-2 rounded-full text-[#F5F2EB] font-semibold flex items-center justify-center w-full whitespace-nowrap border border-white/25 hover:bg-white/10"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19V6l12-3v13M9 19a3 3 0 11-6 0 3 3 0 016 0zm12-3a3 3 0 11-6 0 3 3 0 016 0z"></path>
            </svg>
            Download MP3 (audio only)
          </a>
        )}

        <div className="text-xs text-gray-400">
          {recording.mergedFileExists
            ? "Download will start immediately"
            : "First download may take a few moments to process"}
        </div>
      </div>
      
      {downloadStatus === 'error' && (
        <div className="mt-2 text-sm text-red-500">
          {error || "An error occurred during download. Please try again."}
        </div>
      )}
      
      <div className="mt-4 text-xs text-gray-400">
        <p>This will download a single merged video file containing all recorded chunks.{recording.mergedFileExists && mp3Href ? ' The MP3 button downloads just the audio as a single MP3 file, generated from the merged recording on first use and cached after that.' : ''}</p>
      </div>
    </div>
  );
}
