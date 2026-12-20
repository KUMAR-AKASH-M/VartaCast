"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { HoverEffect } from "@/components/aceternity/card-hover-effect";
import { Spotlight } from "@/components/aceternity/spotlight";
import {
  ChevronDown,
  ArrowRight,
  Play,
  Download,
  Share2,
  Check,
  Minus,
} from "lucide-react";

const FIVE_STEP_FLOW = [
  {
    number: "01",
    title: "Record",
    description:
      "Create a studio, guests join by link, everyone records locally in 1080p.",
  },
  {
    number: "02",
    title: "Trim",
    description:
      "Cut mistakes in the timeline editor without changing your original.",
  },
  {
    number: "03",
    title: "Transcript",
    description:
      "Timestamped speech segments and show notes on the episode page.",
  },
  {
    number: "04",
    title: "MP3 export",
    description:
      "Download an audio-only MP3 file from the library or the share page.",
  },
  {
    number: "05",
    title: "Share",
    description:
      "Publish with a link that lasts 7 days — turn it off any time.",
  },
];

const COMPARISON_ROWS = [
  { label: "Separate track per person", vartacast: "Yes", videoCall: "No" },
  { label: "Recording survives bad Wi-Fi", vartacast: "Yes", videoCall: "No" },
  { label: "Guests can join without an account", vartacast: "Yes", videoCall: "Usually" },
  { label: "Built-in trim editor", vartacast: "Yes", videoCall: "No" },
  { label: "Transcript and show notes", vartacast: "Yes", videoCall: "Paid tier" },
  { label: "MP3 export", vartacast: "Yes", videoCall: "No" },
  { label: "Price", vartacast: "Free", videoCall: "Varies" },
];

const FAQ_ITEMS = [
  {
    question: "What can I download?",
    answer: "MP3 audio, full 1080p video, and a transcript with timestamps.",
  },
  {
    question: "How long do share links last?",
    answer: "Publish links last 7 days, and you can turn a link off any time.",
  },
  {
    question: "Do guests need an account?",
    answer: "No. Guests open the invite link, pick a display name, and join.",
  },
  {
    question: "Where are recordings stored?",
    answer:
      "Finished episodes save to your Recordings Library on the server. Kept until you delete them.",
  },
  {
    question: "What quality does it record?",
    answer:
      "Each person records locally in 1080p video with their own microphone audio, in a separate track.",
  },
  {
    question: "How many people can join?",
    answer: "Up to 10 people per studio.",
  },
  {
    question: "Does it cost anything?",
    answer: "No. There are no paid plans and no card is ever asked for.",
  },
];

const YOU_AMPLITUDES = [
  3, 7, 5, 10, 6, 9, 4, 11, 8, 5, 9, 7, 3, 10, 8, 5, 11, 6, 4, 8, 10, 6, 7, 4, 9, 6, 8, 5,
];

const GUEST_AMPLITUDES = [
  6, 4, 9, 5, 11, 7, 8, 3, 10, 7, 4, 11, 6, 8, 4, 9, 7, 10, 5, 6, 3, 9, 6, 10, 4, 7, 5, 8,
];

function buildSolidWaveformPath(amps, midY = 12, step = 8) {
  const top = amps.map((a, idx) => `L${idx * step},${midY - a}`).join(" ");
  const bottom = [...amps]
    .reverse()
    .map((a, revIdx) => {
      const idx = amps.length - 1 - revIdx;
      return `L${idx * step},${midY + a}`;
    })
    .join(" ");
  return `M0,${midY} ${top} L${(amps.length - 1) * step},${midY} ${bottom} Z`;
}

const YOU_WAVE_SOLID = buildSolidWaveformPath(YOU_AMPLITUDES);
const GUEST_WAVE_SOLID = buildSolidWaveformPath(GUEST_AMPLITUDES);

