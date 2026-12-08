"use client";

import { useState } from "react";
import Link from "next/link";
import { HoverEffect } from "@/components/aceternity/card-hover-effect";
import {
  Video,
  Link2,
  Scissors,
  FileText,
  Mic,
  ChevronDown,
  Share2,
  Database,
  UserCheck,
} from "lucide-react";

const HOW_IT_WORKS_STEPS = [
  {
    number: "01",
    title: "Open a studio",
    description: "Create a room and invite guests with a single link.",
    icon: <Mic className="w-4 h-4" />,
  },
  {
    number: "02",
    title: "Hit record",
    description: "Everyone talks normally — nothing depends on the call staying clear.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    number: "03",
    title: "Trim & share",
    description: "Cut mistakes in your library, grab an MP3 or video, and share.",
    icon: <Share2 className="w-4 h-4" />,
  },
];

const FEATURE_ITEMS = [
  {
    step: "Quality",
    title: "Separate recordings per person",
    description:
      "Each person is recorded separately, so one bad mic doesn't ruin the episode.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    step: "Links",
    title: "Guest & episode share links",
    description:
      "Invite guests by name with no account. Publish finished episodes on revocable 7-day links.",
    icon: <Link2 className="w-4 h-4" />,
  },
  {
    step: "Editing",
    title: "Keep your original safe",
    description:
      "Trim mistakes out of any finished episode without changing your original.",
    icon: <Scissors className="w-4 h-4" />,
  },
  {
    step: "Transcripts",
    title: "Timestamped transcripts & notes",
    description:
      "Read searchable, time-synced transcripts for every recording. Review clean episode notes alongside playback.",
    icon: <FileText className="w-4 h-4" />,
  },
];

const FAQ_ITEMS = [
  {
    question: "What can I download?",
    answer: "MP3 audio, full 1080p video, and a transcript with timestamps.",
  },
  {
    question: "How long do share links last?",
    answer: "7 days — you can turn a link off any time.",
  },
];

const YOU_WAVE_BARS = [
  8, 16, 12, 22, 14, 19, 9, 24, 17, 11, 20, 15, 7, 21, 18, 12, 23, 14, 10, 18,
  22, 13, 16, 9, 20, 14, 19, 11,
];

const GUEST_WAVE_BARS = [
  14, 9, 19, 11, 23, 15, 18, 8, 21, 16, 10, 24, 13, 17, 9, 20, 15, 22, 12, 14,
  8, 19, 13, 21, 10, 16, 12, 18,
];

