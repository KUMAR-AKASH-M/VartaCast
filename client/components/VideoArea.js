import VideoPlayer from './VideoPlayer';

export default function VideoArea({ 
  localStream, 
  remoteStreams, 
  userName, 
  participants, 
  socketId, 
  isVideoOff,
  networkQuality,
  isProducer
}) {
  const getRemoteParticipantName = (peerId) => {
    const peer = participants.find(p => p.id === peerId);
    return peer?.name || 'Remote';
  };

  // Show optimization indicator on slow networks
  const showOptimizationIndicator = networkQuality === 'poor';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 relative">
      {/* Show network quality indicator when poor */}
      {showOptimizationIndicator && (
        <div className="absolute top-0 right-0 bg-yellow-500 text-white text-xs px-2 py-1 rounded-bl z-10">
          Optimized for slow network
        </div>
      )}
      {!isProducer && (
        <div className="w-full">
          <VideoPlayer 
            title={`You (${userName})`} 
            stream={localStream} 
            muted={true}
            isVideoOff={isVideoOff}
            networkQuality={networkQuality}
          />
        </div>
      )}
      
      {/* One tile per remote peer */}
      {remoteStreams.map(({ peerId, stream }) => (
        <div className="w-full" key={peerId}>
          <VideoPlayer 
            key={stream.id}
            title={getRemoteParticipantName(peerId)} 
            stream={stream} 
            muted={false}
            networkQuality={networkQuality}
          />
        </div>
      ))}

      {remoteStreams.length === 0 && (
        <div className="bg-gray-900 aspect-video rounded-lg flex items-center justify-center">
          <p className="text-white text-center p-4">
            {participants.length > 1 
              ? "Connecting to remote participants..." 
              : "Waiting for participants to join..."}
          </p>
        </div>
      )}
    </div>
  );
}
