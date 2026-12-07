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
  UploadCloud,
  Wifi,
  ChevronDown,
  Share2,
} from "lucide-react";

const FEATURE_ITEMS = [
  {
    step: "Isolated Tracks",
    title: "1080p Local Recording",
    description:
      "Each speaker records locally in HD so remote calls stay crisp even on uneven Wi-Fi.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    step: "No Sign-In Needed",
    title: "Signed Guest Links",
    description:
      "Hosts mint revocable 7-day links letting guests join with only a display name.",
    icon: <UserPlus className="w-4 h-4" />,
  },
  {
    step: "Episode Details",
    title: "Transcript & Show Notes",
    description:
      "Review timestamped speech segments and formatted Markdown notes per episode.",
    icon: <FileText className="w-4 h-4" />,
  },
  {
    step: "Non-Destructive",
    title: "Timeline Trim Editor",
    description:
      "Set start and end points on the waveform to export a trimmed copy without altering the original.",
    icon: <Scissors className="w-4 h-4" />,
  },
  {
    step: "Audio Master",
    title: "Audio-Only MP3 Export",
    description:
      "Download an extracted MP3 mixdown directly from the library, detail page, or share view.",
    icon: <Music className="w-4 h-4" />,
  },
  {
    step: "Controlled Sharing",
    title: "Expiring Share Links",
    description:
      "Publish finished episodes on public 7-day links that can be revoked anytime.",
    icon: <Link2 className="w-4 h-4" />,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "Step 1 · Create & Invite",
    title: "Launch a Studio Room",
    description:
      "Create a studio in one click and share the Studio ID or a signed guest invite link from the room.",
    icon: <Mic className="w-4 h-4" />,
  },
  {
    step: "Step 2 · Record Locally",
    title: "1080p Isolated Tracks",
    description:
      "Every participant records locally in HD while chunks upload progressively in the background.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    step: "Step 3 · Edit & Share",
    title: "Trim, MP3 & Share Links",
    description:
      "Open episodes in the library to trim highlights, export MP3 masters, read transcripts, or share links.",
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
  const waveHeights = [28, 52, 74, 42, 88, 64, 38, 70, 56, 32, 66, 80, 46, 30];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.12, ease: "easeOut" }}
      aria-label="Stylized studio preview"
      className="relative z-10 w-full max-w-6xl mx-auto px-6 pb-12"
    >
      <div className="bg-gray-900/85 backdrop-blur-xl border border-white/15 rounded-3xl p-4 sm:p-5 shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
        {/* Mock Room Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              REC · 1080p Local
            </span>
            <span className="text-sm font-semibold text-white">Weekly Product Podcast</span>
            <code className="hidden sm:inline text-xs text-orange-300 bg-gray-800/90 border border-white/10 px-2 py-0.5 rounded-md">
              room-a8f2k
            </code>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 font-medium">
              Guest link active
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium">
              2/2 chunks synced
            </span>
          </div>
        </div>

        {/* Mock Dual Video Tiles */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Host Tile */}
          <div className="relative aspect-video rounded-2xl bg-gradient-to-br from-slate-900 via-gray-900 to-orange-950/40 border border-white/10 p-4 flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/50 border border-white/10 text-emerald-300">
                Local Track · HD
              </span>
              <span className="text-[11px] text-gray-400 font-mono">Uploading chunks</span>
            </div>

            <div className="flex flex-col items-center justify-center my-auto">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center text-xl font-bold text-white shadow-[0_0_24px_rgba(249,115,22,0.35)]">
                H
              </div>
              <div className="mt-3 flex items-end gap-1 h-5" aria-hidden="true">
                {waveHeights.map((h, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-orange-400/75"
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-lg bg-black/65 border border-white/10 text-xs text-white font-medium">
                You (Host)
              </span>
              <span className="text-[11px] text-gray-400">Mic On · Cam On</span>
            </div>
          </div>

          {/* Guest Tile */}
          <div className="relative aspect-video rounded-2xl bg-gradient-to-br from-slate-900 via-gray-900 to-indigo-950/40 border border-white/10 p-4 flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/50 border border-indigo-400/30 text-indigo-200">
                Guest Invite · No Account
              </span>
              <span className="text-[11px] text-gray-400 font-mono">Isolated WebM</span>
            </div>

            <div className="flex flex-col items-center justify-center my-auto">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-xl font-bold text-white shadow-[0_0_24px_rgba(99,102,241,0.35)]">
                P
              </div>
              <div className="mt-3 flex items-end gap-1 h-5" aria-hidden="true">
                {[...waveHeights].reverse().map((h, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-indigo-400/75"
                    style={{ height: `${Math.max(20, Math.round(h * 0.85))}%` }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-lg bg-black/65 border border-white/10 text-xs text-white font-medium">
                Priya (Guest)
              </span>
              <span className="text-[11px] text-gray-400">Mic On · Cam On</span>
            </div>
          </div>
        </div>

        {/* Mock Studio Controls Bar */}
        <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-300">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <Mic className="w-3.5 h-3.5 text-emerald-400" /> Mic
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <Video className="w-3.5 h-3.5 text-emerald-400" /> Camera
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <Monitor className="w-3.5 h-3.5 text-gray-300" /> Screen
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 border border-white/10">
              <MessageSquare className="w-3.5 h-3.5 text-gray-300" /> Chat
            </span>
          </div>

          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 text-white text-xs font-semibold shadow-md shadow-red-900/30">
            <span className="w-2 h-2 rounded-full bg-white" />
            Recording Both Tracks
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export function LandingContentSections() {
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  return (
    <div className="relative z-10 w-full max-w-6xl mx-auto px-6 space-y-16 pb-12">
      {/* Features Grid */}
      <section id="features" aria-labelledby="features-heading">
        <div className="max-w-2xl mb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
            Built For Creators
          </span>
          <h2 id="features-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            Everything you need from studio to published episode
          </h2>
        </div>
        <HoverEffect items={FEATURE_ITEMS} layoutId="featuresHover" />
      </section>

      {/* Why Local Recording */}
      <section id="why-local" aria-labelledby="why-local-heading">
        <div className="bg-gray-900/80 backdrop-blur-md border border-white/10 rounded-3xl p-6 md:p-8 shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
              Why Local Recording
            </span>
            <h2 id="why-local-heading" className="text-2xl md:text-3xl font-bold text-white">
              Bad Wi-Fi never ruins the take
            </h2>
            <p className="text-sm text-gray-300 leading-relaxed">
              Call streams compress audio and video to keep conversations real-time. VartaCast separates live call playback from recording so your master files stay sharp.
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-gray-950/70 border border-white/10 rounded-2xl p-4">
              <HardDrive className="w-5 h-5 text-orange-400 mb-3" />
              <h3 className="text-sm font-semibold text-white">Recorded on device</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Each participant captures their camera and mic directly on their own machine in 1080p.
              </p>
            </div>
            <div className="bg-gray-950/70 border border-white/10 rounded-2xl p-4">
              <UploadCloud className="w-5 h-5 text-indigo-400 mb-3" />
              <h3 className="text-sm font-semibold text-white">Uploaded progressively</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Small chunks upload in the background while you talk and merge automatically at the end.
              </p>
            </div>
            <div className="bg-gray-950/70 border border-white/10 rounded-2xl p-4">
              <Wifi className="w-5 h-5 text-emerald-400 mb-3" />
              <h3 className="text-sm font-semibold text-white">Dropouts won&apos;t stick</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Momentary call jitter during WebRTC playback does not bake glitches into your local track.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" aria-labelledby="how-heading">
        <div className="max-w-2xl mb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
            How It Works
          </span>
          <h2 id="how-heading" className="text-2xl md:text-3xl font-bold text-white mt-1">
            Three steps from lobby to library
          </h2>
        </div>
        <HoverEffect items={HOW_IT_WORKS_STEPS} layoutId="stepsHover" />
      </section>

      {/* FAQ */}
      <section id="faq" aria-labelledby="faq-heading">
        <div className="max-w-2xl mb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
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
                className="bg-gray-900/75 border border-white/10 rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between text-left gap-4 hover:bg-white/5 transition-colors"
                >
                  <span className="text-sm font-semibold text-white">{item.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-orange-400" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-gray-300 leading-relaxed border-t border-white/5 pt-3">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Richer Footer */}
      <footer className="border-t border-white/10 pt-8 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 mb-8 text-sm">
          <div>
            <h3 className="font-bold text-white text-base">VartaCast Studio</h3>
            <p className="text-xs text-gray-400 mt-2 leading-relaxed">
              Remote podcast and video recording with isolated 1080p local tracks, transcript &amp; show notes, non-destructive trim editing, and MP3 export.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-300 mb-3">
              Studio
            </h4>
            <ul className="space-y-2 text-xs text-gray-400">
              <li>
                <a href="#features" className="hover:text-white transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="#why-local" className="hover:text-white transition-colors">
                  Why Local Recording
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-white transition-colors">
                  How It Works
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-white transition-colors">
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-300 mb-3">
              Workspace
            </h4>
            <ul className="space-y-2 text-xs text-gray-400">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Start or Join Studio
                </Link>
              </li>
              <li>
                <Link href="/recordings" className="hover:text-white transition-colors">
                  Recordings Library
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
          <span>VartaCast · Local-first remote recording studio</span>
          <span>1080p WebM · MP3 mixdowns · Signed 7-day links</span>
        </div>
      </footer>
    </div>
  );
}
