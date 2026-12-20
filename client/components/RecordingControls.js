"use client";

import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

export default function RecordingControls({
  isRecording,
  formattedTime,
  recordingStats,
  recordingError = null,
  onPrepareRecording,
  onStartRecording,
  onStopRecording,
  uploadProgress,
  showRecordingOptions,
  setShowRecordingOptions,
  allowRecording = true,
  compact = false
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

  if (compact) {
    return (
      <>
        {!isRecording ? (
          allowRecording ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onPrepareRecording}
              className="h-9 bg-gray-800 hover:bg-gray-700 text-gray-100 border-white/15 font-medium"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
              <span>My Track (1080p)</span>
            </Button>
          ) : (
            <span className="text-[11px] text-gray-400 px-2">Recording disabled</span>
          )
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onStopRecording}
              className="h-9 bg-gray-800 hover:bg-gray-700 border-white/20 text-gray-100 font-medium"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                <rect x="4" y="4" width="12" height="12" rx="2" />
              </svg>
              <span>Stop My Track</span>
            </Button>

            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-100 bg-red-950/70 border border-red-500/40 rounded-lg px-2.5 py-1.5 tabular-nums">
              <motion.span
                className="w-2 h-2 bg-red-500 rounded-full inline-block"
                animate={{ scale: [1, 1.35, 1], opacity: [1, 0.45, 1] }}
                transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
              />
              {formattedTime}
            </span>

            {uploadProgress.total > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-200 bg-gray-800 border border-white/10 rounded-lg px-2.5 py-1.5 tabular-nums">
                {uploadProgress.uploaded}/{uploadProgress.total} chunks · {uploadPercentage}%
              </span>
            )}
          </div>
        )}

        {/* Recording options modal (shadcn Dialog renders in a portal above header & supports Escape) */}
        <Dialog open={showRecordingOptions} onOpenChange={setShowRecordingOptions}>
          <DialogContent className="max-w-md bg-gray-900 border-white/20 text-white">
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold text-white">HD Recording Options</DialogTitle>
              <DialogDescription className="text-gray-400 text-sm">
                You&apos;re about to start high-quality local recording of your audio and video track:
              </DialogDescription>
            </DialogHeader>

            {recordingError && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-200"
              >
                {recordingError}
              </div>
            )}

            <ul className="my-2 space-y-3 text-sm text-gray-300">
              <li className="flex items-start">
                <div className="bg-emerald-500/15 p-1.5 rounded-full mr-3 border border-emerald-500/30">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="pt-0.5">Recorded locally in high definition (1080p)</span>
              </li>
              <li className="flex items-start">
                <div className="bg-emerald-500/15 p-1.5 rounded-full mr-3 border border-emerald-500/30">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="pt-0.5">Uploaded to the server in 10-second chunks</span>
              </li>
              <li className="flex items-start">
                <div className="bg-emerald-500/15 p-1.5 rounded-full mr-3 border border-emerald-500/30">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="pt-0.5">Synchronized with other participants&apos; recordings</span>
              </li>
            </ul>

            <DialogFooter className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRecordingOptions(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={onStartRecording}
              >
                <svg className="w-4 h-4 mr-1.5" fill="currentColor" viewBox="0 0 20 20">
                  <circle cx="10" cy="10" r="8" />
                </svg>
                Start Recording
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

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
                <span className="font-medium text-sm text-white tabular-nums">Recording: {formattedTime}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-gray-900/60 border border-white/10 rounded-xl">
              <div className="text-sm">
                <div className="text-gray-400">Quality</div>
                <div className="font-medium text-white">{recordingStats?.recordingQuality === 'high' ? 'HD (1080p)' : 'Standard'}</div>
              </div>
              <div className="text-sm">
                <div className="text-gray-400">Size</div>
                <div className="font-medium text-white tabular-nums">{formatFileSize(recordingStats?.totalSize || 0)}</div>
              </div>
              <div className="text-sm">
                <div className="text-gray-400">Chunks</div>
                <div className="font-medium text-white tabular-nums">{recordingStats?.chunkCount || 0} total</div>
              </div>
            </div>

            <div className="bg-gray-900/40 p-4 rounded-xl border border-white/5">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-300 font-medium">Upload progress</span>
                <span className="text-green-400 font-bold tabular-nums">{uploadPercentage}%</span>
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

      {/* Recording options modal (shadcn Dialog renders in a portal above header & supports Escape) */}
      <Dialog open={showRecordingOptions} onOpenChange={setShowRecordingOptions}>
        <DialogContent className="max-w-md bg-gray-900 border-white/20 text-white">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-white">HD Recording Options</DialogTitle>
            <DialogDescription className="text-gray-400 text-sm">
              You&apos;re about to start high-quality local recording of your audio and video track:
            </DialogDescription>
          </DialogHeader>

          {recordingError && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-200"
            >
              {recordingError}
            </div>
          )}

          <ul className="my-2 space-y-3 text-sm text-gray-300">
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
              <span className="pt-0.5">Synchronized with other participants&apos; recordings</span>
            </li>
          </ul>

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowRecordingOptions(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={onStartRecording}
              className="shadow-[0_0_15px_rgba(220,38,38,0.3)]"
            >
              <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="8" />
              </svg>
              Start Recording
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
