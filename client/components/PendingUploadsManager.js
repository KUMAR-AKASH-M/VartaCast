"use client";

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { getUploadStats, retryChunk, retryRecording } from '../utils/uploadService';

export default function PendingUploadsManager() {
  const pathname = usePathname();
  const [stats, setStats] = useState(null);
  const [isOpen, setIsOpen] = useState(false);

  // Poll for upload stats
  useEffect(() => {
    const fetchStats = async () => {
      const currentStats = await getUploadStats();
      setStats(currentStats);
    };

    fetchStats();
    
    // Listen for custom upload events
    const handleUploadEvent = () => {
      fetchStats();
    };

    window.addEventListener('vartacast-upload', handleUploadEvent);
    
    // Poll every 5 seconds just in case
    const interval = setInterval(fetchStats, 5000);

    return () => {
      window.removeEventListener('vartacast-upload', handleUploadEvent);
      clearInterval(interval);
    };
  }, []);

  if (!pathname?.startsWith('/room/')) {
    return null;
  }

  if (!stats || (stats.pendingChunks === 0 && !stats.isUploading && !isOpen)) {
    return null;
  }

  const pendingCount = stats.pendingChunks || 0;
  const hasPendingUploads = pendingCount > 0;

  return (
    <div className="fixed bottom-20 right-4 z-50 max-w-[calc(100vw-2rem)]">
      {/* Minimized Bubble */}
      {!isOpen && (
        <button 
          type="button"
          onClick={() => setIsOpen(true)}
          aria-expanded={isOpen}
          className={`bg-[#171614] shadow-xl rounded-full min-h-[44px] px-4 py-2 flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB] items-center space-x-3 hover:bg-gray-800 transition-colors border ${
            hasPendingUploads ? 'border-white/20' : 'border-white/10'
          }`}
        >
          <div className="relative">
            <svg className={`w-5 h-5 ${hasPendingUploads ? 'text-gray-200' : 'text-gray-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            {hasPendingUploads && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                {stats.isUploading ? (
                  <>
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-orange-500"></span>
                  </>
                ) : (
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                )}
              </span>
            )}
          </div>
          <span className={`text-sm font-medium ${hasPendingUploads ? 'text-white' : 'text-gray-300'}`}>
            {pendingCount} Pending Upload{pendingCount !== 1 ? 's' : ''}
          </span>
        </button>
      )}

      {/* Expanded Panel */}
      {isOpen && (
        <div className="bg-[#171614] border border-[#2D2A26] shadow-2xl rounded-2xl w-[min(20rem,calc(100vw-2rem))] overflow-hidden flex flex-col">
          <div className="bg-gray-800/50 px-4 py-3 border-b border-white/10 flex justify-between items-center">
            <h3 className="text-sm font-semibold text-white">Upload Manager</h3>
            <button onClick={() => setIsOpen(false)} aria-label="Close upload manager" className="min-h-[44px] min-w-[44px] grid place-items-center -mr-2 text-gray-400 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB] rounded-full">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="p-4 max-h-96 overflow-y-auto">
            {!stats.isOnline && (
              <div className="bg-red-900/30 border border-red-500/30 rounded-lg p-3 mb-4 flex items-start space-x-2">
                <svg className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div className="text-sm text-red-200">
                  <span className="font-semibold text-red-300 block">You are offline.</span>
                  Uploads will automatically resume when you reconnect.
                </div>
              </div>
            )}

            <div className="space-y-4">
              {stats.recordingStats.map((rec) => (
                <div key={rec.id} className="bg-gray-800 rounded-lg p-3 border border-white/5">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <div className="text-xs text-gray-400 mb-0.5">Room: {rec.roomId}</div>
                      <div className="text-sm font-medium text-gray-200">{rec.chunks} chunk{rec.chunks !== 1 ? 's' : ''} pending</div>
                    </div>
                    {stats.isOnline && !stats.isUploading && (
                      <button 
                        onClick={() => retryRecording(rec.id)}
                        className="text-xs bg-[rgba(217,65,38,.18)] text-[#F0B8AC] hover:bg-[rgba(217,65,38,.28)] min-h-[40px] px-3 py-1 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                  
                  {stats.isUploading && (
                    <div className="mt-2 h-1.5 w-full bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full bg-orange-500 rounded-full animate-pulse" style={{ width: '100%' }}></div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
