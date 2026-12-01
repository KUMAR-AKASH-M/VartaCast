import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { apiFetch } from '../utils/auth';

export default function TranscriptViewer({ recordingId }) {
  const [activeTab, setActiveTab] = useState('transcript');
  const [transcript, setTranscript] = useState(null);
  const [showNotes, setShowNotes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchTranscript = async (forceGenerate = false) => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/recordings/transcribe/${recordingId}`, {
        method: 'POST',
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || 'Failed to generate transcript');
      }
      
      setTranscript(data.transcript);
    } catch (err) {
      console.error('Error fetching transcript:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchShowNotes = async () => {
    setNotesLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/recordings/shownotes/${recordingId}`, {
        method: 'POST',
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || 'Failed to generate show notes');
      }
      
      setShowNotes(data.showNotes);
    } catch (err) {
      console.error('Error fetching show notes:', err);
      setError(err.message);
    } finally {
      setNotesLoading(false);
    }
  };

  const formatTime = (ms) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-gray-900/40 border border-white/5 rounded-xl mt-4 overflow-hidden">
      {/* Tabs Header */}
      <div className="flex border-b border-white/10">
        <button
          onClick={() => setActiveTab('transcript')}
          className={`flex-1 py-3 text-sm font-semibold transition-colors flex items-center justify-center ${activeTab === 'transcript' ? 'text-white border-b-2 border-indigo-500 bg-white/5' : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'}`}
        >
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Transcript
        </button>
        <button
          onClick={() => setActiveTab('shownotes')}
          className={`flex-1 py-3 text-sm font-semibold transition-colors flex items-center justify-center ${activeTab === 'shownotes' ? 'text-white border-b-2 border-orange-500 bg-white/5' : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'}`}
        >
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          Show Notes
        </button>
      </div>

      <div className="p-4">
        {error && (
          <div className="bg-red-900/30 border border-red-500/30 text-red-400 p-3 rounded-lg text-sm mb-4">
            {error}
          </div>
        )}

        {/* TRANSCRIPT TAB */}
        {activeTab === 'transcript' && (
          <div>
            {!transcript && !loading && (
              <div className="flex flex-col items-center justify-center py-6">
                <p className="text-gray-500 text-sm mb-4">No transcript generated yet.</p>
                <button 
                  onClick={() => fetchTranscript()}
                  className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center shadow-lg"
                >
                  Generate Transcript
                </button>
              </div>
            )}
            
            {loading && (
              <div className="flex items-center justify-center p-6 text-gray-400">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-indigo-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Extracting audio & analyzing speech...
              </div>
            )}
            
            {transcript && transcript.length > 0 && (
              <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                {transcript.map((segment, idx) => (
                  <div key={idx} className="flex space-x-3 group hover:bg-white/5 p-2 rounded-lg transition-colors cursor-pointer">
                    <div className="text-xs font-mono text-indigo-400 pt-0.5 flex-shrink-0 w-10">
                      {formatTime(segment.start)}
                    </div>
                    <p className="text-sm text-gray-300 leading-relaxed">
                      {segment.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SHOW NOTES TAB */}
        {activeTab === 'shownotes' && (
          <div>
            {!showNotes && !notesLoading && (
              <div className="flex flex-col items-center justify-center py-6">
                <p className="text-gray-500 text-sm mb-4 text-center px-4">
                  Summarize the transcript into chapters and key takeaways. <br/>
                  <span className="text-xs text-orange-400/80 mt-1 block">(Requires Transcript to be generated first)</span>
                </p>
                <button 
                  onClick={() => fetchShowNotes()}
                  disabled={!transcript && !showNotes} // We need a transcript to make show notes
                  className={`text-xs px-4 py-2 rounded-lg transition-colors flex items-center shadow-lg ${
                    (!transcript && !showNotes) ? 'bg-gray-700 text-gray-500 cursor-not-allowed' : 'bg-orange-600 hover:bg-orange-700 text-white'
                  }`}
                >
                  Generate Show Notes
                </button>
              </div>
            )}

            {notesLoading && (
              <div className="flex items-center justify-center p-6 text-gray-400">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-orange-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                AI is writing notes...
              </div>
            )}

            {showNotes && (
              <div className="prose prose-invert prose-sm max-w-none max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                <ReactMarkdown>{showNotes}</ReactMarkdown>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
