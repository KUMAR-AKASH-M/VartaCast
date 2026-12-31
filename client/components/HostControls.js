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
  view = 'all',
  userName = 'You'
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

  const settingRow = (label, value) => (
    <div className="booth-row !py-2.5 justify-between">
      <span className="text-[13px] text-[#A6A096]">{label}</span>
      <span className="text-[13px] font-medium text-[#F5F2EB] tabular-nums">{value}</span>
    </div>
  );

  return (
    <div className="text-[#F5F2EB]">
      {showHostSection && (
        <>
          <p className="booth-label !text-[#9E9990]">01 Recording</p>
          <div className="mt-1">
            {settingRow('Guest local recording', settings.allowGuestRecording ? 'Allowed' : 'Off')}
            {settingRow('Chat', settings.hostOnlyChat ? 'Host only' : 'Everyone')}
            {settingRow('Auto-record on join', settings.autoRecording ? 'On' : 'Off')}
            {settingRow('Max seats', settings.maxParticipants)}
          </div>
          <button type="button" onClick={() => setShowSettingsModal(true)} className="booth-pill w-full justify-center mt-3 h-9">
            Edit room settings
          </button>

          <p className="booth-label !text-[#9E9990] mt-6">02 Post-production</p>
          <p className="text-xs text-[#A6A096] mt-2 leading-relaxed">
            After stopping a take, combine all finished participant tracks into one master episode.
          </p>
          <button
            type="button"
            onClick={handleComposeRoom}
            disabled={isComposing || isRoomRecording}
            className="booth-pill w-full justify-center mt-3 h-9 disabled:opacity-50"
          >
            {isComposing ? 'Merging tracks…' : 'Merge all tracks'}
          </button>
          {isRoomRecording && (
            <p className="text-[11px] text-[#9E9990] mt-2">Stop recording first to merge finished tracks.</p>
          )}
          {composeNotice && (
            <p className={`text-xs mt-2 ${composeNotice.type === 'success' ? 'text-[#4FA86F]' : 'text-[#D99B26]'}`}>
              {composeNotice.text}
            </p>
          )}
        </>
      )}

      {showParticipantsSection && (
        <>
          <p className="booth-label !text-[#9E9990]">01 In room</p>
          <div className="booth-row">
            <span className="booth-avatar">{(userName || 'Y').charAt(0).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium truncate">{userName}</span>
            </span>
            <span className="booth-mono text-[9px] text-[#A6A096]">Host</span>
            <span className="booth-mono text-[10px] text-[#9E9990]">Local OK</span>
          </div>
          {otherParticipants.map((participant) => (
            <div key={participant.id || participant.socketId} className="booth-row flex-wrap">
              <span className="booth-avatar alt">{(participant.name || '?').charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium truncate">{participant.name}</span>
                <span className="block text-[11px] text-[#9E9990]">
                  {participant.isMuted ? 'Muted' : 'Live'} · {participant.isVideoOff ? 'Cam off' : 'Cam on'}
                </span>
              </span>
              <span className="flex gap-1">
                <button type="button" className="booth-mono text-[10px] text-[#A6A096] hover:text-[#F5F2EB] px-1.5 py-1"
                  onClick={() => handleMuteParticipant(participant.id || participant.socketId, !participant.isMuted)}>
                  {participant.isMuted ? 'Unmute' : 'Mute'}
                </button>
                <button type="button" className="booth-mono text-[10px] text-[#A6A096] hover:text-[#F5F2EB] px-1.5 py-1"
                  onClick={() => handleDisableVideo(participant.id || participant.socketId, !participant.isVideoOff)}>
                  {participant.isVideoOff ? 'Cam on' : 'Cam off'}
                </button>
                <button type="button" className="booth-mono text-[10px] text-[#E0523B] hover:text-[#F0B8AC] px-1.5 py-1"
                  onClick={() => handleRemoveParticipant(participant.id || participant.socketId, participant.name)}>
                  Remove
                </button>
              </span>
            </div>
          ))}
          {otherParticipants.length === 0 && (
            <p className="booth-serif text-[#A6A096] py-4">No other participants yet — open Share to invite someone.</p>
          )}
          <p className="booth-label !text-[#9E9990] mt-5">02 Capacity</p>
          <div className="booth-row justify-between">
            <span className="text-sm">{participants.length || 1} of {settings.maxParticipants} filled</span>
            <span className="booth-mono text-[10px] text-[#9E9990]">Max seats {settings.maxParticipants}</span>
          </div>
        </>
      )}

      {/* shadcn Room Settings Dialog */}
      <Dialog open={showSettingsModal} onOpenChange={setShowSettingsModal}>
        <DialogContent className="booth-dialog">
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
                className="h-4 w-4 rounded border-white/20 bg-gray-800 accent-[#554F45]"
              />
              <span className="text-[#E8E2D6]">Auto-start recording for new participants</span>
            </label>

            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowGuestRecording}
                onChange={(e) => handleSettingChange('allowGuestRecording', e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-gray-800 accent-[#554F45]"
              />
              <span className="text-[#E8E2D6]">Allow guests to record themselves</span>
            </label>

            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.hostOnlyChat}
                onChange={(e) => handleSettingChange('hostOnlyChat', e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-gray-800 accent-[#554F45]"
              />
              <span className="text-[#E8E2D6]">Only host can send chat messages</span>
            </label>

            <div>
              <label className="block text-sm font-medium text-[#A6A096] mb-1.5">
                Maximum participants
              </label>
              <select
                value={settings.maxParticipants}
                onChange={(e) => handleSettingChange('maxParticipants', parseInt(e.target.value, 10))}
                className="block w-full rounded-lg bg-gray-800 border border-white/20 text-white px-3 py-2 focus:border-[#F5F2EB]"
              >
                {[2, 4, 6, 8, 10].map(num => (
                  <option key={num} value={num} className="bg-[#201E1B] text-[#F5F2EB]">{num}</option>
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
            <Button type="button" onClick={saveSettings} className="!bg-[#F5F2EB] !text-[#171614] hover:!bg-white">
              Save Settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* In-app confirmation dialog (replaces native window.confirm) */}
      <Dialog open={Boolean(pendingConfirm)} onOpenChange={(open) => { if (!open) setPendingConfirm(null); }}>
        <DialogContent className="booth-dialog max-w-md">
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
              className={pendingConfirm?.variant === 'destructive' ? '' : '!bg-[#F5F2EB] !text-[#171614] hover:!bg-white'}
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
