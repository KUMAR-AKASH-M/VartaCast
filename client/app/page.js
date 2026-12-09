"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { API_URL, GOOGLE_CLIENT_ID, apiFetch, getSessionUser, getSessionToken, saveSession, clearSession } from "../utils/auth";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LandingContentSections } from "../components/LandingSections";

const RECENT_STUDIOS_KEY = "vartacast_recent_studios";

export default function Home() {
  const router = useRouter();
  const [pathMode, setPathMode] = useState("host"); // "host" | "guest"
  const [name, setName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [isCreating, setIsCreating] = useState(true);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [guestInviteInput, setGuestInviteInput] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestError, setGuestError] = useState("");
  const [isGuestJoining, setIsGuestJoining] = useState(false);

  const [sessionUser, setSessionUser] = useState(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState("");
  const isLoggedIn = !!sessionUser;
  const createStudioAfterSignInRef = useRef(false);
  const credentialHandlerRef = useRef(null);
  const tokenClientRef = useRef(null);

  useEffect(() => {
    // Parse invite link params safely on client without opting static / out of prerender.
    // Never pre-fill guestName from host session or localStorage.userName.
    try {
      const params = new URLSearchParams(window.location.search);
      const token = (params.get("invite") || params.get("token") || "").trim();
      const targetRoom = (params.get("roomId") || params.get("room") || "").trim();
      if (token && targetRoom) {
        setGuestInviteInput(`/room/${targetRoom}?invite=${token}`);
        setPathMode("guest");
      }
    } catch (e) {
      /* ignore URL access errors */
    }
  }, []);

  useEffect(() => {
    const syncFromStorage = () => {
      const user = getSessionUser();
      setSessionUser(user);
      setName(user?.name || "");
    };

    const restore = async () => {
      const stored = getSessionUser();
      if (!stored) {
        setIsRestoring(false);
        return;
      }
      try {
        const response = await apiFetch("/api/auth/me");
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
    window.addEventListener("vartacast-session-changed", syncFromStorage);
    return () => window.removeEventListener("vartacast-session-changed", syncFromStorage);
  }, []);

  const recordRecentStudio = (targetRoomId, role) => {
    try {
      const raw = localStorage.getItem(RECENT_STUDIOS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const next = [
        { roomId: targetRoomId, role, visitedAt: Date.now() },
        ...(Array.isArray(list) ? list.filter((s) => s.roomId !== targetRoomId) : []),
      ].slice(0, 3);
      localStorage.setItem(RECENT_STUDIOS_KEY, JSON.stringify(next));
    } catch (e) {
      /* ignore storage errors */
    }
  };

  const handleGoogleCredential = async (authPayload) => {
    setIsLoggingIn(true);
    setAuthError("");
    const bodyPayload =
      typeof authPayload === "string" ? { idToken: authPayload } : authPayload;
    try {
      const response = await fetch(`${API_URL}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Google sign-in failed");
      }
      saveSession({ token: data.token, user: data.user });
      setSessionUser(data.user);
      setName(data.user.name);
      if (createStudioAfterSignInRef.current) {
        createStudioAfterSignInRef.current = false;
        const finalRoomId = `room-${Math.random().toString(36).substring(2, 7)}`;
        localStorage.setItem("userName", data.user.name);
        recordRecentStudio(finalRoomId, "Host");
        router.push(`/room/${finalRoomId}`);
      }
    } catch (err) {
      console.error("Google sign-in failed:", err);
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
    } catch (err) {
      console.error("Error validating room:", err);
      return { valid: false, message: "Error validating room" };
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

    const finalRoomId = isCreating
      ? `room-${Math.random().toString(36).substring(2, 7)}`
      : trimmedRoomId;

    if (!isCreating) {
      const validation = await validateRoom(finalRoomId);
      if (!validation.valid) {
        setError(
          validation.message ||
            "Studio not found or expired — check the ID with your host."
        );
        setIsLoading(false);
        return;
      }
    }

    localStorage.setItem("userName", name);
    recordRecentStudio(finalRoomId, isCreating ? "Host" : "Guest");
    router.push(`/room/${finalRoomId}`);
  };

  const parseGuestTarget = (raw) => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return { kind: "empty" };

    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/") || trimmed.includes("?") || trimmed.includes("invite=")) {
      try {
        const normalized = trimmed.startsWith("invite=") ? `?${trimmed}` : trimmed;
        const url = new URL(normalized, typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");
        const token = (url.searchParams.get("invite") || url.searchParams.get("token") || "").trim();
        const pathMatch = url.pathname.match(/\/room\/([^/?#]+)/i);
        const roomFromQuery = (url.searchParams.get("roomId") || url.searchParams.get("room") || "").trim();
        const targetRoomId = pathMatch ? decodeURIComponent(pathMatch[1]) : roomFromQuery;

        if (token && targetRoomId) {
          return { kind: "invite", roomId: targetRoomId, token };
        }
        if (token && !targetRoomId) {
          return {
            kind: "error",
            message: "That invite link is missing a studio ID. Paste the full link from your host.",
          };
        }
        if (targetRoomId) {
          return { kind: "room", roomId: targetRoomId };
        }
      } catch (err) {
        return {
          kind: "error",
          message: "Could not read that invite link. Check the URL or enter a Studio ID like room-8f3k2.",
        };
      }
    }

    return { kind: "room", roomId: trimmed };
  };

  const handleGuestSubmit = async (e) => {
    e.preventDefault();
    setGuestError("");

    const parsed = parseGuestTarget(guestInviteInput);
    if (parsed.kind === "empty") {
      setGuestError("Paste an invite link or Studio ID from your host.");
      return;
    }
    if (parsed.kind === "error") {
      setGuestError(parsed.message);
      return;
    }

    const trimmedDisplayName = guestName.trim();
    if (!trimmedDisplayName) {
      setGuestError("Please enter your display name.");
      return;
    }

    setIsGuestJoining(true);
    try {
      if (parsed.kind === "invite") {
        const response = await fetch(
          `${API_URL}/api/guest-invite/validate?roomId=${encodeURIComponent(
            parsed.roomId
          )}&token=${encodeURIComponent(parsed.token)}`
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.valid) {
          setGuestError(
            data.message || "Invite link is invalid or expired. Ask your host to resend it."
          );
          setIsGuestJoining(false);
          return;
        }

        localStorage.setItem("userName", trimmedDisplayName);
        router.push(
          `/room/${encodeURIComponent(parsed.roomId)}?invite=${encodeURIComponent(parsed.token)}`
        );
        return;
      }

      // Bare Studio ID: validate through the existing /api/room/validate path
      const sessionToken = getSessionToken();
      const response = await fetch(
        `${API_URL}/api/room/validate/${encodeURIComponent(parsed.roomId)}`,
        {
          headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
        }
      );

      if (response.status === 401) {
        setGuestError(
          "A Studio ID alone requires signing in with Google — guests need the full invite link from their host."
        );
        setIsGuestJoining(false);
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.valid) {
        setGuestError(
          data.message || "Studio not found or expired — check the invite link or ID with your host."
        );
        setIsGuestJoining(false);
        return;
      }

      router.push(`/room/${encodeURIComponent(parsed.roomId)}`);
    } catch (err) {
      console.error("Error validating guest invite or room:", err);
      setGuestError("Could not validate that invite link or Studio ID right now. Check your connection and try again.");
      setIsGuestJoining(false);
    }
  };

  credentialHandlerRef.current = handleGoogleCredential;

  const initGoogleTokenClient = () => {
    if (typeof window === "undefined" || !window.google?.accounts?.oauth2?.initTokenClient) {
      return null;
    }
    return window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: "openid email profile",
      callback: (response) => {
        if (response?.access_token) {
          credentialHandlerRef.current?.({ accessToken: response.access_token });
        } else if (response?.error) {
          setAuthError("Google sign-in failed. Please try again.");
        }
      },
      error_callback: (err) => {
        if (err?.type === "popup_failed_to_open") {
          setAuthError("Google sign-in popup was blocked. Allow popups for this site and try again.");
        }
      },
    });
  };

  useEffect(() => {
    if (isLoggedIn || !GOOGLE_CLIENT_ID || typeof window === "undefined") return;
    let cancelled = false;

    const initGis = () => {
      if (cancelled) return;
      try {
        if (window.google?.accounts?.oauth2?.initTokenClient) {
          tokenClientRef.current = initGoogleTokenClient();
        }
      } catch (err) {
        setAuthError("Google sign-in failed to start. Try again.");
      }
    };

    if (window.google?.accounts?.oauth2) {
      initGis();
      return () => { cancelled = true; };
    }

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener("load", initGis);
      return () => {
        cancelled = true;
        existing.removeEventListener("load", initGis);
      };
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGis;
    script.onerror = () => {
      if (!cancelled) setAuthError("Could not load Google sign-in. Check your connection and try again.");
    };
    document.head.appendChild(script);
    return () => { cancelled = true; };
  }, [isLoggedIn]);

  const triggerSignedOutGooglePrompt = (createAfterSignIn = false) => {
    setAuthError("");
    setPathMode("host");
    createStudioAfterSignInRef.current = createAfterSignIn;
    if (!GOOGLE_CLIENT_ID) {
      setAuthError("Google sign-in is not configured yet.");
      return;
    }
    if (!tokenClientRef.current) {
      tokenClientRef.current = initGoogleTokenClient();
    }
    if (tokenClientRef.current?.requestAccessToken) {
      // Called synchronously inside the user click handler so Chrome allows the popup
      tokenClientRef.current.requestAccessToken({ prompt: "select_account" });
      return;
    }
    setAuthError("Google sign-in is still loading. Try again in a moment.");
  };

  const handleFinalCtaClick = () => {
    if (!isLoggedIn) {
      triggerSignedOutGooglePrompt(true);
      return;
    }
    if (!name) {
      setError("Please sign in to continue");
      return;
    }
    setIsLoading(true);
    const finalRoomId = `room-${Math.random().toString(36).substring(2, 7)}`;
    localStorage.setItem("userName", name);
    recordRecentStudio(finalRoomId, "Host");
    router.push(`/room/${finalRoomId}`);
  };

  const headerStartHandlerRef = useRef(null);
  headerStartHandlerRef.current = handleFinalCtaClick;

  useEffect(() => {
    const onHeaderSignIn = () => triggerSignedOutGooglePrompt(false);
    const onHeaderStartCta = () => headerStartHandlerRef.current?.();
    window.addEventListener("vartacast-trigger-google-signin", onHeaderSignIn);
    window.addEventListener("vartacast-header-start-cta", onHeaderStartCta);
    return () => {
      window.removeEventListener("vartacast-trigger-google-signin", onHeaderSignIn);
      window.removeEventListener("vartacast-header-start-cta", onHeaderStartCta);
    };
  }, []);

  return (
    <div className="relative flex-1 flex flex-col justify-between bg-gray-950 overflow-x-hidden">
      {/* Full-bleed Riverside-style Hero overlapping the fixed transparent header */}
      <section
        id="hero"
        aria-labelledby="hero-heading"
        className="relative -mt-16 pt-[72px] sm:pt-24 pb-8 min-h-screen flex flex-col items-center justify-start overflow-hidden"
      >
        {/* Studio Photograph Backdrop framed so both hosts' faces stay visible on desktop & phone */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-[400px] sm:inset-0 sm:h-full pointer-events-none"
        >
          <Image
            src="/hero-bg.jpg"
            alt="Podcast studio hosts at boom microphones beneath an orange light arch"
            fill
            priority
            unoptimized
            sizes="100vw"
            className="object-cover object-center sm:object-[35%_62%]"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(to bottom, rgba(3,7,18,0.26) 0%, rgba(3,7,18,0.06) 45%, rgba(3,7,18,0.6) 80%, #030712 100%)",
            }}
          />
        </div>

        {/* Centred Single Column Hero Content */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 flex flex-col items-center text-center"
        >
          {/* Localized centred dark scrim behind headline, subhead, and flat use-case tags */}
          <div className="px-5 sm:px-8 py-3 sm:py-4 rounded-3xl bg-[radial-gradient(ellipse_at_center,rgba(3,7,18,0.82)_0%,rgba(3,7,18,0.55)_68%,transparent_100%)]">
            <h1
              id="hero-heading"
              className="text-3xl sm:text-5xl lg:text-[56px] font-semibold tracking-tight leading-[1.06] text-white text-center drop-shadow-sm"
            >
              Record each person
              <br />
              <span className="text-orange-400">separately, in 1080p</span>
            </h1>

            <p className="text-sm sm:text-lg font-normal text-white max-w-xl mx-auto mt-2.5 sm:mt-3 leading-relaxed text-center">
              Guests join with one link, mistakes trim cleanly, and every episode exports as MP3 with a transcript.
            </p>

            {/* Two centred rows of flat text use-case tags on the dark scrim (labels only) */}
            <div id="use-cases" className="mt-2.5 sm:mt-3 flex flex-col items-center gap-1">
              <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
                <span className="text-sm font-medium text-white">
                  Podcasts
                </span>
                <span className="text-sm font-medium text-white">
                  Interviews
                </span>
              </div>
              <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
                <span className="text-sm font-medium text-white">
                  Remote recordings
                </span>
                <span className="text-sm font-medium text-white">
                  Class projects
                </span>
              </div>
            </div>
          </div>

          {/* Centred Hero Action Card (~768px max-width) */}
          <div className="w-full max-w-3xl mx-auto mt-3 sm:mt-4 text-left">
            <div className="relative z-10 w-full backdrop-blur-xl bg-gray-900/90 border border-white/20 hover:border-orange-500/30 transition-colors p-4 sm:p-6 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] overflow-hidden">
            <div className="absolute -top-20 -right-20 w-40 h-40 bg-orange-500 rounded-full mix-blend-screen filter blur-[50px] opacity-25 pointer-events-none" />
            <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-indigo-500 rounded-full mix-blend-screen filter blur-[50px] opacity-25 pointer-events-none" />

            <div className="relative z-10">
              {/* Two-path segmented control inside the card header using shadcn/ui Button */}
              <div
                role="tablist"
                aria-label="Choose how you are entering"
                className="grid grid-cols-2 gap-1 p-1 mb-4 rounded-xl bg-gray-950/85 border border-white/15"
              >
                <Button
                  type="button"
                  role="tab"
                  size="lg"
                  variant={pathMode === "host" ? "primary" : "ghost"}
                  aria-selected={pathMode === "host"}
                  onClick={() => {
                    setPathMode("host");
                    setGuestError("");
                  }}
                  className="w-full min-h-[44px] font-semibold"
                >
                  I&apos;m hosting
                </Button>
                <Button
                  type="button"
                  role="tab"
                  size="lg"
                  variant={pathMode === "guest" ? "primary" : "ghost"}
                  aria-selected={pathMode === "guest"}
                  onClick={() => {
                    setPathMode("guest");
                    setError("");
                  }}
                  className="w-full min-h-[44px] font-semibold"
                >
                  I&apos;m a guest
                </Button>
              </div>

              {pathMode === "guest" ? (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-xl font-bold text-white">Join your episode</h2>
                    <p className="text-sm text-gray-100 mt-1 leading-relaxed">
                      Paste the invite link or ID your host sent you. No account — just pick a display name.
                    </p>
                  </div>

                  <form onSubmit={handleGuestSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="guest-invite-input"
                        className="block text-xs font-semibold text-gray-200 uppercase tracking-wider mb-2"
                      >
                        Invite link or ID
                      </label>
                      <input
                        type="text"
                        id="guest-invite-input"
                        value={guestInviteInput}
                        onChange={(e) => setGuestInviteInput(e.target.value)}
                        className="w-full min-h-[44px] bg-gray-950/85 border border-white/20 text-white px-4 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all placeholder-gray-400"
                        placeholder="Paste invite link or ID (e.g. room-8f3k2)"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="guest-display-name"
                        className="block text-xs font-semibold text-gray-200 uppercase tracking-wider mb-2"
                      >
                        Display name
                      </label>
                      <input
                        type="text"
                        id="guest-display-name"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        className="w-full min-h-[44px] bg-gray-950/85 border border-white/20 text-white px-4 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all placeholder-gray-400"
                        placeholder="Your display name"
                      />
                    </div>

                    {guestError && (
                      <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-100 text-sm">
                        {guestError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      className="w-full min-h-[44px] font-bold hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 transition-all"
                      disabled={isGuestJoining}
                    >
                      {isGuestJoining ? "Validating invite..." : "Join studio"}
                    </Button>

                    <p className="text-xs text-gray-200 leading-relaxed">
                      No invite link? Ask your host to resend it — Join by ID (host) is for hosts returning to a room.
                    </p>
                  </form>
                </div>
              ) : !isLoggedIn ? (
                <div className="flex flex-col items-center justify-center py-1 space-y-3">
                  <div className="text-center">
                    <h2 className="text-lg font-bold text-white">Welcome to VartaCast</h2>
                    <p className="text-gray-200 text-sm mt-0.5">
                      Sign in to start recording your next remote podcast.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={() => triggerSignedOutGooglePrompt(true)}
                    disabled={isLoggingIn || isRestoring}
                    className="w-full min-h-[44px] font-bold"
                  >
                    {isRestoring
                      ? "Checking sign-in…"
                      : isLoggingIn
                      ? "Signing you in…"
                      : "Create Studio → sign in with Google"}
                  </Button>

                  {authError && (
                    <div className="w-full p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-100 text-sm">
                      {authError}
                    </div>
                  )}

                  <p className="text-xs text-gray-200 text-center">
                    Google sign-in for hosts · Up to 10 people per studio · No account needed for guests.
                  </p>
                </div>
              ) : (
                <div>
                  <h2 className="text-lg font-bold text-white mb-3">
                    Start a Recording Session
                  </h2>

                  <div className="flex border-b border-white/10" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isCreating}
                      className={`flex-1 min-h-[44px] py-2 text-center text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-all duration-200 ${
                        isCreating
                          ? "border-b-2 border-orange-500 text-white"
                          : "text-gray-300 hover:text-white"
                      }`}
                      onClick={() => {
                        setIsCreating(true);
                        setError("");
                      }}
                    >
                      New Studio
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!isCreating}
                      className={`flex-1 min-h-[44px] py-2 text-center text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 transition-all duration-200 ${
                        !isCreating
                          ? "border-b-2 border-orange-500 text-white"
                          : "text-gray-300 hover:text-white"
                      }`}
                      onClick={() => {
                        setIsCreating(false);
                        setError("");
                      }}
                    >
                      Join by ID (host)
                    </button>
                  </div>

                  <p
                    id="studio-tab-helper"
                    className="text-sm text-gray-200 mt-2.5 mb-3.5"
                  >
                    {isCreating
                      ? "New room, new link to share."
                      : "Paste the ID from your invite, e.g. room-8f3k2."}
                  </p>

                  <form onSubmit={handleSubmit} className="space-y-3">
                    {!isCreating && (
                      <div>
                        <label
                          htmlFor="roomId"
                          className="block text-xs font-semibold text-gray-200 uppercase tracking-wider mb-2"
                        >
                          Studio ID
                        </label>
                        <input
                          type="text"
                          id="roomId"
                          aria-describedby="studio-tab-helper"
                          value={roomId}
                          onChange={(e) => setRoomId(e.target.value)}
                          className="w-full min-h-[44px] bg-gray-950/85 border border-white/20 text-white px-4 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all placeholder-gray-400"
                          placeholder="e.g. room-8f3k2"
                          required
                        />
                      </div>
                    )}

                    {error && (
                      <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-100 text-sm flex items-center">
                        <span>{error}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      className="w-full min-h-[44px] group font-bold hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 transition-all"
                      disabled={isLoading}
                    >
                      {isLoading
                        ? "Connecting..."
                        : isCreating
                        ? "Create Studio"
                        : "Join Studio"}
                    </Button>

                    <p className="text-xs text-gray-200 text-center">
                      Google sign-in for hosts · Up to 10 people per studio · No account needed for guests.
                    </p>
                  </form>
                </div>
              )}
            </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Landing Content Sections & Footer */}
      <LandingContentSections
        onSelectPath={(mode) => setPathMode(mode)}
        isLoggedIn={isLoggedIn}
        isCtaBusy={isLoggingIn || isRestoring || isLoading}
        onCreateStudioCta={handleFinalCtaClick}
      />
    </div>
  );
}
