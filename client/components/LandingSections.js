"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { HoverEffect } from "@/components/aceternity/card-hover-effect";
import {
  Video,
  Link2,
  Scissors,
  FileText,
  Mic,
  Monitor,
  MessageSquare,
  HardDrive,
  ChevronDown,
  Share2,
  ArrowRight,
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
    description: "Everyone talks normally while each device captures HD audio and video.",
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
    number: "01",
    step: "Quality",
    title: "Separate recordings per person",
    description:
      "Each person is recorded separately, so one bad mic doesn't ruin the episode.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    number: "02",
    step: "Links",
    title: "Guest & episode share links",
    description:
      "Invite guests by name with no account, and publish episodes on revocable 7-day links.",
    icon: <Link2 className="w-4 h-4" />,
  },
  {
    number: "03",
    step: "Editing",
    title: "Keep your original safe",
    description:
      "Trim mistakes out of any finished episode without changing your original.",
    icon: <Scissors className="w-4 h-4" />,
  },
  {
    number: "04",
    step: "Exports",
    title: "Transcripts, notes & MP3",
    description:
      "Review timestamped transcripts and episode notes, or download audio-only MP3 and full video.",
    icon: <FileText className="w-4 h-4" />,
  },
];

const FAQ_ITEMS = [
  {
    question: "How does local recording protect against bad Wi-Fi?",
    answer:
      "Your browser captures 1080p audio and video directly on your device in WebM chunks and uploads them progressively in the background. When the call finishes, the server merges the chunks into a clean episode file so live call jitter never ruins the take.",
    includePipeline: true,
  },
  {
    question: "What file formats can I download or view?",
    answer:
      "Completed episodes merge into WebM video files, and you can download an audio-only MP3 mixdown anytime from the library, episode detail page, or share page. Generated show notes render as formatted Markdown alongside timestamped transcripts.",
    includePipeline: false,
  },
  {
    question: "How do guest invite links work?",
    answer:
      "Hosts mint a signed 7-day invite link inside the studio. Guests open the link, enter a display name, and enter the call without creating or signing into a Google account. Hosts can revoke active links anytime.",
    includePipeline: false,
  },
];

