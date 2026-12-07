"use client";

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { formatDuration } from '../utils/formatters';

/**
 * Read-only tabbed viewer for pre-generated transcript segments and markdown
 * show notes. Never triggers transcription or show-notes POST endpoints.
 */
export default function TranscriptTabs({ transcript, showNotes, onSeek, className = 'mt-6' }) {
  const [activeTab, setActiveTab] = useState('transcript');
  const hasTranscript = Array.isArray(transcript) && transcript.length > 0;
  const hasShowNotes = Boolean(showNotes);

  if (!hasTranscript && !hasShowNotes) {
    return (
      <p className={`text-gray-400 text-sm ${className}`.trim()}>
        No transcript or show notes for this recording yet.
      </p>
    );
  }

  return (
    <div className={`bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 ${className}`.trim()}>
      <div className="flex border-b border-white/10 mb-4" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'transcript'}
          onClick={() => setActiveTab('transcript')}
          className={`flex-1 py-3 text-sm font-semibold transition-colors ${activeTab === 'transcript' ? 'text-white border-b-2 border-indigo-500 bg-white/5' : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'}`}
        >
          Transcript
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'shownotes'}
          onClick={() => setActiveTab('shownotes')}
          className={`flex-1 py-3 text-sm font-semibold transition-colors ${activeTab === 'shownotes' ? 'text-white border-b-2 border-orange-500 bg-white/5' : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'}`}
        >
          Show Notes
        </button>
      </div>

      {activeTab === 'transcript' && (
        <div role="tabpanel">
          {hasTranscript ? (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
              {transcript.map((segment, idx) => {
                const timestamp = formatDuration(segment.start);
                if (onSeek) {
                  return (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => onSeek(segment.start)}
                      title={`Jump to ${timestamp}`}
                      className="w-full text-left flex space-x-3 p-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-mono text-indigo-400 pt-0.5 flex-shrink-0 w-12">
                        {timestamp}
                      </div>
                      <p className="text-sm text-gray-300 leading-relaxed">
                        {segment.text}
                      </p>
                    </button>
                  );
                }

                return (
                  <div key={idx} className="flex space-x-3 p-2 rounded-lg">
                    <div className="text-xs font-mono text-indigo-400 pt-0.5 flex-shrink-0 w-12">
                      {timestamp}
                    </div>
                    <p className="text-sm text-gray-300 leading-relaxed">
                      {segment.text}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-gray-400 text-sm">No transcript for this recording yet.</p>
          )}
        </div>
      )}

      {activeTab === 'shownotes' && (
        <div role="tabpanel">
          {hasShowNotes ? (
            <div className="prose prose-invert prose-sm max-w-none max-h-96 overflow-y-auto pr-2">
              <ReactMarkdown>{showNotes}</ReactMarkdown>
            </div>
          ) : (
            <p className="text-gray-400 text-sm">No show notes for this recording yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
