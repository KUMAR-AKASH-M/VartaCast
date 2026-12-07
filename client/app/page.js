"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import GoogleSignInButton from "../components/GoogleSignInButton";
import { API_URL, apiFetch, getSessionUser, saveSession, clearSession } from "../utils/auth";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Spotlight } from "@/components/aceternity/spotlight";
import { TextGenerateEffect } from "@/components/aceternity/text-generate-effect";
import { HoverEffect } from "@/components/aceternity/card-hover-effect";
import { Mic, Video, Share2 } from "lucide-react";

const RECENT_STUDIOS_KEY = "vartacast_recent_studios";

const HOW_IT_WORKS_STEPS = [
  {
    step: "Step 1 · Create & Invite",
    title: "Launch a Studio Room",
    description:
      "Create a studio in one click and share the Studio ID or guest invite link after checking mic & camera in the lobby.",
    icon: <Mic className="w-4 h-4" />,
  },
  {
    step: "Step 2 · Record Locally",
    title: "1080p Isolated Tracks",
    description:
      "Every participant records locally in HD while chunks upload progressively in the background — immune to call dropouts.",
    icon: <Video className="w-4 h-4" />,
  },
  {
    step: "Step 3 · Export & Share",
    title: "Play, Trim, MP3 & Share",
    description:
      "Browse episodes in the Recordings library, trim clips non-destructively, download MP3 masters, and share expiring links.",
    icon: <Share2 className="w-4 h-4" />,
  },
];

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [isCreating, setIsCreating] = useState(true);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [sessionUser, setSessionUser] = useState(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState("");
  const [recentStudios, setRecentStudios] = useState([]);
  const isLoggedIn = !!sessionUser;

  useEffect(() => {
    const syncFromStorage = () => {
      const user = getSessionUser();
      setSessionUser(user);
      setName(user?.name || "");
      try {
        const raw = localStorage.getItem(RECENT_STUDIOS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setRecentStudios(parsed.slice(0, 3));
      } catch (e) {
        setRecentStudios([]);
      }
    };

    const restore = async () => {
      const stored = getSessionUser();
      if (!stored) {
        setIsRestoring(false);
        return;
      }
      try {
        const response = await apiFetch('/api/auth/me');
        if (response.ok) {
          const data = await response.json();
          setSessionUser(data.user);
          setName(data.user.name);
        } else {
          clearSession();
          setSessionUser(null);
        }
      } catch (err) {
        setSessionUser(stored);
        setName(stored.name);
      } finally {
        setIsRestoring(false);
      }
    };

    syncFromStorage();
    restore();
    window.addEventListener('vartacast-session-changed', syncFromStorage);
    return () => window.removeEventListener('vartacast-session-changed', syncFromStorage);
  }, []);

  const recordRecentStudio = (targetRoomId, role) => {
    try {
      const raw = localStorage.getItem(RECENT_STUDIOS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const next = [
        { roomId: targetRoomId, role, visitedAt: Date.now() },
        ...(Array.isArray(list) ? list.filter((s) => s.roomId !== targetRoomId) : [])
      ].slice(0, 3);
      localStorage.setItem(RECENT_STUDIOS_KEY, JSON.stringify(next));
      setRecentStudios(next);
    } catch (e) { /* ignore storage errors */ }
  };

  const handleGoogleCredential = async (idToken) => {
    setIsLoggingIn(true);
    setAuthError("");
    try {
      const response = await fetch(`${API_URL}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Google sign-in failed');
      }
      saveSession({ token: data.token, user: data.user });
      setSessionUser(data.user);
      setName(data.user.name);
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setAuthError(err.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const validateRoom = async (targetRoomId) => {
    try {
      const response = await apiFetch(`/api/room/validate/${targetRoomId}`);
      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Error validating room:', error);
      return { valid: false, message: 'Error validating room' };
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!name) {
      setError("Please sign in to continue");
      return;
    }

    const trimmedRoomId = roomId.trim();
    if (!isCreating && !trimmedRoomId) {
      setError("Please paste a valid Studio ID");
      return;
    }

    setIsLoading(true);

    const finalRoomId = isCreating ? `room-${Math.random().toString(36).substring(2, 7)}` : trimmedRoomId;

    if (!isCreating) {
      const validation = await validateRoom(finalRoomId);
      if (!validation.valid) {
        setError(validation.message || "Studio not found or expired — check the ID with your host.");
        setIsLoading(false);
        return;
      }
    }

    localStorage.setItem("userName", name);
    recordRecentStudio(finalRoomId, isCreating ? 'Host' : 'Guest');
    router.push(`/room/${finalRoomId}`);
  };

  return (
    <div className="relative flex-1 flex flex-col justify-between overflow-hidden">
      {/* Cinematic Background + Aceternity Studio Spotlight */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <Image
          src="/hero-bg.jpg"
          alt="Cinematic Podcast Studio"
          fill
          priority
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-gray-900/85 to-gray-900/50"></div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/90 to-[#431407]/60 mix-blend-multiply"></div>
        <Spotlight className="-top-40 left-0 md:left-40 md:-top-24" fill="#f97316" />
        <Spotlight className="top-12 left-1/2 hidden md:block" fill="#6366f1" />
      </div>

      {/* Main Hero & Studio Card */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-6 py-10 md:py-14 flex flex-col md:flex-row items-center justify-between gap-10">
        {/* Left Side: Hero Text */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="flex-1 text-center md:text-left text-white drop-shadow-lg"
        >
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="inline-flex items-center gap-2 px-4 py-1.5 mb-6 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-sm font-medium tracking-wide text-orange-300"
          >
            <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
            Next-Gen Remote Recording
          </motion.div>
          <h1 className="text-5xl md:text-7xl font-extrabold mb-6 tracking-tight leading-tight">
            VartaCast <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-amber-300 to-red-500">
              Studio
            </span>
          </h1>
          <TextGenerateEffect
            words="Capture cinematic quality remote podcasts. High-fidelity audio, pristine local video recording, and real-time cloud composition."
            className="text-lg md:text-xl text-gray-300 mb-8 max-w-lg mx-auto md:mx-0 leading-relaxed"
          />

          <div className="flex items-center justify-center md:justify-start space-x-6 text-sm text-gray-300">
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-green-500 mr-2"></div> 1080p Local Recording
            </div>
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-orange-500 mr-2"></div> Cloud Mixing &amp; MP3
            </div>
          </div>
        </motion.div>

        {/* Right Side: Action Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.06, ease: "easeOut" }}
          whileHover={{ y: -2 }}
          className="w-full max-w-md"
        >
          <div className="backdrop-blur-xl bg-gray-900/75 border border-white/20 hover:border-orange-500/30 transition-colors p-8 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.45)] relative overflow-hidden">
            <div className="absolute -top-20 -right-20 w-40 h-40 bg-orange-500 rounded-full mix-blend-screen filter blur-[50px] opacity-30"></div>
            <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-blue-500 rounded-full mix-blend-screen filter blur-[50px] opacity-30"></div>

            <div className="relative z-10">
              {!isLoggedIn ? (
                <div className="flex flex-col items-center justify-center py-6 animate-fade-in-up">
                  <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-6 border border-white/20">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-8 h-8">
                      <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z" />
                      <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z" />
                      <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z" />
                      <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">Welcome to VartaCast</h2>
                  <p className="text-gray-400 text-sm text-center mb-8">Sign in to start recording your next high-quality remote podcast.</p>

                  {isRestoring ? (
                    <p className="text-gray-400 text-sm text-center">Checking your sign-in…</p>
                  ) : (
                    <GoogleSignInButton
                      onCredential={handleGoogleCredential}
                      onError={(message) => setAuthError(message)}
                      disabled={isLoggingIn}
                    />
                  )}
                  {isLoggingIn && (
                    <p className="text-gray-400 text-sm text-center mt-3">Signing you in…</p>
                  )}
                  {authError && (
                    <div className="p-3 mt-4 bg-red-500/20 border border-red-500/50 rounded-lg text-red-200 text-sm">
                      {authError}
                    </div>
                  )}
                </div>
              ) : (
                <div className="animate-fade-in-up">
                  <div className="mb-6">
                    <h2 className="text-xl font-bold text-white">Start a Recording Session</h2>
                    <p className="text-xs text-gray-300 mt-1">
                      Create a new room to host guests, or join an existing session with a Studio ID.
                    </p>
                  </div>

                  <div className="flex mb-6 border-b border-white/10">
                    <button
                      type="button"
                      className={`flex-1 pb-3 text-center text-sm font-semibold transition-all duration-300 ${isCreating ? "border-b-2 border-orange-500 text-white" : "text-gray-400 hover:text-gray-200"}`}
                      onClick={() => { setIsCreating(true); setError(""); }}
                    >
                      Create Studio
                    </button>
                    <button
                      type="button"
                      className={`flex-1 pb-3 text-center text-sm font-semibold transition-all duration-300 ${!isCreating ? "border-b-2 border-orange-500 text-white" : "text-gray-400 hover:text-gray-200"}`}
                      onClick={() => { setIsCreating(false); setError(""); }}
                    >
                      Join Studio
                    </button>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5">
                    {!isCreating ? (
                      <div className="animate-fade-in-up">
                        <label htmlFor="roomId" className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">
                          Studio ID
                        </label>
                        <input
                          type="text"
                          id="roomId"
                          aria-describedby="roomId-help"
                          value={roomId}
                          onChange={(e) => setRoomId(e.target.value)}
                          className="w-full bg-gray-900/60 border border-white/15 text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all placeholder-gray-500"
                          placeholder="e.g. room-abcde"
                          required
                        />
                        <p id="roomId-help" className="text-xs text-gray-300 mt-2">
                          Ask the studio host to share the Studio ID or invite link. Copy and paste the ID exactly as shared (case-sensitive).
                        </p>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300">
                        You&apos;ll enter as host with a new shareable Studio ID and invite link ready in the lobby.
                      </div>
                    )}

                    {error && (
                      <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-200 text-sm flex items-center">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        <span>{error}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      className="w-full group font-bold"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <span className="flex items-center">
                          <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Connecting...
                        </span>
                      ) : (
                        <span className="flex items-center">
                          {isCreating ? "Create Studio" : "Join Studio"}
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 ml-2 group-hover:translate-x-1 transition-transform" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </span>
                      )}
                    </Button>
                  </form>

                  {/* Quick shortcut for returning hosts */}
                  {recentStudios.length > 0 && (
                    <div className="mt-6 pt-5 border-t border-white/10">
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2.5">Recent Studios</p>
                      <div className="flex flex-wrap gap-2">
                        {recentStudios.map((studio) => (
                          <Link
                            key={studio.roomId}
                            href={`/room/${studio.roomId}`}
                            className="text-xs px-3 py-1.5 rounded-lg bg-gray-900/70 hover:bg-gray-800 border border-white/10 text-gray-200 hover:text-white transition-colors"
                          >
                            {studio.roomId} <span className="text-orange-400">({studio.role})</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* How VartaCast Works + Footer */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.08, ease: "easeOut" }}
        className="relative z-10 w-full max-w-6xl mx-auto px-6 pb-8 pt-2"
      >
        <HoverEffect items={HOW_IT_WORKS_STEPS} className="mb-6" />

        <footer className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-400">
          <span>VartaCast Studio · Remote podcast recording with local HD tracks</span>
          <div className="flex items-center gap-4">
            <Link href="/recordings" className="hover:text-white transition-colors">
              Recordings Library
            </Link>
          </div>
        </footer>
      </motion.section>
    </div>
  );
}
