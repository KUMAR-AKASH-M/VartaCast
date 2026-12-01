"use client";

import { useState } from 'react';
import { apiFetch } from '../utils/auth';
import socket from '../utils/socket';

export default function HostControls({
  roomId,
  participants,
  isHost,
  onRemoveParticipant,
  onMuteParticipant,
  onDisableVideo,
  onStartRecordingForAll,
  onStopRecordingForAll,
  hostDeviceId,
  sessionSettings,
  onUpdateSettings
}) {
  const [showParticipantControls, setShowParticipantControls] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [settings, setSettings] = useState(sessionSettings || {
    maxParticipants: 10,
    autoRecording: false,
    allowGuestRecording: true,
    hostOnlyChat: false
  });

  // Doesn't show host controls if user is not the host
  if (!isHost) {
    return null;
  }

  const handleSettingChange = (setting, value) => {
    const newSettings = { ...settings, [setting]: value };
    setSettings(newSettings);
  };

  const saveSettings = () => {
    onUpdateSettings(settings);
    setShowSettingsModal(false);
    
    // Emit settings update to server
    socket.emit('update-room-settings', {
      roomId,
      settings
    });
  };

  const handleRemoveParticipant = (participantId) => {
    if (window.confirm('Are you sure you want to remove this participant?')) {
      onRemoveParticipant(participantId);
      
      // Emit kick event to server
      socket.emit('host-action', {
        roomId,
        action: 'kick',
        targetId: participantId
      });
    }
  };

  const handleMuteParticipant = (participantId, muted) => {
    onMuteParticipant(participantId, muted);
    
    // Emit mute event to server
    socket.emit('host-action', {
      roomId,
      action: 'mute',
      targetId: participantId,
      value: muted
    });
  };

  const handleDisableVideo = (participantId, disabled) => {
    onDisableVideo(participantId, disabled);
    
    // Emit disable video event to server
    socket.emit('host-action', {
      roomId,
      action: 'video',
      targetId: participantId,
      value: disabled
    });
  };

  const handleStartRecordingForAll = () => {
    if (window.confirm('Start recording for all participants?')) {
      onStartRecordingForAll();
      
      // Emit start recording for all event to server
      socket.emit('host-action', {
        roomId,
        action: 'start-recording-all'
      });
    }
  };

  const handleStopRecordingForAll = () => {
    if (window.confirm('Stop recording for all participants?')) {
      onStopRecordingForAll();
      
      // Emit stop recording for all event to server
      socket.emit('host-action', {
        roomId,
        action: 'stop-recording-all'
      });
    }
  };

  const handleComposeRoom = async () => {
    if (window.confirm('Trigger cloud composition for this room? Make sure all recordings are stopped.')) {
      setIsComposing(true);
      try {
        const response = await apiFetch(`/api/recordings/compose/${roomId}`, {
          method: 'POST'
        });
        
        if (response.ok) {
          alert('Composition started in the background. It will be available on the server soon.');
        } else {
          alert('Failed to start composition.');
        }
      } catch (err) {
        console.error('Error triggering composition:', err);
        alert('Error triggering composition');
      } finally {
        setIsComposing(false);
      }
    }
  };

  return (
    <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-4 mb-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center">
          <div className="bg-indigo-100 p-2 rounded-full mr-3">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-600" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
            </svg>
          </div>
          <div>
            <h3 className="font-medium">Host Controls</h3>
            <p className="text-xs text-gray-500">You are the host of this room</p>
          </div>
        </div>
        <div className="flex space-x-2">
          <button
            onClick={() => setShowSettingsModal(true)}
            className="px-3 py-1 bg-white border border-gray-300 rounded-md hover:bg-gray-50 text-sm"
          >
            Settings
          </button>
          <button
            onClick={() => setShowParticipantControls(!showParticipantControls)}
            className="px-3 py-1 bg-white border border-gray-300 rounded-md hover:bg-gray-50 text-sm"
          >
            {showParticipantControls ? 'Hide Controls' : 'Manage Participants'}
          </button>
        </div>
      </div>
      
      <div className="flex space-x-2">
        <button
          onClick={handleStartRecordingForAll}
          className="px-3 py-1 flex-1 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 text-sm"
        >
          Start Recording for All
        </button>
        <button
          onClick={handleStopRecordingForAll}
          className="px-3 py-1 flex-1 bg-red-600 text-white rounded-md hover:bg-red-700 text-sm"
        >
          Stop Recording for All
        </button>
        <button
          onClick={handleComposeRoom}
          disabled={isComposing}
          className={`px-3 py-1 flex-1 text-white rounded-md text-sm ${isComposing ? 'bg-gray-400' : 'bg-green-600 hover:bg-green-700'}`}
        >
          {isComposing ? 'Composing...' : 'Compose Room (Cloud)'}
        </button>
      </div>
      
      {/* Participant controls */}
      {showParticipantControls && (
        <div className="mt-4 border-t border-indigo-100 pt-4">
          <h4 className="font-medium text-sm mb-2">Participant Controls</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {participants.filter(p => (p.id || p.socketId) !== socket.id).map((participant) => (
              <div key={participant.id || participant.socketId} className="bg-white p-2 rounded-md border border-gray-200 flex items-center justify-between">
                <div>
                  <div className="font-medium text-sm">{participant.name}</div>
                  <div className="text-xs text-gray-500">
                    {participant.isMuted ? 'Muted' : 'Unmuted'}{' · '}
                    {participant.isVideoOff ? 'Video Off' : 'Video On'}
                  </div>
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={() => handleMuteParticipant(participant.id || participant.socketId, !participant.isMuted)}
                    className="p-1 text-xs bg-gray-100 hover:bg-gray-200 rounded"
                    title={participant.isMuted ? "Unmute participant" : "Mute participant"}
                  >
                    {participant.isMuted ? 'Unmute' : 'Mute'}
                  </button>
                  <button
                    onClick={() => handleDisableVideo(participant.id || participant.socketId, !participant.isVideoOff)}
                    className="p-1 text-xs bg-gray-100 hover:bg-gray-200 rounded"
                    title={participant.isVideoOff ? "Enable video" : "Disable video"}
                  >
                    {participant.isVideoOff ? 'Enable Video' : 'Disable Video'}
                  </button>
                  <button
                    onClick={() => handleRemoveParticipant(participant.id || participant.socketId)}
                    className="p-1 text-xs bg-red-100 hover:bg-red-200 text-red-600 rounded"
                    title="Remove participant"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
            
            {participants.filter(p => (p.id || p.socketId) !== socket.id).length === 0 && (
              <div className="text-center py-2 text-sm text-gray-500">
                No other participants in this room
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-medium mb-4">Room Settings</h3>
            
            <div className="space-y-4">
              <div>
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={settings.autoRecording}
                    onChange={(e) => handleSettingChange('autoRecording', e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  <span>Auto-start recording for new participants</span>
                </label>
              </div>
              
              <div>
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={settings.allowGuestRecording}
                    onChange={(e) => handleSettingChange('allowGuestRecording', e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  <span>Allow guests to record themselves</span>
                </label>
              </div>
              
              <div>
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={settings.hostOnlyChat}
                    onChange={(e) => handleSettingChange('hostOnlyChat', e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  <span>Only host can send chat messages</span>
                </label>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Maximum participants
                </label>
                <select
                  value={settings.maxParticipants}
                  onChange={(e) => handleSettingChange('maxParticipants', parseInt(e.target.value))}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                >
                  {[2, 4, 6, 8, 10, 12, 16, 20].map(num => (
                    <option key={num} value={num}>{num}</option>
                  ))}
                </select>
              </div>
            </div>
            
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={saveSettings}
                className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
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
