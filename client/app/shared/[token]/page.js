"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import { formatDuration, formatDate } from '../../../utils/formatters';

// Public shared-recording page (item 13). Opened from a share link — no
// sign-in, no room membership. The token in the URL is the access control:
// the server only serves the recording to a valid 64-hex token.
export default function SharedRecordingPage({ params }) {
  const { token } = params;
  const [recording, setRecording] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Transcript / Show Notes tab. Read-only — both come with the resolve
  // response above; this page never generates anything.
  const [activeTab, setActiveTab] = useState('transcript');

  useEffect(() => {
    const fetchShared = async () => {
      try {
        const response = await fetch(`http://localhost:5000/api/shared/${token}`);

        if (response.status === 404) {
          throw new Error('This share link is invalid or has been removed.');
        }
        if (!response.ok) {
          throw new Error(`Failed to open share link: ${response.status}`);
        }

        const data = await response.json();

        if (!data.success || !data.recording) {
          throw new Error('This share link is invalid or has been removed.');
        }

        setRecording(data.recording);
      } catch (err) {
        console.error('Error opening shared recording:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchShared();
    }
  }, [token]);

  if (loading) {
    return (
      <div className="container mx-auto p-4">
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      </div>
    );
  }

  if (error || !recording) {
    return (
      <div className="container mx-auto p-8">
        <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 max-w-lg mx-auto text-center">
          <h1 className="font-bold text-xl text-white mb-2">Link not found</h1>
          <p className="text-gray-400">{error || 'This share link is invalid or has been removed.'}</p>
          <div className="mt-6">
            <Link href="/" className="inline-block bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors">
              Go to VartaCast
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // The merged file is rendered in the background after a recording ends.
  // Until it exists there is nothing to play — say so instead of showing
  // a broken player (the old detail page 404'd here).
  if (!recording.mergedFileExists) {
    return (
      <div className="container mx-auto p-8">
        <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 max-w-lg mx-auto text-center">
          <h1 className="font-bold text-xl text-white mb-2">{recording.title || `${recording.userName}'s Recording`}</h1>
          <p className="text-gray-400">This recording is still being rendered. Please try again in a bit.</p>
          <div className="mt-6">
            <button
              onClick={() => window.location.reload()}
              className="inline-block bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors"
            >
              Check again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 max-w-4xl">
      <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 mb-6">
        <h1 className="text-3xl font-bold text-white mb-2">{recording.title || `${recording.userName}'s Recording`}</h1>
        <div className="flex items-center gap-4 text-sm text-gray-400">
          <span>{formatDate(recording.startedAt)}</span>
          <span>{formatDuration(recording.totalDuration)}</span>
          <span className="bg-gray-800 px-3 py-1 rounded-full text-indigo-300">
            Shared with you
          </span>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
        <div className="aspect-video bg-black rounded-lg overflow-hidden border border-white/10">
          <video
            controls
            className="w-full h-full"
            src={`http://localhost:5000/api/shared/${token}/stream`}
          >
            Your browser does not support the video tag.
          </video>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <a
          href={`http://localhost:5000/api/shared/${token}/download`}
          className="inline-block bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors"
        >
          Download recording
        </a>
        {/* Audio-only MP3 mixdown (item 15). Same mixdown file as the
            detail page's Download MP3 button, resolved by share token. */}
        <a
          href={`http://localhost:5000/api/shared/${token}/audio.mp3`}
          className="inline-block bg-emerald-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-emerald-700 transition-colors"
        >
          Download MP3 (audio only)
        </a>
      </div>

      {/* Transcript + show notes (shared-page follow-up to item 13). The
          data arrives with the resolve response — no extra fetch, and
          nothing here ever generates a transcript or notes. Tabs follow
          the TranscriptViewer layout (timestamps + ReactMarkdown notes),
          without its generate buttons. */}
      {(!recording.transcript || recording.transcript.length === 0) && !recording.showNotes ? (
        <p className="text-gray-400 text-sm mt-6">No transcript or show notes for this recording yet.</p>
      ) : (
        <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 mt-6">
          <div className="flex border-b border-white/10 mb-4">
            <button
              onClick={() => setActiveTab('transcript')}
              className={`flex-1 py-3 text-sm font-semibold transition-colors ${activeTab === 'transcript' ? 'text-white border-b-2 border-indigo-500 bg-white/5' : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'}`}
            >
              Transcript
            </button>
            <button
              onClick={() => setActiveTab('shownotes')}
              className={`flex-1 py-3 text-sm font-semibold transition-colors ${activeTab === 'shownotes' ? 'text-white border-b-2 border-orange-500 bg-white/5' : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'}`}
            >
              Show Notes
            </button>
          </div>

          {activeTab === 'transcript' && (
            <div>
              {recording.transcript && recording.transcript.length > 0 ? (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                  {recording.transcript.map((segment, idx) => (
                    <div key={idx} className="flex space-x-3 p-2 rounded-lg">
                      <div className="text-xs font-mono text-indigo-400 pt-0.5 flex-shrink-0 w-12">
                        {formatDuration(segment.start)}
                      </div>
                      <p className="text-sm text-gray-300 leading-relaxed">
                        {segment.text}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 text-sm">No transcript for this recording yet.</p>
              )}
            </div>
          )}

          {activeTab === 'shownotes' && (
            <div>
              {recording.showNotes ? (
                <div className="prose prose-invert prose-sm max-w-none max-h-96 overflow-y-auto pr-2">
                  <ReactMarkdown>{recording.showNotes}</ReactMarkdown>
                </div>
              ) : (
                <p className="text-gray-400 text-sm">No show notes for this recording yet.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
