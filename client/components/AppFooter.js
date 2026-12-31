"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Compact footer for subpages. The landing page keeps its own giant
 * bleed wordmark footer; room/recording-detail routes stay chrome-free.
 */
export default function AppFooter() {
  const pathname = usePathname();
  const show =
    ["/recordings", "/privacy", "/terms", "/support"].includes(pathname) ||
    pathname?.startsWith("/shared/");

  if (!show) return null;

  return (
    <footer className="vc-subfooter">
      <div className="vc-subfooter-inner">
        <Link href="/" className="vc-logo">
          <span className="vc-dot" aria-hidden="true" />
          VartaCast
        </Link>
        <span className="vc-subfooter-stack">Next.js · WebRTC · faster-whisper</span>
        <nav aria-label="Footer" className="vc-subfooter-links">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/support">Support</Link>
          <a href="https://github.com/KUMAR-AKASH-M/VartaCast">GitHub</a>
        </nav>
      </div>
    </footer>
  );
}
