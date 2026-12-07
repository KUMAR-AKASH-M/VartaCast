"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { HoverEffect } from "@/components/aceternity/card-hover-effect";
import {
  Video,
  UserPlus,
  FileText,
  Scissors,
  Music,
  Link2,
  Mic,
  Monitor,
  MessageSquare,
  HardDrive,
  ShieldCheck,
  Layers,
  ChevronDown,
  Share2,
  ArrowRight,
} from "lucide-react";

const FEATURE_ITEMS = [
  {
    number: "01",
    step: "Tracks",
    title: "Isolated Speaker Tracks",
    description:
      "Separate audio and video captures per participant ready for clean post-production.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    number: "02",
    step: "Invites",
    title: "Signed Guest Links",
    description:
      "Hosts mint revocable 7-day links so guests join by display name with no account.",
    icon: <UserPlus className="w-4 h-4" />,
  },
  {
    number: "03",
    step: "Review",
    title: "Transcript & Show Notes",
    description:
      "Read timestamped speech segments and formatted Markdown notes on episode pages.",
    icon: <FileText className="w-4 h-4" />,
  },
  {
    number: "04",
    step: "Editing",
    title: "Timeline Trim Editor",
    description:
      "Set start and end points on the waveform to export a trimmed copy safely.",
    icon: <Scissors className="w-4 h-4" />,
  },
  {
    number: "05",
    step: "Audio",
    title: "Audio-Only MP3 Export",
    description:
      "Extract and download an MP3 mixdown directly from the library or share page.",
    icon: <Music className="w-4 h-4" />,
  },
  {
    number: "06",
    step: "Sharing",
    title: "Expiring Share Links",
    description:
      "Publish finished episodes with revocable 7-day playback links.",
    icon: <Link2 className="w-4 h-4" />,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: "01",
    step: "Step",
    title: "Launch a Studio",
    description:
      "Create a studio room and share your Studio ID or guest invite link from inside the call.",
    icon: <Mic className="w-4 h-4" />,
  },
  {
    number: "02",
    step: "Step",
    title: "Hit Record",
    description:
      "Run your conversation while everyone captures their own audio and video feed.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    number: "03",
    step: "Step",
    title: "Trim, Export & Share",
    description:
      "Open the episode in your library to trim highlights, export MP3 audio, or share a link.",
    icon: <Share2 className="w-4 h-4" />,
  },
];

const FAQ_ITEMS = [
  {
    question: "Do guests need an account?",
    answer:
      "No. The studio host can generate a signed 7-day guest invite link from inside the room. Guests open that link, enter a display name, and join without signing in with Google.",
  },
  {
    question: "Where are recordings stored?",
    answer:
      "Uploaded recording chunks are merged on the server and listed automatically in your Recordings Library, so your episodes stay available even after the live studio session ends.",
  },
  {
    question: "What recording quality does VartaCast capture?",
    answer:
      "Each participant's browser captures isolated local 1080p WebM video tracks alongside microphone audio. From the library you can download the merged WebM or an audio-only MP3 export.",
  },
  {
    question: "Are there pricing tiers or paid plans?",
    answer:
      "No. There is no billing, subscription, or paid plan on VartaCast — hosts sign in with Google to create studios and guests join directly through invite links.",
  },
];

