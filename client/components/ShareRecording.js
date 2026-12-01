import { useState } from 'react';
import { apiFetch } from '../utils/auth';

// Share a recording with a public link (item 13).
// Minting is a click, not automatic on mount: creating a link makes the
// recording public to anyone who has it, so it only happens when the
// owner asks for it. Minting is idempotent server-side — creating twice
// returns the same token, so an old link never breaks.
export default function ShareRecording({ recordingId }) {
  const [shareUrl, setShareUrl] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  const createLink = async () => {
    setCreating(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/recordings/${recordingId}/share`, {
        method: 'POST'
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.shareToken) {
        throw new Error(data.message || 'Failed to create share link');
      }

      // The link points at this app, not the API server — build it from
      // the page's own origin so it stays correct on any host.
      setShareUrl(`${window.location.origin}/shared/${data.shareToken}`);
    } catch (err) {
      console.error('Error creating share link:', err);
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch (err) {
      // Clipboard API needs a secure context; fall back to a select + copy.
      const input = document.createElement('textarea');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-gray-900/60 border border-white/10 rounded-2xl shadow-xl p-6">
      <h2 className="text-xl font-bold text-white mb-2">Share this recording</h2>
      <p className="text-sm text-gray-400 mb-4">
        Anyone with the link can watch and download this recording. No sign-in needed.
      </p>

      {error && (
        <div className="bg-red-900/30 border border-red-500/50 text-red-400 text-sm p-3 rounded-xl mb-4">
          {error}
        </div>
      )}

      {!shareUrl ? (
        <button
          onClick={createLink}
          disabled={creating}
          className="w-full bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50"
        >
          {creating ? 'Creating link...' : 'Create share link'}
        </button>
      ) : (
        <div>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 bg-gray-800 text-gray-200 text-sm px-3 py-2 rounded-lg border border-white/10 outline-none"
            />
            <button
              onClick={copyLink}
              className="shrink-0 bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-3 text-sm text-indigo-400 hover:text-indigo-300"
          >
            Open link in a new tab &rarr;
          </a>
        </div>
      )}
    </div>
  );
}
