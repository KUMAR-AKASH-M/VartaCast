import Link from "next/link";

export const metadata = {
  title: "Privacy — VartaCast Studio",
  description: "What account and recording data VartaCast stores.",
};

export default function PrivacyPage() {
  return (
    <div className="vc-light flex-1 w-full py-14 px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <Link
            href="/"
            className="text-sm font-medium inline-flex items-center min-h-[44px] text-[#B3341E] hover:text-[#B3341E] transition-colors"
          >
            ← Back to VartaCast
          </Link>
          <h1 className="text-3xl font-bold text-white mt-4">Privacy</h1>
          <p className="text-base text-gray-300 mt-2 leading-relaxed">
            Summary of what VartaCast collects and stores based on how the application operates.
          </p>
        </div>

        <div className="space-y-6 bg-gray-900/80 border border-white/15 rounded-2xl p-6 sm:p-8 text-base text-gray-200 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Host sign-in (Google)</h2>
            <p>
              Hosts sign in with a Google ID token. The server stores your Google account ID,
              email address, display name, profile picture URL, and last sign-in timestamp, and
              keeps your active session token in browser storage.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Guest access</h2>
            <p>
              Guests do not create accounts or sign in. When opening a host invite link, guests
              enter a display name stored locally in the browser to label their participant track.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Recordings and transcripts</h2>
            <p>
              Audio and video chunks are captured on each device during a studio session and
              uploaded to the VartaCast server, where they are merged into recordings alongside
              optional MP3 exports, transcripts, show notes, and trimmed copies. Recordings stay on
              the server until deleted by their owner.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Invite and share links</h2>
            <p>
              Signed guest invite links and episode share links expire after 7 days and can be
              revoked by the host or recording owner at any time. Active studio room records
              expire after 24 hours.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
