import { useState } from 'react';
import { apiFetch } from '../utils/auth';

// Share a recording with a public link (item 13).
// Minting is a click, not automatic on mount: creating a link makes the
// recording public to anyone who has it, so it only happens when the
// owner asks for it. Minting is idempotent server-side — creating twice
// returns the same token, so an old link never breaks.
export default function ShareRecording({ recordingId }) {
  const [shareUrl, setShareUrl] = useState(null);
  const [shareExpiresAt, setShareExpiresAt] = useState(null);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState(false);

  const createLink = async () => {
    setCreating(true);
    setError(null);
    setNotice(null);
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
      setShareExpiresAt(data.shareExpiresAt || null);
    } catch (err) {
      console.error('Error creating share link:', err);
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  // Revoke the link (item 16). Owner-only server-side; on success the
  // old link stops working everywhere, and the card goes back to the
  // create button — re-minting afterwards issues a fresh token.
  const revokeLink = async () => {
    setRevoking(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/recordings/${recordingId}/share`, {
        method: 'DELETE'
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to revoke share link');
      }

      setShareUrl(null);
      setShareExpiresAt(null);
      setNotice('Share link revoked. The old link no longer works.');
    } catch (err) {
      console.error('Error revoking share link:', err);
      setError(err.message);
    } finally {
      setRevoking(false);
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
        Links expire after 7 days and can be revoked at any time.
      </p>

      {error && (
        <div className="bg-red-900/30 border border-red-500/50 text-red-400 text-sm p-3 rounded-xl mb-4">
          {error}
        </div>
      )}

      {notice && (
        <div className="bg-green-900/30 border border-green-500/50 text-green-400 text-sm p-3 rounded-xl mb-4">
          {notice}
        </div>
      )}

      {!shareUrl ? (
        <button
          onClick={createLink}
          disabled={creating}
          className="w-full bg-[#F5F2EB] text-[#171614] px-4 min-h-[44px] rounded-full font-semibold hover:bg-white transition-colors disabled:opacity-50"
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
              className="flex-1 min-w-0 bg-gray-800 text-gray-200 text-base sm:text-sm px-3 min-h-[44px] rounded-xl border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F2EB]"
            />
            <button
              onClick={copyLink}
              className="shrink-0 border border-white/25 text-[#F5F2EB] px-4 min-h-[44px] rounded-full font-semibold hover:bg-white/10 transition-colors"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-3 text-sm text-gray-200 underline underline-offset-4 hover:text-white"
          >
            Open link in a new tab &rarr;
          </a>
          <button
            onClick={revokeLink}
            disabled={revoking}
            className="inline-block mt-3 ml-4 text-sm text-red-400 hover:text-red-300 disabled:opacity-50"
          >
            {revoking ? 'Revoking...' : 'Revoke link'}
          </button>
          {shareExpiresAt && (
            <p className="mt-2 text-xs text-gray-400">
              Link expires on {new Date(shareExpiresAt).toLocaleDateString()}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