export function HeroProductStill() {
  return (
    <div
      aria-label="Studio workspace illustration showing two isolated video tracks and shared timeline"
      className="w-full -mt-4 pt-7 pb-4 px-4 sm:px-5 rounded-3xl bg-gray-900/80 border border-white/15 backdrop-blur-md shadow-[0_18px_50px_rgba(0,0,0,0.45)] space-y-3"
    >
      {/* Two labelled video tiles */}
      <div className="grid grid-cols-2 gap-3">
        <div className="relative aspect-[16/10] rounded-xl bg-gray-950/90 border border-white/10 p-2.5 flex flex-col items-center justify-center overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-400/35 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-orange-300" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <circle cx="12" cy="8" r="3.2" />
              <path d="M5.5 19.5c1.3-3.1 3.8-4.5 6.5-4.5s5.2 1.4 6.5 4.5" strokeLinecap="round" />
            </svg>
          </div>
          <span className="mt-2 px-2 py-0.5 rounded-md bg-gray-900/95 border border-white/15 text-xs font-medium text-gray-100">
            You — 1080p
          </span>
        </div>

        <div className="relative aspect-[16/10] rounded-xl bg-gray-950/90 border border-white/10 p-2.5 flex flex-col items-center justify-center overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/35 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-indigo-300" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <circle cx="12" cy="8" r="3.2" />
              <path d="M5.5 19.5c1.3-3.1 3.8-4.5 6.5-4.5s5.2 1.4 6.5 4.5" strokeLinecap="round" />
            </svg>
          </div>
          <span className="mt-2 px-2 py-0.5 rounded-md bg-gray-900/95 border border-white/15 text-xs font-medium text-gray-100">
            Guest — 1080p
          </span>
        </div>
      </div>

      {/* One shared timeline with two separate waveform tracks */}
      <div className="relative rounded-xl bg-gray-950/95 border border-white/10 px-3 py-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono text-gray-300 border-b border-white/10 pb-1">
          <span>00:00</span>
          <span>02:15</span>
          <span>04:30</span>
        </div>

        {/* Playhead marker */}
        <div className="relative space-y-1.5">
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-[58%] w-px bg-orange-400/70 pointer-events-none"
          />

          <div className="flex items-center gap-2.5">
            <span className="w-11 shrink-0 text-[11px] font-mono text-orange-300">You</span>
            <svg
              viewBox="0 0 224 24"
              className="w-full h-5"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {YOU_WAVE_BARS.map((height, idx) => (
                <rect
                  key={idx}
                  x={idx * 8}
                  y={(24 - height) / 2}
                  width="4.5"
                  height={height}
                  rx="2"
                  fill="#fb923c"
                  fillOpacity="0.85"
                />
              ))}
            </svg>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="w-11 shrink-0 text-[11px] font-mono text-indigo-300">Guest</span>
            <svg
              viewBox="0 0 224 24"
              className="w-full h-5"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {GUEST_WAVE_BARS.map((height, idx) => (
                <rect
                  key={idx}
                  x={idx * 8}
                  y={(24 - height) / 2}
                  width="4.5"
                  height={height}
                  rx="2"
                  fill="#818cf8"
                  fillOpacity="0.85"
                />
              ))}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingContentSections({ onSelectPath }) {
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  const handleFooterPathSelect = (mode) => {
    if (typeof onSelectPath === "function") {
      onSelectPath(mode);
    }
    const heroEl = document.getElementById("hero");
    if (heroEl) {
      heroEl.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="relative z-10 w-full max-w-6xl mx-auto px-6 space-y-12 pb-12">
      {/* 1. How It Works */}
      <section id="how-it-works" aria-labelledby="how-heading">
        <div className="bg-gray-900/90 backdrop-blur-md border border-white/15 rounded-3xl p-6 md:p-8 shadow-xl space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <span className="text-sm font-bold uppercase tracking-wider text-orange-400">
                HOW IT WORKS
              </span>
              <h2 id="how-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
                Bad Wi-Fi never ruins the take
              </h2>
            </div>
            <p className="text-base text-gray-100 max-w-xl leading-relaxed">
              Each device saves on its own while you talk, so choppy calls never ruin the finished episode.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.number}
                className="h-full bg-gray-950/85 border border-white/10 rounded-2xl p-5 flex items-start gap-3.5"
              >
                <span className="text-sm font-mono font-bold text-orange-400 shrink-0 mt-1">
                  {item.number}
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-white">{item.title}</h3>
                  <p className="text-base text-gray-100 mt-1.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Storage & Pricing Trust Cards */}
      <section id="trust" aria-labelledby="trust-heading">
        <h2 id="trust-heading" className="sr-only">
          Storage and access details
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          <div className="h-full bg-gray-900/90 border border-white/15 rounded-2xl p-6 flex items-start gap-4">
            <Database className="w-5 h-5 text-orange-400 mt-1 shrink-0" />
            <div>
              <h3 className="text-lg font-semibold text-white">
                Your recordings, in your library
              </h3>
              <p className="text-base text-gray-100 mt-2 leading-relaxed">
                Finished episodes save to your Recordings Library automatically. Only people you share a link with can open them. Kept until you delete them.
              </p>
            </div>
          </div>

          <div className="h-full bg-gray-900/90 border border-white/15 rounded-2xl p-6 flex items-start gap-4">
            <UserCheck className="w-5 h-5 text-orange-400 mt-1 shrink-0" />
            <div>
              <h3 className="text-lg font-semibold text-white">
                Free — host account only
              </h3>
              <p className="text-base text-gray-100 mt-2 leading-relaxed">
                Free. No paid plans, no card. Hosts sign in with Google; guests never need an account.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. What You Get */}
      <section id="features" aria-labelledby="features-heading">
        <div className="max-w-2xl mb-5">
          <span className="text-sm font-bold uppercase tracking-wider text-orange-400">
            WHAT YOU GET
          </span>
          <h2 id="features-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            Built for clean remote episodes
          </h2>
        </div>
        <HoverEffect items={FEATURE_ITEMS} layoutId="featuresHover" className="md:grid-cols-2" />
      </section>

      {/* 4. Good to Know FAQ */}
      <section id="faq" aria-labelledby="faq-heading">
        <div className="max-w-2xl mb-5">
          <h2 id="faq-heading" className="text-2xl md:text-3xl font-bold text-white">
            Good to know
          </h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={item.question}
                className="bg-gray-900/90 border border-white/15 rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                  className="w-full min-h-[44px] px-5 py-3.5 flex items-center justify-between text-left gap-4 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-inset transition-colors"
                >
                  <span className="text-base font-semibold text-white">{item.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-200 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-orange-400" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-base text-gray-100 leading-relaxed border-t border-white/10 pt-3">
                    <p>{item.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Focused Footer */}
      <footer className="border-t border-white/15 pt-8 pb-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
          <div>
            <h3 className="font-bold text-white text-base">VartaCast Studio</h3>
            <p className="text-base text-gray-100 mt-1.5 leading-relaxed">
              Remote podcast recording for hosts and guests.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-6">
            <a
              href="#hero"
              onClick={(e) => {
                e.preventDefault();
                handleFooterPathSelect("host");
              }}
              className="min-h-[44px] py-2.5 inline-flex items-center text-sm font-medium text-gray-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 transition-colors"
            >
              Start a studio
            </a>
            <a
              href="#hero"
              onClick={(e) => {
                e.preventDefault();
                handleFooterPathSelect("guest");
              }}
              className="min-h-[44px] py-2.5 inline-flex items-center text-sm font-medium text-gray-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 transition-colors"
            >
              Join with an invite
            </a>
            <Link
              href="/recordings"
              className="min-h-[44px] py-2.5 inline-flex items-center text-sm font-medium text-gray-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 transition-colors"
            >
              Recordings Library
            </Link>
          </nav>
        </div>

        <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-200">
          <span>Remote podcast recording, editing, transcripts, and MP3 download.</span>
          <span>Up to 10 people per studio · Share links expire after 7 days.</span>
        </div>
      </footer>
    </div>
  );
}
