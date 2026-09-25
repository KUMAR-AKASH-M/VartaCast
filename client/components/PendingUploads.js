"use client";

import { useState, useEffect } from 'react';
import { getUploadStats, retryRecording, startBackgroundUpload } from '../utils/uploadService';

export default function PendingUploads() {
  const [uploadStats, setUploadStats] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Load upload stats
  useEffect(() => {
    const fetchStats = async () => {
      setIsLoading(true);
      const stats = await getUploadStats();
      setUploadStats(stats);
      setIsLoading(false);
      
      // Open automatically if there are pending uploads
      if ((stats.pendingChunks > 0 || stats.incompleteRecordings > 0) && !isOpen) {
        setIsOpen(true);
      }
    };
    
    fetchStats();
    
    // Listen for upload events
    const handleUploadEvent = () => {
      fetchStats();
    };
    
    window.addEventListener('vartacast-upload', handleUploadEvent);
    
    // Set up regular polling
    const interval = setInterval(fetchStats, 30000); // Check every 30 seconds
    
    return () => {
      window.removeEventListener('vartacast-upload', handleUploadEvent);
      clearInterval(interval);
    };
  }, []);

  // Handle retry all
  const handleRetryAll = async () => {
    setIsLoading(true);
    await startBackgroundUpload();
    const stats = await getUploadStats();
    setUploadStats(stats);
    setIsLoading(false);
  };

  // Handle retry specific recording
  const handleRetryRecording = async (recordingId) => {
    setIsLoading(true);
    await retryRecording(recordingId);
    const stats = await getUploadStats();
    setUploadStats(stats);
    setIsLoading(false);
  };

  // Format timestamp for display
  const formatTimestamp = (timestamp) => {
    return new Date(timestamp).toLocaleString();
  };

  // If no stats or no pending uploads, don't show anything
  if (!uploadStats || (uploadStats.pendingChunks === 0 && uploadStats.incompleteRecordings === 0)) {
    return null;
  }

  return (
    <div className="fixed bottom-16 right-4 z-10">
      {/* Collapsed button with count */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="bg-yellow-500 text-white rounded-full p-3 shadow-lg hover:bg-yellow-600"
        >
          <div className="flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>{uploadStats.pendingChunks} pending</span>
          </div>
        </button>
      )}
      
      {/* Expanded panel */}
      {isOpen && (
        <div className="bg-white rounded-lg shadow-xl w-80 overflow-hidden">
          <div className="bg-yellow-500 text-white p-3 flex justify-between items-center">
            <h3 className="font-medium">Pending Uploads</h3>
            <button
              onClick={() => setIsOpen(false)}
              className="text-white hover:text-yellow-100"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="p-3">
            <div className="flex justify-between items-center mb-3">
              <div className="text-sm">
                <p>
                  <span className={`inline-block w-2 h-2 rounded-full mr-1 ${uploadStats.isOnline ? 'bg-green-500' : 'bg-red-500'}`}></span>
                  {uploadStats.isOnline ? 'Online' : 'Offline'}
                </p>
                <p className="text-gray-600">
                  {uploadStats.isUploading ? 'Uploading in progress...' : 'Idle'}
                </p>
              </div>
              
              <button
                onClick={handleRetryAll}
                disabled={!uploadStats.isOnline || isLoading}
                className={`px-3 py-1 rounded text-sm ${
                  !uploadStats.isOnline || isLoading
                    ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                    : 'bg-yellow-500 text-white hover:bg-yellow-600'
                }`}
              >
                {isLoading ? 'Processing...' : 'Retry All'}
              </button>
            </div>
            
            <p className="text-xs text-gray-500 mb-3">
              {uploadStats.pendingChunks} pending chunks in {uploadStats.incompleteRecordings} recordings
            </p>
            
            {/* List of recordings with pending uploads */}
            <div className="max-h-48 overflow-y-auto">
              {uploadStats.recordingStats.map(recording => (
                <div key={recording.id} className="border rounded-md p-2 mb-2">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="font-medium text-sm">{recording.userName}</div>
                      <div className="text-xs text-gray-500">{formatTimestamp(recording.timestamp)}</div>
                    </div>
                    <button
                      onClick={() => handleRetryRecording(recording.id)}
                      disabled={!uploadStats.isOnline || isLoading}
                      className={`px-2 py-1 rounded text-xs ${
                        !uploadStats.isOnline || isLoading
                          ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                          : 'bg-blue-500 text-white hover:bg-blue-600'
                      }`}
                    >
                      Retry
                    </button>
                  </div>
                  <div className="text-xs mt-1">
                    {recording.chunks} pending chunks
                  </div>
                </div>
              ))}
              
              {uploadStats.recordingStats.length === 0 && (
                <p className="text-center text-sm text-gray-500 py-4">
                  No recordings with pending uploads
                </p>
              )}
            </div>
            
            <p className="text-xs text-gray-500 mt-3">
              Uploads will automatically retry when you have an internet connection.
              Close this panel to hide it.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
