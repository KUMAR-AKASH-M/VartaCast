export default function Controls({ 
  isRecording, 
  isMuted, 
  isVideoOff,
  onStartRecording, 
  onStopRecording,
  onToggleMute,
  onToggleVideo,
  isScreenSharing,
  onToggleScreenShare,
  isProducer
}) {
  return (
    <div className="bg-gray-900/60 backdrop-blur-md border border-white/10 p-4 rounded-2xl shadow-xl">
      <div className="flex flex-wrap gap-3 justify-center">


        {/* Media controls - Hidden for Producers */}
        {!isProducer && (
          <>
            <button
              onClick={onToggleMute}
              className={`px-4 py-2 rounded-md flex items-center transition-colors ${
                isMuted ? "bg-red-500/20 text-red-400 border border-red-500/30" : "bg-gray-800 text-gray-200 border border-white/10 hover:bg-gray-700"
              }`}
            >
              {isMuted ? (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 3a1 1 0 00-.707.293l-4 4a1 1 0 00-.293.707v4a1 1 0 00.293.707l4 4a1 1 0 001.414 0l4-4a1 1 0 00.293-.707v-4a1 1 0 00-.293-.707l-4-4A1 1 0 0010 3zm-1 4.414L7.586 9 9 10.414 10.414 9 9 7.586z" clipRule="evenodd" />
                  </svg>
                  Unmute
                </>
              ) : (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
                  </svg>
                  Mute
                </>
              )}
            </button>

            <button
              onClick={onToggleVideo}
              className={`px-4 py-2 rounded-md flex items-center transition-colors ${
                isVideoOff ? "bg-red-500/20 text-red-400 border border-red-500/30" : "bg-gray-800 text-gray-200 border border-white/10 hover:bg-gray-700"
              }`}
            >
              {isVideoOff ? (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                    <path d="M14 6a1 1 0 011-1h2a1 1 0 011 1v8a1 1 0 01-1 1h-2a1 1 0 01-1-1V6z" />
                  </svg>
                  Turn On Camera
                </>
              ) : (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                    <path d="M14 6a1 1 0 011-1h2a1 1 0 011 1v8a1 1 0 01-1 1h-2a1 1 0 01-1-1V6z" />
                  </svg>
                  Turn Off Camera
                </>
              )}
            </button>
          </>
        )}

        <button
          onClick={onToggleScreenShare}
          className={`px-4 py-2 rounded-md flex items-center transition-colors ${
            isScreenSharing ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30" : "bg-gray-800 text-gray-200 border border-white/10 hover:bg-gray-700"
          }`}
        >
          {isScreenSharing ? (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              Stop Sharing
            </>
          ) : (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              Share Screen
            </>
          )}
        </button>
      </div>
    </div>
  );
}