export function StudioRoomPreview() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.1, ease: "easeOut" }}
      aria-label="Studio status preview"
      className="hidden sm:block relative z-10 w-full max-w-6xl mx-auto px-6 pb-10"
    >
      <div className="bg-gray-900/90 backdrop-blur-xl border border-white/15 rounded-2xl px-6 py-4 shadow-[0_16px_48px_rgba(0,0,0,0.45)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/50 text-red-200 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              REC
            </span>
            <span className="px-3 py-1 rounded-lg bg-gray-800 border border-white/10 text-xs font-medium text-gray-200">
              Studio Session Ready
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
      className="mt-4 bg-gray-950/90 border border-white/15 rounded-2xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between text-xs font-semibold text-gray-200">
        <span>On-Device Capture Pipeline</span>
        <span className="font-mono text-orange-400">1080p</span>
      </div>

      <div className="bg-gray-900 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-3">
        <span className="text-xs text-gray-200 font-medium shrink-0">Input Track</span>
        <div className="flex items-end gap-1 h-5 flex-1 justify-center" aria-hidden="true">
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
        <div className="bg-gray-900 border border-white/10 rounded-xl px-2 py-2">
          <div className="text-xs font-mono font-bold text-orange-400">01</div>
          <div className="text-[11px] text-gray-200 mt-0.5">Chunk 1</div>
        </div>
        <div className="bg-gray-900 border border-white/10 rounded-xl px-2 py-2">
          <div className="text-xs font-mono font-bold text-orange-400">02</div>
          <div className="text-[11px] text-gray-200 mt-0.5">Chunk 2</div>
        </div>
        <div className="bg-gray-900 border border-white/10 rounded-xl px-2 py-2">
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
  const [openFaqIndex, setOpenFaqIndex] = useState(-1);

  return (
    <div className="relative z-10 w-full max-w-6xl mx-auto px-6 space-y-12 pb-12">
      {/* 1. Condensed How It Works + Why Local (merged right under the hero) */}
      <section id="how-it-works" aria-labelledby="how-heading">
        <div className="bg-gray-900/85 backdrop-blur-md border border-white/15 rounded-3xl p-6 md:p-8 shadow-xl space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <span className="text-sm font-bold uppercase tracking-wider text-gray-200">
                <span className="text-orange-400 font-mono mr-1.5">03</span>
                How It Works
              </span>
              <h2 id="how-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
                Bad Wi-Fi never ruins the take
              </h2>
            </div>
            <p className="text-sm text-gray-200 max-w-xl leading-relaxed">
              Each device records <span className="font-mono text-orange-400 font-semibold">1080p</span> locally and saves in the background while you talk, so choppy calls never ruin the finished episode.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.number}
                className="bg-gray-950/80 border border-white/10 rounded-2xl p-5 flex items-start gap-3.5"
              >
                <span className="text-sm font-mono font-bold text-orange-400 shrink-0 mt-0.5">
                  {item.number}
                </span>
                <div>
                  <h3 className="text-base font-semibold text-white">{item.title}</h3>
                  <p className="text-sm text-gray-300 mt-1 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Always-Visible Trust Answers (Storage + Accounts/No Pricing Plans) */}
      <section id="trust" aria-labelledby="trust-heading">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-gray-900/85 border border-white/15 rounded-2xl p-5 flex items-start gap-4">
            <Database className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
            <div>
              <h2 id="trust-heading" className="text-base font-semibold text-white">
                Where recordings are stored
              </h2>
              <p className="text-sm text-gray-200 mt-1.5 leading-relaxed">
                Completed recordings are stored on the server and appear in your Recordings Library automatically, even after the live studio closes.
              </p>
            </div>
          </div>

          <div className="bg-gray-900/85 border border-white/15 rounded-2xl p-5 flex items-start gap-4">
            <UserCheck className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Who needs an account &amp; plans
              </h3>
              <p className="text-sm text-gray-200 mt-1.5 leading-relaxed">
                Only the host signs in with Google (no billing, subscriptions, or paid plans exist); invited guests open a link and enter a display name.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Condensed Features Grid (4 cards, single link card, outcome copy) */}
      <section id="features" aria-labelledby="features-heading">
        <div className="max-w-2xl mb-5">
          <span className="text-sm font-bold uppercase tracking-wider text-gray-200">
            <span className="text-orange-400 font-mono mr-1.5">04</span>
            What You Get
          </span>
          <h2 id="features-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            Built for clean remote episodes
          </h2>
        </div>
        <HoverEffect items={FEATURE_ITEMS} layoutId="featuresHover" className="md:grid-cols-2" />
      </section>

      {/* 4. Technical FAQ (pipeline diagram + WebM/Markdown/mixdown/chunk details live here) */}
      <section id="faq" aria-labelledby="faq-heading">
        <div className="max-w-2xl mb-5">
          <span className="text-sm font-bold uppercase tracking-wider text-gray-200">
            Technical FAQ
          </span>
          <h2 id="faq-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            Under the hood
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
                    <p>{item.answer}</p>
                    {item.includePipeline && <LocalChunkPipelineVisual />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Richer Footer */}
      <footer className="border-t border-white/15 pt-8 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 mb-8 text-sm">
          <div>
            <h3 className="font-bold text-white text-base">VartaCast Studio</h3>
            <p className="text-sm text-gray-300 mt-2 leading-relaxed">
              Remote podcast recording with separate <span className="font-mono text-orange-400">1080p</span> speaker captures, transcripts, trimming, and MP3 downloads.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-200 mb-2">
              Explore
            </h4>
            <ul className="space-y-1 text-sm text-gray-300">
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
                  href="#trust"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  Storage &amp; Access
                </a>
              </li>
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
                  href="#faq"
                  className="min-h-[44px] py-2.5 inline-flex items-center hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded px-1 -ml-1 transition-colors"
                >
                  Technical FAQ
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
          <span>Up to 10 people per studio · Signed 7-day links</span>
        </div>
      </footer>
    </div>
  );
}
