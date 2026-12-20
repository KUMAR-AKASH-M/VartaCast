"use client";

import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/auth';
import socket from '../utils/socket';
import { Button } from '@/components/ui/button';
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
  sessionSettings,
  onUpdateSettings,
  view = 'all'
}) {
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
  const showHostSection = view === 'all' || view === 'host';
  const showParticipantsSection = view === 'all' || view === 'participants';

  return (
    <div className="space-y-4 text-gray-100">
      {showHostSection && (
        <>
          <div className="rounded-xl border border-white/10 bg-gray-900/70 p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm text-white">Studio Settings</h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Host controls for guest recording, chat, and capacity (up to {settings.maxParticipants}).
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-gray-300">
              <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
                <span className="text-gray-400 block">Guest recording</span>
                <span className="font-medium text-white">{settings.allowGuestRecording ? 'Allowed' : 'Off'}</span>
              </div>
              <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
                <span className="text-gray-400 block">Chat</span>
                <span className="font-medium text-white">{settings.hostOnlyChat ? 'Host only' : 'Everyone'}</span>
              </div>
              <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
                <span className="text-gray-400 block">Auto-record</span>
                <span className="font-medium text-white">{settings.autoRecording ? 'On' : 'Off'}</span>
              </div>
              <div className="rounded-lg bg-gray-950/70 border border-white/5 px-2.5 py-2">
                <span className="text-gray-400 block">Max seats</span>
                <span className="font-medium text-white tabular-nums">{settings.maxParticipants}</span>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowSettingsModal(true)}
              className="w-full bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-100"
            >
              Edit Room Settings
            </Button>
          </div>

          {/* Post-production separated calmly from live recording transport */}
          <div className="rounded-xl border border-white/10 bg-gray-900/50 p-3.5 space-y-2.5">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Post-Production
              </h4>
              <p className="text-[11px] text-gray-400 mt-1 leading-relaxed">
                After stopping a take, combine all finished participant tracks into one master episode.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleComposeRoom}
              disabled={isComposing || isRoomRecording}
              className="w-full bg-gray-800/80 hover:bg-gray-700 border-white/15 text-gray-100"
            >
              {isComposing ? 'Merging Tracks...' : 'Merge All Tracks'}
            </Button>
            {isRoomRecording && (
              <p className="text-[11px] text-gray-400">Stop recording first to merge finished tracks.</p>
            )}
            {composeNotice && (
              <p className={`text-xs ${composeNotice.type === 'success' ? 'text-emerald-300' : 'text-amber-300'}`}>
                {composeNotice.text}
              </p>
            )}
          </div>
        </>
      )}

      {showParticipantsSection && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              In Studio ({participants.length || 1})
            </h4>
          </div>

          <div className="rounded-xl border border-white/10 bg-gray-900/70 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-medium text-sm text-white truncate">You</div>
              <div className="text-[11px] text-orange-300">Host</div>
            </div>
          </div>

          <div className="space-y-2">
            {otherParticipants.map((participant) => (
              <div
                key={participant.id || participant.socketId}
                className="bg-gray-900/70 p-3 rounded-xl border border-white/10 space-y-2"
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm text-white truncate">{participant.name}</div>
                  <div className="text-[11px] text-gray-400">
                    {participant.isMuted ? 'Muted' : 'Unmuted'} · {participant.isVideoOff ? 'Video Off' : 'Video On'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => handleMuteParticipant(participant.id || participant.socketId, !participant.isMuted)}
                    className="bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-200"
                  >
                    {participant.isMuted ? 'Unmute' : 'Mute'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => handleDisableVideo(participant.id || participant.socketId, !participant.isVideoOff)}
                    className="bg-gray-800 hover:bg-gray-700 border-white/15 text-gray-200"
                  >
                    {participant.isVideoOff ? 'Enable Video' : 'Disable Video'}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="xs"
                    onClick={() => handleRemoveParticipant(participant.id || participant.socketId, participant.name)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}

            {otherParticipants.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-gray-900/40 text-center py-5 px-3 text-xs text-gray-400">
                No other participants yet. Open the Share tab to invite someone.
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
                className="rounded border-white/20 bg-gray-800 text-orange-500 focus:ring-orange-500"
              />
              <span className="text-gray-200">Auto-start recording for new participants</span>
            </label>

            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowGuestRecording}
                onChange={(e) => handleSettingChange('allowGuestRecording', e.target.checked)}
                className="rounded border-white/20 bg-gray-800 text-orange-500 focus:ring-orange-500"
              />
              <span className="text-gray-200">Allow guests to record themselves</span>
            </label>

            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.hostOnlyChat}
                onChange={(e) => handleSettingChange('hostOnlyChat', e.target.checked)}
                className="rounded border-white/20 bg-gray-800 text-orange-500 focus:ring-orange-500"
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
                className="block w-full rounded-lg bg-gray-800 border border-white/20 text-white px-3 py-2 focus:border-orange-500 focus:ring-orange-500"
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
