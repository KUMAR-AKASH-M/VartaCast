"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import TranscriptTabs from '../../../components/TranscriptTabs';
import { formatDuration, formatDate } from '../../../utils/formatters';
import { API_URL } from '../../../utils/auth';

// Public shared-recording page (item 13). Opened from a share link — no
// sign-in, no room membership. The token in the URL is the access control:
// the server only serves the recording to a valid 64-hex token.
export default function SharedRecordingPage({ params }) {
  const { token } = params;
  const [recording, setRecording] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchShared = async () => {
      try {
        const response = await fetch(`${API_URL}/api/shared/${token}`);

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
      <div className="vc-light container mx-auto p-4">
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500"></div>
        </div>
      </div>
    );
  }

  if (error || !recording) {
    return (
      <div className="vc-light container mx-auto p-8">
        <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 max-w-lg mx-auto text-center">
          <h1 className="font-bold text-xl text-white mb-2">Link not found</h1>
          <p className="text-gray-400">{error || 'This share link is invalid or has been removed.'}</p>
          <div className="mt-6">
            <Link href="/" className="inline-block bg-[#C2361F] text-white px-6 py-2 rounded-full font-semibold hover:bg-[#A82E1A] min-h-[44px] inline-flex items-center transition-colors">
              Go to VartaCast
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Until the recording finishes and merges, show an honest status state
  // instead of a broken player or partial chunk files.
  if (!recording.mergedFileExists) {
    const isStillRecording = recording.isComplete === false;
    return (
      <div className="vc-light container mx-auto p-8">
        <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 max-w-lg mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-4 bg-white/10 border border-white/15 text-orange-300">
            {isStillRecording ? (
              <>
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block" />
                Recording in progress
              </>
            ) : (
              'Rendering'
            )}
          </div>
          <h1 className="font-bold text-xl text-white mb-2">{recording.title || `${recording.userName}'s Recording`}</h1>
          <p className="text-gray-400">
            {isStillRecording
              ? 'This recording is still in progress. Check back once the meeting stops recording to watch and download.'
              : 'This recording is still being rendered. Please try again in a bit.'}
          </p>
          <div className="mt-6">
            <button
              onClick={() => window.location.reload()}
              className="inline-block bg-[#C2361F] text-white px-6 py-2 rounded-full font-semibold hover:bg-[#A82E1A] min-h-[44px] inline-flex items-center transition-colors"
            >
              Check again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="vc-light container mx-auto py-8 px-4 max-w-4xl">
      <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6 mb-6">
        <h1 className="text-3xl font-bold text-white mb-2">{recording.title || `${recording.userName}'s Recording`}</h1>
        <div className="flex items-center gap-4 text-sm text-gray-400">
          <span>{formatDate(recording.startedAt)}</span>
          <span className="tabular-nums">{formatDuration(recording.totalDuration)}</span>
          <span className="bg-gray-800 px-3 py-1 rounded-full text-indigo-300">
            Shared with you
          </span>
        </div>
      </div>

      <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-3 mb-6">
        <div className="aspect-video bg-black rounded-xl overflow-hidden border border-white/10">
          <video
            controls
            className="w-full h-full"
            src={`${API_URL}/api/shared/${token}/stream`}
          >
            Your browser does not support the video tag.
          </video>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <a
          href={`${API_URL}/api/shared/${token}/download`}
          className="inline-block bg-[#C2361F] text-white px-6 py-2 rounded-full font-semibold hover:bg-[#A82E1A] min-h-[44px] inline-flex items-center transition-colors"
        >
          Download recording
        </a>
        {/* Audio-only MP3 mixdown (item 15). Same mixdown file as the
            detail page's Download MP3 button, resolved by share token. */}
        <a
          href={`${API_URL}/api/shared/${token}/audio.mp3`}
          className="inline-block bg-[#2F5D3D] text-white px-6 py-2 rounded-full font-semibold hover:bg-[#274E33] min-h-[44px] inline-flex items-center transition-colors"
        >
          Download MP3 (audio only)
        </a>
      </div>

      {/* Transcript + show notes (shared-page follow-up to item 13). The
          data arrives with the resolve response — no extra fetch, and
          nothing here ever generates a transcript or notes. */}
      <TranscriptTabs
        transcript={recording.transcript}
        showNotes={recording.showNotes}
      />
    </div>
  );
}