export function StudioRoomPreview() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.1, ease: "easeOut" }}
      aria-label="Studio status preview"
      className="relative z-10 w-full max-w-6xl mx-auto px-6 pb-10"
    >
      <div className="bg-gray-900/90 backdrop-blur-xl border border-white/15 rounded-2xl p-4 sm:px-6 sm:py-4 shadow-[0_16px_48px_rgba(0,0,0,0.45)]">
        {/* Status header only — single red REC pill, neutral grey metadata and controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/50 text-red-200 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              REC
            </span>
            <span className="px-3 py-1 rounded-lg bg-gray-800 border border-white/10 text-xs font-medium text-gray-200">
              Studio Session Ready
            </span>
            <span className="px-3 py-1 rounded-lg bg-gray-800 border border-white/10 text-xs font-medium text-gray-300">
              Local Media Capture
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-200">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <Mic className="w-3.5 h-3.5 text-gray-300" /> Mic
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <Video className="w-3.5 h-3.5 text-gray-300" /> Camera
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <Monitor className="w-3.5 h-3.5 text-gray-300" /> Screen
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <MessageSquare className="w-3.5 h-3.5 text-gray-300" /> Chat
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function LocalChunkPipelineVisual() {
  const waveBars = [34, 62, 86, 48, 92, 68, 42, 78, 54, 36, 72, 88, 50, 38];

  return (
    <div
      aria-label="Local chunk upload flow"
      className="mt-6 bg-gray-950/90 border border-white/15 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between text-xs font-semibold text-gray-200">
        <span>On-Device Capture Pipeline</span>
        <span className="font-mono text-orange-400">1080p</span>
      </div>

      {/* Waveform bar */}
      <div className="bg-gray-900 border border-white/10 rounded-xl px-3 py-2.5 flex items-center justify-between gap-3">
        <span className="text-xs text-gray-200 font-medium shrink-0">Input Track</span>
        <div className="flex items-end gap-1 h-6 flex-1 justify-center" aria-hidden="true">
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

      {/* Stepped Chunk Blocks -> Library */}
      <div className="grid grid-cols-3 gap-2 items-center text-center">
        <div className="bg-gray-900 border border-white/10 rounded-xl px-2.5 py-2.5">
          <div className="text-xs font-mono font-bold text-orange-400">01</div>
          <div className="text-[11px] text-gray-200 mt-0.5">Chunk 1</div>
        </div>
        <div className="bg-gray-900 border border-white/10 rounded-xl px-2.5 py-2.5">
          <div className="text-xs font-mono font-bold text-orange-400">02</div>
          <div className="text-[11px] text-gray-200 mt-0.5">Chunk 2</div>
        </div>
        <div className="bg-gray-900 border border-white/10 rounded-xl px-2.5 py-2.5">
          <div className="text-xs font-mono font-bold text-orange-400">03</div>
          <div className="text-[11px] text-gray-200 mt-0.5 flex items-center justify-center gap-1">
            <span>Merge</span>
            <ArrowRight className="w-3 h-3 text-gray-300" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingContentSections() {
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  return (
    <div className="relative z-10 w-full max-w-6xl mx-auto px-6 space-y-16 pb-12">
      {/* Features Grid */}
      <section id="features" aria-labelledby="features-heading">
        <div className="max-w-2xl mb-6">
          <span className="text-sm font-bold uppercase tracking-wider text-gray-200">
            <span className="text-orange-400 font-mono mr-1.5">06</span>
            Built-in Tools
          </span>
          <h2 id="features-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            Everything from live call to published episode
          </h2>
        </div>
        <HoverEffect items={FEATURE_ITEMS} layoutId="featuresHover" />
      </section>

      {/* Why Local Recording (single canonical home of local + progressive chunk upload story) */}
      <section id="why-local" aria-labelledby="why-local-heading">
        <div className="bg-gray-900/85 backdrop-blur-md border border-white/15 rounded-3xl p-6 md:p-8 shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6">
            <span className="text-sm font-bold uppercase tracking-wider text-gray-200">
              Why Local Recording
            </span>
            <h2 id="why-local-heading" className="text-2xl md:text-3xl font-bold text-white mt-1.5">
              Bad Wi-Fi never ruins the take
            </h2>
            <p className="text-sm sm:text-base text-gray-200 leading-relaxed mt-3">
              Each device records <span className="font-mono text-orange-400 font-semibold">1080p</span> locally and uploads small chunks progressively in the background, so a choppy live connection never degrades your master recording.
            </p>
            <LocalChunkPipelineVisual />
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 gap-4">
            <div className="bg-gray-950/80 border border-white/15 rounded-2xl p-5 flex items-start gap-4">
              <HardDrive className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-base font-semibold text-white">Recorded on each device</h3>
                <p className="text-sm text-gray-300 mt-1 leading-relaxed">
                  Audio and camera capture runs inside each speaker&apos;s own browser independently of WebRTC stream bitrate.
                </p>
              </div>
            </div>
            <div className="bg-gray-950/80 border border-white/15 rounded-2xl p-5 flex items-start gap-4">
              <Layers className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-base font-semibold text-white">Merged automatically on finish</h3>
                <p className="text-sm text-gray-300 mt-1 leading-relaxed">
                  Uploaded segments assemble into clean WebM tracks on the server ready for playback, trimming, and MP3 export.
                </p>
              </div>
            </div>
            <div className="bg-gray-950/80 border border-white/15 rounded-2xl p-5 flex items-start gap-4">
              <ShieldCheck className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-base font-semibold text-white">Resilient when calls wobble</h3>
                <p className="text-sm text-gray-300 mt-1 leading-relaxed">
                  Temporary call freezes during the live conversation do not bake glitches into your finished episode file.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" aria-labelledby="how-heading">
        <div className="max-w-2xl mb-6">
          <span className="text-sm font-bold uppercase tracking-wider text-gray-200">
            <span className="text-orange-400 font-mono mr-1.5">03</span>
            Steps
          </span>
          <h2 id="how-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            From lobby to library in three steps
          </h2>
        </div>
        <HoverEffect items={HOW_IT_WORKS_STEPS} layoutId="stepsHover" />
      </section>

      {/* FAQ */}
      <section id="faq" aria-labelledby="faq-heading">
        <div className="max-w-2xl mb-6">
          <span className="text-sm font-bold uppercase tracking-wider text-gray-200">
            FAQ
          </span>
          <h2 id="faq-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            Straight answers about how VartaCast works
          </h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={item.question}
                className="bg-gray-900/85 border border-white/15 rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                  className="w-full min-h-[44px] px-5 py-3.5 flex items-center justify-between text-left gap-4 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-inset transition-colors"
                >
                  <span className="text-sm sm:text-base font-semibold text-white">{item.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-300 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-orange-400" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-gray-200 leading-relaxed border-t border-white/10 pt-3">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Richer Footer */}
      <footer className="border-t border-white/15 pt-8 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 mb-8 text-sm">
          <div>
            <h3 className="font-bold text-white text-base">VartaCast Studio</h3>
            <p className="text-sm text-gray-300 mt-2 leading-relaxed">
              Remote podcast and video recording with isolated <span className="font-mono text-orange-400">1080p</span> tracks, transcripts, trim editing, and MP3 exports.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-200 mb-2">
              Explore
            </h4>
            <ul className="space-y-1 text-sm text-gray-300">
              <li>
                <a
                  href="#features"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  Features
                </a>
              </li>
              <li>
                <a
                  href="#why-local"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  Why Local Recording
                </a>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  How It Works
                </a>
              </li>
              <li>
                <a
                  href="#faq"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-200 mb-2">
              Workspace
            </h4>
            <ul className="space-y-1 text-sm text-gray-300">
              <li>
                <Link
                  href="/"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  Start or Join Studio
                </Link>
              </li>
              <li>
                <Link
                  href="/recordings"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  Recordings Library
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-300">
          <span>VartaCast · Local-first remote recording studio</span>
          <span>1080p WebM · MP3 mixdowns · Signed 7-day links</span>
        </div>
      </footer>
    </div>
  );
}
