export default function Controls({
  isMuted,
  isVideoOff,
  onToggleMute,
  onToggleVideo,
  isScreenSharing,
  onToggleScreenShare,
  isChatOpen = false,
  unreadCount = 0,
  onToggleChat,
  onLeaveStudio,
  isProducer
}) {
  return (
    <div className="bg-gray-900/80 backdrop-blur-md border border-white/15 p-3 sm:p-4 rounded-2xl shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2.5 justify-center sm:justify-start">
          {/* Media controls - Hidden for Producers */}
          {!isProducer && (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={isMuted}
                title={isMuted ? "Microphone is muted — click to unmute" : "Microphone is live — click to mute"}
                className={`px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors ${
                  isMuted
                    ? "bg-red-500/20 text-red-200 border-red-500/40 hover:bg-red-500/30"
                    : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700"
                }`}
              >
                {isMuted ? (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                      <line x1="4" y1="4" x2="20" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <span>Unmute</span>
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                    <span>Mute</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleVideo}
                aria-pressed={isVideoOff}
                title={isVideoOff ? "Camera is off — click to turn on" : "Camera is on — click to turn off"}
                className={`px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors ${
                  isVideoOff
                    ? "bg-red-500/20 text-red-200 border-red-500/40 hover:bg-red-500/30"
                    : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700"
                }`}
              >
                {isVideoOff ? (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <span>Turn On Camera</span>
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    <span>Turn Off Camera</span>
                  </>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleScreenShare}
            aria-pressed={isScreenSharing}
            title={isScreenSharing ? "Stop sharing your screen" : "Share your screen"}
            className={`px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors ${
              isScreenSharing
                ? "bg-indigo-500/25 text-indigo-200 border-indigo-400/40 hover:bg-indigo-500/35"
                : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700"
            }`}
          >
            {isScreenSharing ? (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                <span>Stop Sharing</span>
              </>
            ) : (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <span>Share Screen</span>
              </>
            )}
          </button>

          {onToggleChat && (
            <button
              type="button"
              onClick={onToggleChat}
              aria-pressed={isChatOpen}
              title="Toggle studio chat"
              className={`px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors relative ${
                isChatOpen
                  ? "bg-indigo-600 text-white border-indigo-400/40"
                  : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700"
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              <span>Chat</span>
              {unreadCount > 0 && (
                <span className="bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full leading-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Distinct Leave Studio action separated from daily toggles */}
        {onLeaveStudio && (
          <div className="sm:pl-3 sm:border-l sm:border-white/15">
            <button
              type="button"
              onClick={onLeaveStudio}
              title="Leave this studio session"
              className="px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-semibold bg-red-600 hover:bg-red-500 text-white border border-red-400/40 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span>Leave Studio</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
