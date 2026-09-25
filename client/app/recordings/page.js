"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';

// Use internal formatting functions instead of importing the utilities that don't exist yet
function formatDuration(ms) {
  if (!ms) return '00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleString();
}

export default function RecordingsPage() {
  const [rooms, setRooms] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Fetch rooms with recordings
  useEffect(() => {
    const fetchRooms = async () => {
      try {
        setLoading(true);
        const response = await fetch('http://localhost:5000/api/rooms/with-recordings');
        
        if (!response.ok) {
          throw new Error(`Failed to fetch rooms: ${response.status}`);
        }
        
        const data = await response.json();
        setRooms(data.rooms || []);
        
        // Auto-select the first room
        if (data.rooms && data.rooms.length > 0 && !selectedRoom) {
          setSelectedRoom(data.rooms[0].roomId);
        }
      } catch (err) {
        console.error('Error fetching rooms:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    
    fetchRooms();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Remove selectedRoom dependency to avoid infinite loop
  
  // Fetch recordings when a room is selected
  useEffect(() => {
    const fetchRecordings = async () => {
      if (!selectedRoom) return;
      
      try {
        setLoading(true);
        const response = await fetch(`http://localhost:5000/api/recordings/${selectedRoom}`);
        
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
    
    if (selectedRoom) {
      fetchRecordings();
    }
  }, [selectedRoom]);
  
  const handleSelectRoom = (roomId) => {
    setSelectedRoom(roomId);
  };
  
  return (
    <div className="container mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold mb-6">Recordings</h1>
      
      {loading && !recordings.length ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      ) : error ? (
        <div className="bg-red-900/30 border border-red-500/50 text-red-400 p-4 rounded-xl">
          Error: {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {rooms.length > 0 && (
            <div className="bg-gray-900/60 border border-white/10 shadow-xl rounded-2xl p-6">
              <h2 className="text-xl font-semibold mb-4 text-white">Select a Room</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {rooms.map(room => (
                  <button
                    key={room.roomId}
                    className={`p-4 rounded-xl text-left transition-all ${
                      selectedRoom === room.roomId 
                        ? 'bg-indigo-600 border-indigo-500 shadow-[0_0_15px_rgba(79,70,229,0.3)]' 
                        : 'bg-gray-800 hover:bg-gray-700 border-white/5'
                    } border`}
                    onClick={() => handleSelectRoom(room.roomId)}
                  >
                    <div className="font-medium text-white">{room.roomId}</div>
                    <div className={`text-xs mt-1 ${selectedRoom === room.roomId ? 'text-indigo-200' : 'text-gray-400'}`}>
                      {room.recordingCount} recording{room.recordingCount !== 1 ? 's' : ''} • {formatDate(room.lastRecording)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
          
          {selectedRoom && (
            <div className="bg-gray-900/60 border border-white/10 shadow-xl rounded-2xl overflow-hidden">
              <div className="p-6 border-b border-white/10 flex justify-between items-center bg-gray-800/50">
                <h2 className="text-xl font-semibold text-white">Recordings for Room: <span className="text-indigo-400">{selectedRoom}</span></h2>
                
                {recordings.length > 1 && (
                  <Link 
                    href={`/recordings/sync/${selectedRoom}`}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-600/20 font-medium"
                  >
                    Timeline Editor
                  </Link>
                )}
              </div>
              
              {recordings.length > 0 ? (
                <div className="divide-y divide-white/10">
                  {recordings.map(recording => (
                    <Link
                      key={recording.id}
                      href={`/recordings/${recording.id}`}
                      className="block p-6 hover:bg-gray-800/80 transition-colors"
                    >
                      <div className="flex justify-between items-center">
                        <div>
                          <div className="font-medium text-white text-lg">{recording.userName}'s Recording</div>
                          <div className="text-sm text-gray-400 mt-1">
                            {formatDate(recording.startedAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="text-sm font-medium bg-gray-800 text-gray-300 px-3 py-1 rounded-full">
                            {formatDuration(recording.duration)}
                          </span>
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500 group-hover:text-white transition-colors" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                          </svg>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center text-gray-400">
                  <div className="text-xl font-medium text-white mb-2">No recordings found for this room.</div>
                  <p>Start a session to capture moments.</p>
                </div>
              )}
            </div>
          )}
          
          {!selectedRoom && rooms.length === 0 && (
            <div className="bg-gray-900/60 border border-white/10 shadow-xl rounded-2xl p-12 text-center">
              <h3 className="font-medium text-xl text-white mb-3">No Recording Sessions Found</h3>
              <p className="text-gray-400 mb-6">Create a room and start recording to see your media here.</p>
              <Link href="/" className="inline-block bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors">
                Go to Lobby
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