export function HeroProductStill() {
  return (
    <div
      aria-label="Studio workspace illustration showing two isolated video tracks and shared timeline"
      className="w-full p-4 sm:p-5 rounded-3xl bg-gray-900/90 border border-white/15 backdrop-blur-md shadow-[0_18px_50px_rgba(0,0,0,0.45)] space-y-3"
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

      {/* One shared timeline with two solid waveform tracks and playhead at ~01:30 */}
      <div className="relative rounded-xl bg-gray-950/95 border border-white/10 px-3 py-2.5 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono text-gray-300 border-b border-white/10 pb-1">
          <span>00:00</span>
          <span className="text-orange-300 font-semibold">01:30</span>
          <span>03:00</span>
        </div>

        <div className="relative space-y-2 pt-0.5">
          <div
            aria-hidden="true"
            data-testid="still-playhead"
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0.5 bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.8)] pointer-events-none z-10"
          >
            <span className="block w-2 h-2 -ml-[3px] -mt-1 rounded-full bg-orange-400" />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="w-11 shrink-0 text-[11px] font-mono text-orange-300">You</span>
            <svg
              viewBox="0 0 224 24"
              className="w-full h-5"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d={YOU_WAVE_SOLID} fill="#fb923c" fillOpacity="0.85" />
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
              <path d={GUEST_WAVE_SOLID} fill="#818cf8" fillOpacity="0.85" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

