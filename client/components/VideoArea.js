"use client";

import { AnimatePresence, motion } from 'framer-motion';
import VideoPlayer from './VideoPlayer';

/**
 * Oxide Booth stage tiles.
 * Solo host idle = 1+1 (host tile + dashed guest seat); solo recording or
 * solo guest = single centered 16:9; 2 = equal columns; 3-4 = 2x2.
 */
export default function VideoArea({
  localStream,
  remoteStreams,
  userName,
  participants,
  isMuted,
  isVideoOff,
  networkQuality,
  isHost,
  isGuest = false,
  isProducer,
  isRecording = false,
  onInvite = null
}) {
  const getRemoteParticipant = (peerId) => participants.find(p => p.id === peerId);
  const hasRemoteStreams = remoteStreams.length > 0;
  const totalTiles = (isProducer ? 0 : 1) + remoteStreams.length;
  const solo = totalTiles <= 1;
  const showGuestSeat = solo && !isProducer && isHost && !isRecording && participants.length <= 1;

  const localTile = !isProducer && (
    <motion.div
      key="local-tile"
      layout
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="min-w-0 min-h-0 w-full h-full"
    >
      <VideoPlayer
        fill
        mirrored
        title={userName}
        role={isHost ? 'HOST' : isGuest ? 'GUEST' : null}
        stream={localStream}
        mutePlayback={true}
        isMicMuted={isMuted}
        isVideoOff={isVideoOff}
        networkQuality={networkQuality}
      />
    </motion.div>
  );

  const remoteTiles = remoteStreams.map(({ peerId, stream }) => {
    const peer = getRemoteParticipant(peerId);
    return (
      <motion.div
        key={peerId}
        layout
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="min-w-0 min-h-0 w-full h-full"
      >
        <VideoPlayer
          fill
          key={stream.id}
          title={peer?.name || 'Remote'}
          role={peer?.isHost ? 'HOST' : peer?.isGuest ? 'GUEST' : null}
          stream={stream}
          mutePlayback={false}
          isMicMuted={Boolean(peer?.isMuted)}
          isVideoOff={Boolean(peer?.isVideoOff)}
          networkQuality={networkQuality}
        />
      </motion.div>
    );
  });

  let stage;
  if (isProducer && !hasRemoteStreams) {
    stage = (
      <div className="w-full max-w-[720px] aspect-video max-h-full rounded-xl bg-[#201E1B] border border-[#2D2A26] flex flex-col items-center justify-center p-6 text-center gap-2">
        <p className="booth-label !text-[#9E9990]">Producer view</p>
        <p className="booth-serif text-[#A6A096] text-lg">Waiting for speakers to join the stage…</p>
        {onInvite && (
          <button type="button" onClick={onInvite} className="booth-pill mt-2">Invite participants</button>
        )}
      </div>
    );
  } else if (showGuestSeat) {
    stage = (
      <div className="grid md:grid-cols-2 gap-3 w-full max-w-[1160px] h-full max-h-[calc((100dvh-220px)*0.62)] md:max-h-none items-center">
        <div className="aspect-video w-full min-h-0">{localTile}</div>
        <div className="hidden md:flex aspect-video w-full rounded-xl border border-dashed border-[#2D2A26] bg-transparent flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="booth-serif text-[#A6A096] text-lg">Waiting for guest</p>
          {onInvite && (
            <button type="button" onClick={onInvite} className="booth-pill">Invite guest</button>
          )}
        </div>
      </div>
    );
  } else if (solo) {
    stage = (
      <div
        className="aspect-video max-h-full"
        style={{ width: 'min(100%, 960px, calc((100dvh - 190px) * 16 / 9))' }}
      >
        {localTile || remoteTiles}
      </div>
    );
  } else {
    const cols = totalTiles === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : totalTiles <= 4
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    stage = (
      <div className={`grid ${cols} gap-3 w-full h-full max-w-[1240px] auto-rows-fr`}>
        {localTile}
        {remoteTiles}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-0 flex flex-col items-center justify-center">
      {networkQuality === 'poor' && (
        <div className="absolute top-0 z-10 booth-mono text-[10px] text-[#D99B26] border border-[#3E3A34] bg-[#171614] px-2.5 py-1 rounded-full">
          Optimized for slow network
        </div>
      )}
      <AnimatePresence mode="popLayout">{stage}</AnimatePresence>
      {solo && !isProducer && participants.length > 1 && (
        <p className="absolute bottom-1 booth-mono text-[10px] text-[#A6A096]">Connecting…</p>
      )}
    </div>
  );
}
