"use client";

import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/auth';
import socket from '../utils/socket';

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

  const handleRemoveParticipant = (participantId) => {
    if (window.confirm('Are you sure you want to remove this participant?')) {
      onRemoveParticipant(participantId);
      socket.emit('host-action', {
        roomId,
        action: 'kick',
        targetId: participantId
      });
    }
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
    if (window.confirm('Start synced local recording on all participants’ devices?')) {
      onStartRecordingForAll();
      socket.emit('host-action', {
        roomId,
        action: 'start-recording-all'
      });
    }
  };

  const handleStopRecordingForAll = () => {
    if (window.confirm('Stop recording for all participants?')) {
      onStopRecordingForAll();
      socket.emit('host-action', {
        roomId,
        action: 'stop-recording-all'
      });
    }
  };

  const handleComposeRoom = async () => {
    if (window.confirm('Merge everyone’s finished recordings into one combined episode? Make sure all recordings are stopped first.')) {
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
    }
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
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="px-3.5 py-1.5 bg-gray-800 hover:bg-gray-700 text-white border border-white/20 rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => setShowParticipantControls(!showParticipantControls)}
            className="px-3.5 py-1.5 bg-gray-800 hover:bg-gray-700 text-white border border-white/20 rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            {showParticipantControls ? 'Hide Controls' : `Manage Participants (${otherParticipants.length})`}
          </button>
        </div>
      </div>

      {/* Studio-wide recording & track merging controls */}
      <div className="bg-gray-950/60 border border-white/10 rounded-xl p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-300">
            Studio-Wide Recording &amp; Post-Production
          </span>
          <span className="text-xs text-gray-400">
            {isRoomRecording
              ? 'Recording active across all connected participants'
              : 'Starts synced 1080p recording on every participant’s device'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleStartRecordingForAll}
            disabled={isRoomRecording}
            title="Start local 1080p recording simultaneously for all participants"
            className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors border ${
              isRoomRecording
                ? 'bg-indigo-900/40 text-indigo-300 border-indigo-500/20 cursor-not-allowed'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-400/30 cursor-pointer'
            }`}
          >
            {isRoomRecording ? 'Recording All...' : 'Start Recording for All'}
          </button>

          <button
            type="button"
            onClick={handleStopRecordingForAll}
            disabled={!isRoomRecording}
            title={isRoomRecording ? "Stop recording for all participants" : "No room-wide recording is active"}
            className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors border ${
              isRoomRecording
                ? 'bg-red-600 hover:bg-red-500 text-white border-red-400/40 cursor-pointer'
                : 'bg-gray-800/60 text-gray-500 border-white/10 cursor-not-allowed'
            }`}
          >
            Stop Recording for All
          </button>

          <button
            type="button"
            onClick={handleComposeRoom}
            disabled={isComposing || isRoomRecording}
            title="Combine finished individual recordings from all participants into one cloud master file"
            className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors border ${
              isComposing || isRoomRecording
                ? 'bg-gray-800/60 text-gray-400 border-white/10 cursor-not-allowed'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/30 cursor-pointer'
            }`}
          >
            {isComposing ? 'Merging Tracks...' : 'Merge All Tracks (Cloud)'}
          </button>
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
                  <button
                    type="button"
                    onClick={() => handleMuteParticipant(participant.id || participant.socketId, !participant.isMuted)}
                    className="px-2.5 py-1 text-xs font-medium bg-gray-700 hover:bg-gray-600 text-white rounded-md border border-white/15 transition-colors"
                    title={participant.isMuted ? "Unmute participant" : "Mute participant"}
                  >
                    {participant.isMuted ? 'Unmute' : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDisableVideo(participant.id || participant.socketId, !participant.isVideoOff)}
                    className="px-2.5 py-1 text-xs font-medium bg-gray-700 hover:bg-gray-600 text-white rounded-md border border-white/15 transition-colors"
                    title={participant.isVideoOff ? "Enable video" : "Disable video"}
                  >
                    {participant.isVideoOff ? 'Enable Video' : 'Disable Video'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(participant.id || participant.socketId)}
                    className="px-2.5 py-1 text-xs font-medium bg-red-600/20 hover:bg-red-600/40 text-red-200 rounded-md border border-red-500/30 transition-colors"
                    title="Remove participant"
                  >
                    Remove
                  </button>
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

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 border border-white/20 rounded-2xl p-6 max-w-md w-full text-gray-100 shadow-2xl">
            <h3 className="text-lg font-semibold text-white mb-4">Room Settings</h3>

            <div className="space-y-4 text-sm">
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
                  {[2, 4, 6, 8, 10, 12, 16, 20].map(num => (
                    <option key={num} value={num} className="bg-gray-800 text-white">{num}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2 border border-white/20 text-gray-200 rounded-lg hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveSettings}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 font-medium transition-colors"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
