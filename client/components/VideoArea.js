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
  isProducer
}) {
  const getRemoteParticipant = (peerId) => {
    return participants.find(p => p.id === peerId);
  };

  const showOptimizationIndicator = networkQuality === 'poor';
  const hasRemoteStreams = remoteStreams.length > 0;
  const totalTiles = (isProducer ? 0 : 1) + remoteStreams.length;

  const gridClass = totalTiles <= 1
    ? 'grid grid-cols-1 max-w-3xl mx-auto w-full gap-4'
    : totalTiles <= 4
      ? 'grid grid-cols-1 md:grid-cols-2 max-w-5xl mx-auto w-full gap-3 lg:gap-4'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full gap-3';

  return (
    <div className="relative w-full flex flex-col items-center justify-center">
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
              className="w-full"
            >
              <VideoPlayer
                title={`You (${userName})`}
                stream={localStream}
                mutePlayback={true}
                isMicMuted={isMuted}
                isVideoOff={isVideoOff}
                networkQuality={networkQuality}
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
              className="bg-gray-900/80 border border-white/10 aspect-video rounded-2xl flex flex-col items-center justify-center p-6 text-center"
            >
              <p className="text-white font-medium">Producer View</p>
              <p className="text-gray-400 text-sm mt-1">Waiting for speakers to join the stage...</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Compact waiting pill when solo */}
      {!hasRemoteStreams && !isProducer && (
        <div className="mt-3 flex justify-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gray-900/75 border border-white/10 text-xs text-gray-300">
            <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
            {participants.length > 1
              ? 'Connecting to remote participants...'
              : 'Waiting for participants to join'}
          </div>
        </div>
      )}
    </div>
  );
}
