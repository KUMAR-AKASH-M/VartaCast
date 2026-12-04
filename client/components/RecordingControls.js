"use client";

import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';

export default function RecordingControls({
  isRecording,
  formattedTime,
  recordingStats,
  onPrepareRecording,
  onStartRecording,
  onStopRecording,
  uploadProgress,
  showRecordingOptions,
  setShowRecordingOptions,
  allowRecording = true
}) {
  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const uploadPercentage = uploadProgress.total > 0
    ? Math.round((uploadProgress.uploaded / uploadProgress.total) * 100)
    : 0;

  return (
    <div className="mt-6 border-t border-white/10 pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base font-semibold text-white">Your Local Track Recording (1080p)</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Records only your own local audio &amp; video track. Hosts can start or stop all participants together in Host Controls above.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {!isRecording ? (
          allowRecording ? (
            <Button
              type="button"
              variant="destructive"
              onClick={onPrepareRecording}
              className="w-fit shadow-[0_0_15px_rgba(220,38,38,0.35)] font-medium"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1 animate-pulse" viewBox="0 0 20 20" fill="currentColor">
                <circle cx="10" cy="10" r="8" />
              </svg>
              Start HD Recording (My Track)
            </Button>
          ) : (
            <div className="text-xs text-gray-400 bg-gray-900/60 border border-white/10 rounded-xl px-4 py-2.5 w-fit">
              Guest recording is disabled by the host in Room Settings.
            </div>
          )
        ) : (
          <>
            <div className="flex items-center gap-4">
              <Button
                type="button"
                variant="secondary"
                onClick={onStopRecording}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" viewBox="0 0 20 20" fill="currentColor">
                  <rect x="6" y="6" width="8" height="8" />
                </svg>
                Stop Recording
              </Button>

              <div className="flex items-center">
                <motion.div
                  className="w-3 h-3 bg-red-500 rounded-full mr-2"
                  animate={{ scale: [1, 1.35, 1], opacity: [1, 0.5, 1] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
                />
                <span className="font-medium text-sm text-white">Recording: {formattedTime}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-gray-900/60 border border-white/10 rounded-xl">
              <div className="text-sm">
                <div className="text-gray-400">Quality</div>
                <div className="font-medium text-white">{recordingStats?.recordingQuality === 'high' ? 'HD (1080p)' : 'Standard'}</div>
              </div>
              <div className="text-sm">
                <div className="text-gray-400">Size</div>
                <div className="font-medium text-white">{formatFileSize(recordingStats?.totalSize || 0)}</div>
              </div>
              <div className="text-sm">
                <div className="text-gray-400">Chunks</div>
                <div className="font-medium text-white">{recordingStats?.chunkCount || 0} total</div>
              </div>
            </div>

            <div className="bg-gray-900/40 p-4 rounded-xl border border-white/5">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-300 font-medium">Upload progress</span>
                <span className="text-green-400 font-bold">{uploadPercentage}%</span>
              </div>
              <div className="w-full bg-gray-800 rounded-full h-3 border border-white/10 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-green-500 to-emerald-400 h-full rounded-full transition-all duration-300 relative overflow-hidden"
                  style={{ width: `${uploadPercentage}%` }}
                >
                  <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                </div>
              </div>
              <div className="text-xs text-gray-400 mt-2 flex items-center">
                <svg className="w-4 h-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                {uploadProgress.uploaded} of {uploadProgress.total} chunks safely uploaded to cloud
              </div>
            </div>
          </>
        )}
      </div>

      {/* Recording options modal */}
      {showRecordingOptions && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="bg-gray-900 border border-white/20 rounded-2xl p-8 max-w-md w-full shadow-2xl">
            <h3 className="text-2xl font-bold mb-4 text-white">HD Recording Options</h3>
            <p className="mb-6 text-gray-400 text-sm">
              You're about to start high-quality local recording of your audio and video track:
            </p>

            <ul className="mb-8 space-y-4 text-sm text-gray-300">
              <li className="flex items-start">
                <div className="bg-green-500/20 p-1.5 rounded-full mr-3 border border-green-500/30">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-green-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="pt-0.5">Recorded locally in high definition (1080p)</span>
              </li>
              <li className="flex items-start">
                <div className="bg-green-500/20 p-1.5 rounded-full mr-3 border border-green-500/30">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-green-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="pt-0.5">Uploaded to the server in 10-second chunks</span>
              </li>
              <li className="flex items-start">
                <div className="bg-green-500/20 p-1.5 rounded-full mr-3 border border-green-500/30">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-green-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="pt-0.5">Synchronized with other participants' recordings</span>
              </li>
            </ul>

            <div className="flex justify-end gap-4">
              <button
                type="button"
                onClick={() => setShowRecordingOptions(false)}
                className="px-5 py-2.5 border border-white/20 text-gray-300 rounded-lg hover:bg-white/5 transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onStartRecording}
                className="px-5 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium flex items-center shadow-[0_0_15px_rgba(220,38,38,0.3)]"
              >
                <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <circle cx="10" cy="10" r="8" />
                </svg>
                Start Recording
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
