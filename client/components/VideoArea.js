"use client";

import { AnimatePresence, motion } from 'framer-motion';
import VideoPlayer from './VideoPlayer';

export default function VideoArea({
  localStream,
  remoteStreams,
  userName,
  participants,
  isMuted,
  isVideoOff,
  networkQuality,
  isProducer,
  onInvite = null
}) {
  const getRemoteParticipant = (peerId) => {
    return participants.find(p => p.id === peerId);
  };

  const showOptimizationIndicator = networkQuality === 'poor';
  const hasRemoteStreams = remoteStreams.length > 0;
  const totalTiles = (isProducer ? 0 : 1) + remoteStreams.length;

  const singleTile = totalTiles <= 1;
  const gridClass = singleTile
    ? 'flex items-center justify-center w-full h-full min-h-0'
    : totalTiles <= 4
      ? 'grid grid-cols-1 md:grid-cols-2 max-w-5xl mx-auto w-full max-h-full overflow-y-auto gap-3 lg:gap-4'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full max-h-full overflow-y-auto gap-3';

  const waitingOverlay = (!hasRemoteStreams && !isProducer) ? (
    <div className="absolute bottom-3 right-3 max-w-[calc(100%-10rem)] sm:max-w-xs flex items-center gap-2 bg-black/75 backdrop-blur-sm border border-white/15 px-2.5 py-1.5 rounded-lg text-[11px] text-gray-100 shadow-lg">
      <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse shrink-0" />
      <span className="truncate">
        {participants.length > 1 ? 'Connecting...' : 'Waiting for guests'}
      </span>
      {onInvite && participants.length <= 1 && (
        <button
          type="button"
          onClick={onInvite}
          className="ml-0.5 px-2 py-0.5 rounded-md bg-gray-800 hover:bg-gray-700 border border-white/20 text-white font-semibold text-[11px] transition-colors shrink-0"
        >
          Invite
        </button>
      )}
    </div>
  ) : null;

  return (
    <div className="relative w-full h-full min-h-0 flex flex-col items-center justify-center">
      {showOptimizationIndicator && (
        <div className="mb-2 inline-flex items-center bg-yellow-500/20 border border-yellow-500/40 text-yellow-200 text-xs px-3 py-1 rounded-full">
          Optimized for slow network
        </div>
      )}

      <div className={gridClass}>
        <AnimatePresence mode="popLayout">
          {!isProducer && (
            <motion.div
              key="local-tile"
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={singleTile ? 'max-h-full max-w-full aspect-video' : 'w-full'}
              style={singleTile ? { width: 'min(100%, calc((100dvh - 300px) * 16 / 9))' } : undefined}
            >
              <VideoPlayer
                fill={singleTile}
                title={`You (${userName})`}
                stream={localStream}
                mutePlayback={true}
                isMicMuted={isMuted}
                isVideoOff={isVideoOff}
                networkQuality={networkQuality}
                overlaySlot={waitingOverlay}
              />
            </motion.div>
          )}

          {/* One tile per remote peer */}
          {remoteStreams.map(({ peerId, stream }) => {
            const peer = getRemoteParticipant(peerId);
            return (
              <motion.div
                key={peerId}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="w-full"
              >
                <VideoPlayer
                  key={stream.id}
                  title={peer?.name || 'Remote'}
                  stream={stream}
                  mutePlayback={false}
                  isMicMuted={Boolean(peer?.isMuted)}
                  isVideoOff={Boolean(peer?.isVideoOff)}
                  networkQuality={networkQuality}
                />
              </motion.div>
            );
          })}

          {isProducer && !hasRemoteStreams && (
            <motion.div
              key="producer-waiting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="bg-gray-900/80 border border-white/10 aspect-video w-full max-w-3xl max-h-full rounded-2xl flex flex-col items-center justify-center p-6 text-center gap-2"
            >
              <p className="text-white font-medium">Producer View</p>
              <p className="text-gray-300 text-sm">Waiting for speakers to join the stage...</p>
              {onInvite && (
                <button
                  type="button"
                  onClick={onInvite}
                  className="mt-1 px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-white/20 text-white font-semibold text-xs transition-colors"
                >
                  Invite participants
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
