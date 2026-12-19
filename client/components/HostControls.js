"use client";

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch } from '../utils/auth';
import socket from '../utils/socket';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function HostControls({
  roomId,
  participants,
  isHost,
  isRoomRecording = false,
  onRemoveParticipant,
  onMuteParticipant,
  onDisableVideo,
  onStartRecordingForAll,
  onStopRecordingForAll,
  sessionSettings,
  onUpdateSettings
}) {
  const [showParticipantControls, setShowParticipantControls] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [composeNotice, setComposeNotice] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [settings, setSettings] = useState(sessionSettings || {
    maxParticipants: 10,
    autoRecording: false,
    allowGuestRecording: true,
    hostOnlyChat: false
  });

  useEffect(() => {
    if (sessionSettings) {
      setSettings(sessionSettings);
    }
  }, [sessionSettings]);

  if (!isHost) {
    return null;
  }

  const handleSettingChange = (setting, value) => {
    setSettings(prev => ({ ...prev, [setting]: value }));
  };

  const saveSettings = () => {
    onUpdateSettings(settings);
    setShowSettingsModal(false);
    socket.emit('update-room-settings', { roomId, settings });
  };

  const handleRemoveParticipant = (participantId, participantName) => {
    setPendingConfirm({
      title: 'Remove participant?',
      description: `Remove ${participantName || 'this participant'} from the studio? They won't be able to rejoin this room.`,
      confirmLabel: 'Remove',
      variant: 'destructive',
      onConfirm: () => {
        onRemoveParticipant(participantId);
        socket.emit('host-action', {
          roomId,
          action: 'kick',
          targetId: participantId
        });
      }
    });
  };

  const handleMuteParticipant = (participantId, muted) => {
    onMuteParticipant(participantId, muted);
    socket.emit('host-action', {
      roomId,
      action: 'mute',
      targetId: participantId,
      value: muted
    });
  };

  const handleDisableVideo = (participantId, disabled) => {
    onDisableVideo(participantId, disabled);
    socket.emit('host-action', {
      roomId,
      action: 'video',
      targetId: participantId,
      value: disabled
    });
  };

  const handleStartRecordingForAll = () => {
    setPendingConfirm({
      title: 'Start recording for all?',
      description: 'This starts synced local 1080p recording on every participant’s device.',
      confirmLabel: 'Start Recording',
      variant: 'destructive',
      onConfirm: () => {
        onStartRecordingForAll();
        socket.emit('host-action', {
          roomId,
          action: 'start-recording-all'
        });
      }
    });
  };

  const handleStopRecordingForAll = () => {
    setPendingConfirm({
      title: 'Stop recording for all?',
      description: 'This stops active local recording for every participant and begins final upload and merging.',
      confirmLabel: 'Stop Recording',
      variant: 'destructive',
      onConfirm: () => {
        onStopRecordingForAll();
        socket.emit('host-action', {
          roomId,
          action: 'stop-recording-all'
        });
      }
    });
  };

  const runComposeRoom = async () => {
    setIsComposing(true);
    setComposeNotice(null);
    try {
      const response = await apiFetch(`/api/recordings/compose/${roomId}`, {
        method: 'POST'
      });

      if (response.ok) {
        setComposeNotice({ type: 'success', text: 'Track merge started in the background. It will appear in Recordings once complete.' });
      } else {
        setComposeNotice({ type: 'error', text: 'Could not start track merge — make sure at least one participant has finished recording.' });
      }
    } catch (err) {
      console.error('Error triggering composition:', err);
      setComposeNotice({ type: 'error', text: 'Error starting track merge.' });
    } finally {
      setIsComposing(false);
    }
  };

  const handleComposeRoom = () => {
    setPendingConfirm({
      title: 'Merge all tracks?',
      description: 'Combine everyone’s finished recordings into one episode. Make sure all recordings are stopped first.',
      confirmLabel: 'Merge Tracks',
      variant: 'primary',
      onConfirm: runComposeRoom
    });
  };

  const otherParticipants = participants.filter(p => (p.id || p.socketId) !== socket.id);

  return (
    <div className="bg-gray-900/90 backdrop-blur-md border border-indigo-400/30 rounded-2xl p-3.5 mb-3 text-gray-100 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center">
          <div className="bg-indigo-500/20 border border-indigo-400/30 p-2 rounded-full mr-3">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-300" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold text-white">Host Controls</h3>
            <p className="text-xs text-indigo-200">You are the host of this room</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowSettingsModal(true)}
          >
            Settings
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowParticipantControls(!showParticipantControls)}
          >
            {showParticipantControls ? 'Hide Controls' : `Manage Participants (${otherParticipants.length})`}
          </Button>
        </div>
      </div>

      {/* Studio-wide recording & track merging controls */}
      <div className="bg-gray-950/60 border border-white/10 rounded-xl p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-300">
              Studio-Wide Recording &amp; Post-Production
            </span>
            {isRoomRecording && (
              <Badge variant="destructive" className="gap-1.5">
                <motion.span
                  className="w-2 h-2 rounded-full bg-red-300 inline-block"
                  animate={{ scale: [1, 1.4, 1], opacity: [1, 0.45, 1] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
                />
                LIVE
              </Badge>
            )}
          </div>
          <span className="text-xs text-gray-400">
            {isRoomRecording
              ? 'Recording active across all connected participants'
              : 'Starts synced 1080p recording on every participant’s device'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <Button
            type="button"
            onClick={handleStartRecordingForAll}
            disabled={isRoomRecording}
            size="sm"
            title="Start local 1080p recording simultaneously for all participants"
            className="h-9"
          >
            {isRoomRecording ? 'Recording All...' : 'Start Recording for All'}
          </Button>

          <Button
            type="button"
            variant={isRoomRecording ? "destructive" : "outline"}
            onClick={handleStopRecordingForAll}
            disabled={!isRoomRecording}
            size="sm"
            title={isRoomRecording ? "Stop recording for all participants" : "No room-wide recording is active"}
            className="h-9"
          >
            Stop Recording for All
          </Button>

          <Button
            type="button"
            onClick={handleComposeRoom}
            disabled={isComposing || isRoomRecording}
            size="sm"
            title="Combine finished individual recordings from all participants into one cloud master file"
            className={`h-9 ${
              isComposing || isRoomRecording
                ? 'bg-gray-800/60 text-gray-400 border-white/10'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/30'
            }`}
          >
            {isComposing ? 'Merging Tracks...' : 'Merge All Tracks (Cloud)'}
          </Button>
        </div>

        {composeNotice && (
          <p className={`text-xs mt-2 ${composeNotice.type === 'success' ? 'text-emerald-300' : 'text-amber-300'}`}>
            {composeNotice.text}
          </p>
        )}
      </div>

      {/* Participant controls */}
      {showParticipantControls && (
        <div className="mt-4 border-t border-white/10 pt-4">
          <h4 className="font-semibold text-sm text-white mb-2">Participant Controls</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {otherParticipants.map((participant) => (
              <div key={participant.id || participant.socketId} className="bg-gray-800/90 p-3 rounded-xl border border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-sm text-white">{participant.name}</div>
                  <div className="text-xs text-gray-400">
                    {participant.isMuted ? 'Muted' : 'Unmuted'} · {participant.isVideoOff ? 'Video Off' : 'Video On'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => handleMuteParticipant(participant.id || participant.socketId, !participant.isMuted)}
                    title={participant.isMuted ? "Unmute participant" : "Mute participant"}
                  >
                    {participant.isMuted ? 'Unmute' : 'Mute'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => handleDisableVideo(participant.id || participant.socketId, !participant.isVideoOff)}
                    title={participant.isVideoOff ? "Enable video" : "Disable video"}
                  >
                    {participant.isVideoOff ? 'Enable Video' : 'Disable Video'}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="xs"
                    onClick={() => handleRemoveParticipant(participant.id || participant.socketId, participant.name)}
                    title="Remove participant"
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}

            {otherParticipants.length === 0 && (
              <div className="text-center py-3 text-sm text-gray-400">
                No other participants in this room
              </div>
            )}
          </div>
        </div>
      )}

      {/* shadcn Room Settings Dialog */}
      <Dialog open={showSettingsModal} onOpenChange={setShowSettingsModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Room Settings</DialogTitle>
            <DialogDescription>
              Configure recording permissions, chat rules, and studio capacity.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm py-2">
            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoRecording}
                onChange={(e) => handleSettingChange('autoRecording', e.target.checked)}
                className="rounded border-white/20 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
              />
              <span className="text-gray-200">Auto-start recording for new participants</span>
            </label>

            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowGuestRecording}
                onChange={(e) => handleSettingChange('allowGuestRecording', e.target.checked)}
                className="rounded border-white/20 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
              />
              <span className="text-gray-200">Allow guests to record themselves</span>
            </label>

            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.hostOnlyChat}
                onChange={(e) => handleSettingChange('hostOnlyChat', e.target.checked)}
                className="rounded border-white/20 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
              />
              <span className="text-gray-200">Only host can send chat messages</span>
            </label>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">
                Maximum participants
              </label>
              <select
                value={settings.maxParticipants}
                onChange={(e) => handleSettingChange('maxParticipants', parseInt(e.target.value, 10))}
                className="block w-full rounded-lg bg-gray-800 border border-white/20 text-white px-3 py-2 focus:border-indigo-500 focus:ring-indigo-500"
              >
                {[2, 4, 6, 8, 10].map(num => (
                  <option key={num} value={num} className="bg-gray-800 text-white">{num}</option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowSettingsModal(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={saveSettings}>
              Save Settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* In-app confirmation dialog (replaces native window.confirm) */}
      <Dialog open={Boolean(pendingConfirm)} onOpenChange={(open) => { if (!open) setPendingConfirm(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{pendingConfirm?.title}</DialogTitle>
            <DialogDescription>{pendingConfirm?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingConfirm(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={pendingConfirm?.variant === 'destructive' ? 'destructive' : 'primary'}
              onClick={() => {
                const action = pendingConfirm?.onConfirm;
                setPendingConfirm(null);
                if (action) action();
              }}
            >
              {pendingConfirm?.confirmLabel || 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
