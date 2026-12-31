"use client";

// Post-production (sync/edit/detail) is intentionally dark Oxide Booth,
// unlike the light Oxide Desk library — recording work stays in the studio.

import { useState, useEffect } from 'react';
import Link from 'next/link';
import RecordingTimeline from '../../../../components/RecordingTimeline';
import { apiFetch, getSessionUser } from '../../../../utils/auth';

export default function EditRecordingPage({ params }) {
  const { recordingId } = params;
  const [recording, setRecording] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sessionUser, setSessionUser] = useState(null);

  useEffect(() => {
    setSessionUser(getSessionUser());
  }, []);

  useEffect(() => {
    if (!recordingId) return;
    let cancelled = false;

    const load = async () => {
      try {
        const res = await apiFetch(`/api/recordings/download-info/${recordingId}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.recording) {
          throw new Error(data.message || `Failed to load recording (${res.status})`);
        }
        if (!cancelled) setRecording(data.recording);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [recordingId]);

  if (loading) {
    return (
      <div className="container mx-auto p-8 flex justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#F5F2EB]" />
      </div>
    );
  }

  if (error || !recording) {
    return (
      <div className="container mx-auto p-8 max-w-lg">
        <div className="bg-red-900/30 border border-red-500/40 text-red-200 p-6 rounded-2xl text-center">
          <h1 className="text-xl font-bold text-white mb-2">Cannot open timeline editor</h1>
          <p className="text-sm mb-6">{error || 'Recording not found.'}</p>
          <Link href="/recordings" className="inline-block px-5 py-2 bg-[#F5F2EB] hover:bg-white text-[#171614] text-sm font-semibold min-h-[44px] inline-flex items-center rounded-full">
            Back to Recordings
          </Link>
        </div>
      </div>
    );
  }

  const isOwner = Boolean(sessionUser && recording.userId === sessionUser.id);
  if (!isOwner) {
    return (
      <div className="container mx-auto p-8 max-w-lg">
        <div className="bg-gray-900/70 border border-white/10 text-gray-200 p-6 rounded-2xl text-center">
          <h1 className="text-xl font-bold text-white mb-2">Owner access required</h1>
          <p className="text-sm text-[#9E9990] mb-6">
            Only the recording owner can trim and export a copy of this episode.
          </p>
          <Link href={`/recordings/${recordingId}`} className="inline-block px-5 py-2 bg-[#F5F2EB] hover:bg-white text-[#171614] text-sm font-semibold min-h-[44px] inline-flex items-center rounded-full">
            Back to Episode
          </Link>
        </div>
      </div>
    );
  }

  if (!recording.mergedFileExists) {
    return (
      <div className="container mx-auto p-8 max-w-lg">
        <div className="bg-gray-900/70 border border-white/10 text-gray-200 p-6 rounded-2xl text-center">
          <h1 className="text-xl font-bold text-white mb-2">Recording still processing</h1>
          <p className="text-sm text-[#9E9990] mb-6">
            Wait until this recording finishes merging before trimming it.
          </p>
          <Link href={`/recordings/${recordingId}`} className="inline-block px-5 py-2 bg-[#F5F2EB] hover:bg-white text-[#171614] text-sm font-semibold min-h-[44px] inline-flex items-center rounded-full">
            Back to Episode
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl w-full mx-auto py-8 px-4">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/recordings/${recordingId}`} className="text-sm text-[#9E9990] hover:text-white transition-colors">
            &larr; Back to Episode
          </Link>
          <h1 className="text-2xl font-bold text-white mt-2">Trim: {recording.title}</h1>
        </div>
      </div>

      <RecordingTimeline recording={recording} />
    </div>
  );
}
