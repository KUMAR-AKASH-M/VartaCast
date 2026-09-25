"use client";

import { useState, useEffect } from 'react';

export default function RecordingsList({ roomId }) {
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedRecording, setSelectedRecording] = useState(null);
  const [recordingDetails, setRecordingDetails] = useState(null);
  
  // Format date for display
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };
  
  // Format duration for display
  const formatDuration = (ms) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };
  
  // Format file size for display
  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };
  
  // Fetch recordings for the room
  useEffect(() => {
    const fetchRecordings = async () => {
      try {
        setLoading(true);
        const response = await fetch(`http://localhost:5000/api/recordings/${roomId}`);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch recordings: ${response.status}`);
        }
        
        const data = await response.json();
        setRecordings(data.recordings || []);
      } catch (err) {
        console.error('Error fetching recordings:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    
    if (roomId) {
      fetchRecordings();
    }
  }, [roomId]);
  
  // Fetch recording details when selected
  useEffect(() => {
    const fetchRecordingDetails = async () => {
      if (!selectedRecording) return;
      
      try {
        const response = await fetch(`http://localhost:5000/api/recordings/${roomId}/${selectedRecording}`);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch recording details: ${response.status}`);
        }
        
        const data = await response.json();
        setRecordingDetails(data.recording || null);
      } catch (err) {
        console.error('Error fetching recording details:', err);
        setError(err.message);
      }
    };
    
    fetchRecordingDetails();
  }, [roomId, selectedRecording]);
  
  // Handle recording selection
  const handleSelectRecording = (recordingId) => {
    setSelectedRecording(recordingId === selectedRecording ? null : recordingId);
  };
  
  if (loading) {
    return (
      <div className="p-4 border rounded-lg bg-white shadow-sm">
        <p className="text-center text-gray-500">Loading recordings...</p>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="p-4 border rounded-lg bg-red-50 text-red-700">
        <p>Error: {error}</p>
      </div>
    );
  }
  
  if (recordings.length === 0) {
    return (
      <div className="p-6 border rounded-lg bg-white shadow-sm text-center">
        <p className="text-gray-500">No recordings available for this room yet.</p>
        <p className="text-sm text-gray-400 mt-2">
          Start recording to capture your session in high quality.
        </p>
      </div>
    );
  }
  
  return (
    <div className="bg-white border rounded-lg shadow-sm">
      <h3 className="text-lg font-semibold p-4 border-b">
        Session Recordings
      </h3>
      
      <div className="divide-y">
        {/* Recording list */}
        {recordings.map((recording) => (
          <div key={recording.id} className="p-4 hover:bg-gray-50">
            <button 
              className="w-full text-left"
              onClick={() => handleSelectRecording(recording.id)}
            >
              <div className="flex justify-between items-center">
                <div>
                  <div className="font-medium">{recording.userName}'s Recording</div>
                  <div className="text-sm text-gray-500">
                    {formatDate(recording.startedAt)}
                  </div>
                </div>
                <div className="text-sm text-gray-500">
                  {formatDuration(recording.duration)} • {formatFileSize(recording.size)}
                </div>
              </div>
            </button>
            
            {/* Expanded recording details */}
            {selectedRecording === recording.id && recordingDetails && (
              <div className="mt-4 border-t pt-4">
                <h4 className="text-sm font-medium mb-2">Timeline</h4>
                
                <div className="relative h-12 bg-gray-100 rounded overflow-hidden mb-4">
                  {/* Timeline visualization */}
                  <div className="absolute inset-y-0 bg-blue-100 border-l-2 border-r-2 border-blue-500" 
                    style={{ 
                      left: '10%', 
                      width: '80%' 
                    }}>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-xs text-blue-800 font-medium">
                        {recording.userName}
                      </span>
                    </div>
                  </div>
                  
                  {/* Synced recordings */}
                  {recordingDetails.syncedRecordings?.map((sync, i) => (
                    <div 
                      key={sync.id}
                      className="absolute inset-y-0 bg-green-100 border-l-2 border-r-2 border-green-500" 
                      style={{ 
                        left: '20%', 
                        width: '60%',
                        top: `${i * 16 + 24}px`
                      }}
                    >
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-xs text-green-800 font-medium">
                          {sync.userName}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <button className="px-4 py-2 border rounded text-sm bg-blue-50 text-blue-700 hover:bg-blue-100">
                    Play Recording
                  </button>
                  
                  {recordingDetails.syncedRecordings?.length > 0 && (
                    <button className="px-4 py-2 border rounded text-sm bg-green-50 text-green-700 hover:bg-green-100">
                      Play Synchronized
                    </button>
                  )}
                </div>
                
                <div className="mt-4">
                  <h4 className="text-sm font-medium mb-2">Chunks ({recordingDetails.chunks.length})</h4>
                  <div className="max-h-48 overflow-y-auto text-xs">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-2 py-1 text-left">Chunk</th>
                          <th className="px-2 py-1 text-left">Time</th>
                          <th className="px-2 py-1 text-left">Size</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {recordingDetails.chunks.map((chunk) => (
                          <tr key={chunk.index} className="hover:bg-gray-50">
                            <td className="px-2 py-1">{chunk.index + 1}</td>
                            <td className="px-2 py-1">
                              {formatDuration((chunk.endTime - chunk.startTime) / 1000)}
                            </td>
                            <td className="px-2 py-1">{formatFileSize(chunk.size)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
