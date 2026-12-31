import Link from "next/link";

export default function NotFound() {
  return (
    <div className="vc-light flex-1 w-full flex items-center justify-center px-6 py-20">
      <div className="max-w-md text-center">
        <p className="font-mono text-xs tracking-[0.08em] text-[#B3341E] mb-4">404</p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#171614] mb-3">This page is off air.</h1>
        <p className="text-[#4A463F] leading-relaxed mb-8">The link may be old, or the recording was removed.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/" className="inline-flex items-center min-h-[48px] px-6 rounded-full bg-[#C2361F] hover:bg-[#A82E1A] text-white font-semibold">Go home</Link>
          <Link href="/recordings" className="inline-flex items-center min-h-[48px] px-6 rounded-full border border-black/15 bg-[#FAF8F4] text-[#171614] font-semibold">Open library</Link>
        </div>
      </div>
    </div>
  );
}
