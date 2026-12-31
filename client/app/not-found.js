"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function NotFound() {
  // #6/#23/#26: the shared header/footer cannot tell a 404 from the
  // pathname alone (a bad /recordings/<id> URL looks like the dark
  // detail route), so announce it: AppHeader switches to the light
  // pill + Home nav, AppFooter shows the compact footer.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("vartacast-not-found", { detail: true }));
    return () => window.dispatchEvent(new CustomEvent("vartacast-not-found", { detail: false }));
  }, []);

  return (
    <div className="vc-light flex-1 w-full flex items-center justify-center px-6 py-20">
      <div className="max-w-md text-center">
        <p className="font-mono text-xs tracking-[0.08em] text-[#5F5A52] mb-4">404</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#171614] mb-3">This page is off air.</h1>
        <p className="text-[#4A463F] leading-relaxed mb-8">The link may be old, or the recording was removed.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/" className="inline-flex items-center min-h-[48px] px-6 rounded-full bg-[#171614] hover:bg-[#2A2824] text-[#F5F2EB] font-semibold">Go home</Link>
          <Link href="/recordings" className="inline-flex items-center min-h-[48px] px-6 rounded-full border border-black/15 bg-[#FAF8F4] hover:bg-[#EFECE4] text-[#171614] font-semibold">Open library</Link>
        </div>
      </div>
    </div>
  );
}
