"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Compact footer for subpages (#17/#26): same vermilion dot + logo +
 * links everywhere it shows. The landing page keeps its own giant
 * bleed wordmark footer (Kumar-approved); room/recording-detail
 * (dark post-production) routes stay chrome-free. 404 announces
 * itself via app/not-found.js so it gets this footer too.
 */
export default function AppFooter() {
  const pathname = usePathname();
  const [isNotFound, setIsNotFound] = useState(false);

  useEffect(() => { setIsNotFound(false); }, [pathname]);
  useEffect(() => {
    const onNotFound = (e) => setIsNotFound(Boolean(e.detail));
    window.addEventListener("vartacast-not-found", onNotFound);
    return () => window.removeEventListener("vartacast-not-found", onNotFound);
  }, []);

  const show =
    isNotFound ||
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