function LocalChunkPipelineVisual() {
  const waveBars = [34, 62, 86, 48, 92, 68, 42, 78, 54, 36, 72, 88, 50, 38];

  return (
    <div
      aria-hidden="true"
      className="bg-gray-900/90 border border-white/15 rounded-2xl p-5 space-y-4 shadow-xl"
    >
      <div className="flex items-center justify-between text-xs font-semibold text-gray-200">
        <span>On-Device Capture Pipeline</span>
        <span className="font-mono text-orange-400">1080p</span>
      </div>

      <div className="bg-gray-950/90 border border-white/10 rounded-xl px-3 py-2.5 flex items-center justify-between gap-3">
        <span className="text-xs text-gray-200 font-medium shrink-0">Input Track</span>
        <div className="flex items-end gap-1 h-5 flex-1 justify-center">
          {waveBars.map((h, idx) => (
            <span
              key={idx}
              className="w-1.5 rounded-full bg-orange-400/80"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
        <span className="text-[11px] font-mono text-gray-300 shrink-0">WebM</span>
      </div>

      <div className="grid grid-cols-3 gap-2 items-center text-center">
        <div className="bg-gray-950/90 border border-white/10 rounded-xl px-2 py-2.5">
          <div className="text-xs font-mono font-bold text-orange-400">01</div>
          <div className="text-xs text-gray-200 mt-0.5">Chunk 1</div>
        </div>
        <div className="bg-gray-950/90 border border-white/10 rounded-xl px-2 py-2.5">
          <div className="text-xs font-mono font-bold text-orange-400">02</div>
          <div className="text-xs text-gray-200 mt-0.5">Chunk 2</div>
        </div>
        <div className="bg-gray-950/90 border border-white/10 rounded-xl px-2 py-2.5">
          <div className="text-xs font-mono font-bold text-orange-400">03</div>
          <div className="text-xs text-gray-200 mt-0.5 flex items-center justify-center gap-1">
            <span>Merge</span>
            <ArrowRight className="w-3 h-3 text-gray-300" />
          </div>
        </div>
      </div>
    </div>
  );
}

function GuestInviteMockVisual() {
  return (
    <div
      aria-hidden="true"
      className="bg-gray-900/90 border border-white/15 rounded-2xl p-5 space-y-4 shadow-xl"
    >
      <div className="flex items-center justify-between text-xs text-gray-300">
        <span className="font-semibold text-orange-300 uppercase tracking-wider">Guest Invite</span>
        <span className="font-mono text-gray-300">Expires in 7 days</span>
      </div>
      <div className="rounded-xl bg-gray-950/90 border border-white/10 px-3 py-2 text-xs font-mono text-gray-200 truncate">
        vartacast…/join/••••••••
      </div>
      <div className="space-y-2.5">
        <div className="rounded-xl bg-gray-950/90 border border-white/15 px-3 py-2.5 text-sm text-gray-300">
          Your display name
        </div>
        <div className="w-full rounded-xl bg-orange-700 text-white text-center text-sm font-semibold py-2.5">
          Join studio
        </div>
      </div>
    </div>
  );
}

function TranscriptVisual() {
  const rows = [
    {
      time: "00:00",
      line: "Local audio and video capture begins on each speaker device.",
      active: false,
    },
    {
      time: "01:30",
      line: "Click any timestamped line to jump directly to that point.",
      active: true,
    },
    {
      time: "04:30",
      line: "Formatted show notes sit alongside the full searchable transcript.",
      active: false,
    },
  ];

  return (
    <div
      aria-hidden="true"
      className="bg-gray-900/90 border border-white/15 rounded-2xl p-5 space-y-2.5 shadow-xl"
    >
      {rows.map((row) => (
        <div
          key={row.time}
          className={`rounded-xl px-3.5 py-2.5 border flex items-start gap-3 ${
            row.active
              ? "bg-orange-500/15 border-orange-400/50"
              : "bg-gray-950/85 border-white/10"
          }`}
        >
          <span
            className={`text-sm font-mono font-semibold shrink-0 mt-0.5 ${
              row.active ? "text-orange-300" : "text-gray-200"
            }`}
          >
            {row.time}
          </span>
          <span className="text-[17px] text-white leading-snug">{row.line}</span>
        </div>
      ))}
    </div>
  );
}

function TrimEditorVisual() {
  return (
    <div
      aria-hidden="true"
      className="bg-gray-900/90 border border-white/15 rounded-2xl p-5 space-y-3 shadow-xl"
    >
      <div className="flex items-center justify-between text-xs text-gray-300 font-mono">
        <span>Start 00:18</span>
        <span className="text-orange-300 font-semibold">Trimmed copy export</span>
        <span>End 04:12</span>
      </div>

      <div className="relative rounded-xl bg-gray-950/90 border border-white/10 p-4 overflow-hidden">
        <svg viewBox="0 0 224 24" className="w-full h-7 opacity-35" preserveAspectRatio="none">
          <path d={YOU_WAVE_SOLID} fill="#9ca3af" />
        </svg>

        {/* Highlighted kept region between start/end handles */}
        <div className="absolute inset-y-2 left-[18%] right-[16%] bg-orange-500/15 border-y-2 border-orange-400 flex items-center">
          <span className="absolute -left-1.5 top-0 bottom-0 w-3 rounded bg-orange-400 flex items-center justify-center">
            <span className="w-0.5 h-3 bg-gray-950 rounded" />
          </span>
          <span className="absolute -right-1.5 top-0 bottom-0 w-3 rounded bg-orange-400 flex items-center justify-center">
            <span className="w-0.5 h-3 bg-gray-950 rounded" />
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-gray-200">
        <span>Original recording untouched</span>
        <span className="font-mono text-gray-300">Non-destructive</span>
      </div>
    </div>
  );
}

function LibraryRowsVisual() {
  const rows = [
    { title: "Studio Session — Opening", duration: "24:10" },
    { title: "Remote Interview Take 1", duration: "18:45" },
    { title: "Course Project Recording", duration: "12:05" },
  ];

  return (
    <div
      aria-hidden="true"
      className="bg-gray-900/90 border border-white/15 rounded-2xl p-5 space-y-2.5 shadow-xl"
    >
      {rows.map((row) => (
        <div
          key={row.title}
          className="rounded-xl bg-gray-950/90 border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm font-medium text-white truncate">{row.title}</span>
            <span className="px-2 py-0.5 rounded bg-gray-800 border border-white/10 text-[11px] font-mono text-gray-200 shrink-0">
              {row.duration}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-200">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-800 border border-white/10">
              <Play className="w-3 h-3 text-orange-300" /> Play
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-800 border border-white/10">
              <Download className="w-3 h-3 text-gray-300" /> Download
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-800 border border-white/10">
              <Share2 className="w-3 h-3 text-gray-300" /> Share
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

const DEEP_DIVES = [
  {
    id: "separate-tracks",
    title: "Each person, recorded separately",
    copy: "One bad mic doesn't ruin the episode. Every guest gets their own 1080p video and audio track.",
    visual: <HeroProductStill />,
  },
  {
    id: "why-local",
    title: "A dropped connection doesn't lose the take",
    copy: "Audio and video save on each device, then merge on the server. Each participant captures media locally while you talk so live call hiccups don't spoil your recording.",
    visual: <LocalChunkPipelineVisual />,
  },
  {
    id: "guest-link",
    title: "Guests join with one link",
    copy: "Signed invite links last 7 days and you can turn one off any time. Guests open the link, pick a display name, and join — no account.",
    visual: <GuestInviteMockVisual />,
  },
  {
    id: "transcript-notes",
    title: "Transcript and show notes, ready to read",
    copy: "Every finished episode gets timestamped speech segments and formatted notes. Click a line to jump to that moment.",
    visual: <TranscriptVisual />,
  },
  {
    id: "trim-editor",
    title: "Trim mistakes, keep the original",
    copy: "Set start and end points on the waveform and export a trimmed copy. Your original recording stays separate and untouched.",
    visual: <TrimEditorVisual />,
  },
  {
    id: "library",
    title: "Every episode in one library",
    copy: "Finished episodes land in your Recordings Library automatically, with the room title still on them even after the room is gone. Play, rename, download, share, or delete.",
    visual: <LibraryRowsVisual />,
  },
];

export function LandingContentSections({
  onSelectPath,
  isLoggedIn,
  isCtaBusy,
  onCreateStudioCta,
}) {
  const [openFaqIndex, setOpenFaqIndex] = useState(0);
  const shouldReduceMotion = useReducedMotion();

  const handleFooterPathSelect = (mode) => {
    if (typeof onSelectPath === "function") {
      onSelectPath(mode);
    }
    const heroEl = document.getElementById("hero");
    if (heroEl) {
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      heroEl.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  };

  return (
    <div className="w-full bg-gray-950">
      {/* 1. Five-Step Flow (#how-it-works) */}
      <section
        id="how-it-works"
        aria-labelledby="five-step-heading"
        className="scroll-mt-20 border-t border-white/5 bg-gray-950 py-16 sm:py-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mb-8 sm:mb-10">
            <span className="text-sm font-bold uppercase tracking-wider text-orange-300">
              WORKFLOW
            </span>
            <h2 id="five-step-heading" className="text-2xl sm:text-3xl font-bold text-white mt-2">
              From record to published in five steps
            </h2>
          </div>

          <HoverEffect
            items={FIVE_STEP_FLOW}
            layoutId="howItWorksHover"
            className="grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 items-stretch -m-1.5"
          />
        </div>
      </section>

      {/* 2. Six Deep-Dive Feature Sections (#features, alternating visual left/right on desktop) */}
      <section
        id="features"
        aria-label="Feature walkthroughs"
        className="scroll-mt-20 border-y border-white/5 bg-gray-900/35 py-16 sm:py-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16 sm:space-y-24">
          {DEEP_DIVES.map((dive, idx) => {
            const visualFirstOnDesktop = idx % 2 === 0;
            return (
              <motion.div
                key={dive.id}
                id={dive.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                }
                className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 items-center"
              >
                <div className={visualFirstOnDesktop ? "md:order-2" : "md:order-1"}>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{dive.title}</h2>
                  <p className="text-base text-gray-200 mt-3.5 leading-relaxed">{dive.copy}</p>
                </div>
                <div className={visualFirstOnDesktop ? "md:order-1" : "md:order-2"}>
                  {dive.visual}
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 3. Why VartaCast Comparison Table (#why-vartacast) */}
      <section
        id="why-vartacast"
        aria-labelledby="comparison-heading"
        className="scroll-mt-20 bg-gray-950 py-16 sm:py-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-8 sm:mb-10">
            <h2 id="comparison-heading" className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Why VartaCast, not a video call
            </h2>
          </div>

          <div className="bg-gray-900/80 border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/15 bg-gray-950/75">
                    <th scope="col" className="py-4 px-4 sm:px-6 text-sm font-semibold text-gray-200">
                      Capability
                    </th>
                    <th scope="col" className="py-4 px-4 sm:px-6 text-sm font-bold text-orange-300">
                      VartaCast
                    </th>
                    <th scope="col" className="py-4 px-4 sm:px-6 text-sm font-semibold text-gray-300">
                      A video call
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.label} className="border-b border-white/10 last:border-b-0">
                      <td className="py-4 px-4 sm:px-6 text-sm sm:text-base text-gray-100">
                        {row.label}
                      </td>
                      <td className="py-4 px-4 sm:px-6 text-sm sm:text-base font-semibold text-white">
                        <span className="inline-flex items-center gap-1.5">
                          {row.vartacast === "Yes" && (
                            <Check className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
                          )}
                          {row.vartacast}
                        </span>
                      </td>
                      <td className="py-4 px-4 sm:px-6 text-sm sm:text-base text-gray-300">
                        <span className="inline-flex items-center gap-1.5">
                          {row.videoCall === "No" && (
                            <Minus className="w-4 h-4 text-gray-400 shrink-0" aria-hidden="true" />
                          )}
                          {row.videoCall}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 4. FAQ ("Frequently asked questions", 7 questions) */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="scroll-mt-20 border-y border-white/5 bg-gray-900/35 py-16 sm:py-24"
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-8 sm:mb-10">
            <h2 id="faq-heading" className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Frequently asked questions
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              const triggerId = `faq-trigger-${idx}`;
              const panelId = `faq-panel-${idx}`;
              return (
                <div
                  key={item.question}
                  className="bg-gray-900/90 border border-white/10 rounded-2xl overflow-hidden"
                >
                  <h3>
                    <button
                      type="button"
                      id={triggerId}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      className="w-full min-h-[48px] px-5 py-3.5 flex items-center justify-between text-left gap-4 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-inset transition-colors"
                    >
                      <span className="text-base font-semibold text-white">{item.question}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`w-4 h-4 text-gray-200 shrink-0 transition-transform ${
                          isOpen ? "rotate-180 text-orange-300" : ""
                        }`}
                      />
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="content"
                        id={panelId}
                        role="region"
                        aria-labelledby={triggerId}
                        initial={
                          shouldReduceMotion
                            ? { opacity: 1, height: "auto" }
                            : { opacity: 0, height: 0 }
                        }
                        animate={{ opacity: 1, height: "auto" }}
                        exit={
                          shouldReduceMotion
                            ? { opacity: 0, height: 0, transition: { duration: 0 } }
                            : { opacity: 0, height: 0 }
                        }
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
                        }
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-4 text-base text-gray-200 leading-relaxed border-t border-white/10 pt-3">
                          <p>{item.answer}</p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Final CTA above footer */}
      <section
        id="final-cta"
        aria-labelledby="final-cta-heading"
        className="bg-gray-950 py-16 sm:py-24"
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="relative overflow-hidden bg-gradient-to-b from-gray-900/95 to-gray-900/75 border border-orange-500/25 rounded-3xl p-8 sm:p-12 text-center">
            {/* Warm radial glow fallback beneath the SVG Spotlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_65%_at_50%_0%,rgba(234,88,12,0.18),rgba(185,28,28,0.06)_45%,transparent_75%)]"
            />
            <Spotlight
              fill="#f97316"
              fillOpacity={0.22}
              className="top-1/4 left-1/2"
            />
            <div className="relative z-10 space-y-4">
              <h2 id="final-cta-heading" className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Start your first episode
              </h2>
              <p className="text-base text-gray-200">
                Free. No paid plans. Guests need no account.
              </p>
              <div className="pt-2 flex justify-center">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={isCtaBusy}
                  onClick={onCreateStudioCta}
                  className="min-h-[44px] px-8 font-bold transition-all"
                >
                  {!isLoggedIn ? "Continue with Google" : "Create Studio"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Footer with brand block, copyright, and grouped links */}
      <footer className="border-t border-white/10 bg-gray-950 py-12 sm:py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-6 space-y-3">
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-700 to-red-700 flex items-center justify-center mr-3 shadow-lg shadow-orange-950/40">
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <span className="text-lg font-bold tracking-wide text-white">
                  VartaCast <span className="font-medium text-orange-300">Studio</span>
                </span>
              </div>
              <p className="text-sm sm:text-base text-gray-300 max-w-sm leading-relaxed">
                Remote podcast recording for hosts and guests. Separate local 1080p tracks, simple trims, and MP3 export.
              </p>
            </div>

            <nav aria-label="Footer navigation" className="md:col-span-6 grid grid-cols-2 gap-8">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                  Studio
                </h3>
                <ul className="space-y-1">
                  <li>
                    <a
                      href="#hero"
                      onClick={(e) => {
                        e.preventDefault();
                        handleFooterPathSelect("host");
                      }}
                      className="min-h-[44px] inline-flex items-center text-sm font-medium text-gray-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                    >
                      Start a studio
                    </a>
                  </li>
                  <li>
                    <a
                      href="#hero"
                      onClick={(e) => {
                        e.preventDefault();
                        handleFooterPathSelect("guest");
                      }}
                      className="min-h-[44px] inline-flex items-center text-sm font-medium text-gray-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                    >
                      Join with an invite
                    </a>
                  </li>
                  <li>
                    <Link
                      href="/recordings"
                      className="min-h-[44px] inline-flex items-center text-sm font-medium text-gray-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                    >
                      Recordings Library
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                  Legal &amp; Support
                </h3>
                <ul className="space-y-1">
                  <li>
                    <Link
                      href="/support"
                      className="min-h-[44px] inline-flex items-center text-sm font-medium text-gray-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                    >
                      Support
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/privacy"
                      className="min-h-[44px] inline-flex items-center text-sm font-medium text-gray-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                    >
                      Privacy
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/terms"
                      className="min-h-[44px] inline-flex items-center text-sm font-medium text-gray-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                    >
                      Terms
                    </Link>
                  </li>
                </ul>
              </div>
            </nav>
          </div>

          <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-gray-400">
            <p>&copy; {new Date().getFullYear()} VartaCast Studio. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
