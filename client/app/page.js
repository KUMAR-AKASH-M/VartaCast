"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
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
  const shouldReduceMotion = useReducedMotion();
  const [enableParallax, setEnableParallax] = useState(false);
  const heroRef = useRef(null);
  const createStudioAfterSignInRef = useRef(false);
  const credentialHandlerRef = useRef(null);
  const tokenClientRef = useRef(null);
  const hostTabRef = useRef(null);
  const guestTabRef = useRef(null);
  const newStudioTabRef = useRef(null);
  const joinByIdTabRef = useRef(null);

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const backdropY = useTransform(heroScrollProgress, [0, 1], [0, 24]);
  const backdropScale = useTransform(heroScrollProgress, [0, 1], [1, 1.04]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const desktopMq = window.matchMedia("(min-width: 768px)");
    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setEnableParallax(desktopMq.matches && !reducedMq.matches);
    };
    update();
    if (desktopMq.addEventListener) {
      desktopMq.addEventListener("change", update);
      reducedMq.addEventListener("change", update);
      return () => {
        desktopMq.removeEventListener("change", update);
        reducedMq.removeEventListener("change", update);
      };
    }
    desktopMq.addListener(update);
    reducedMq.addListener(update);
    return () => {
      desktopMq.removeListener(update);
      reducedMq.removeListener(update);
    };
  }, []);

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

  const handlePathTabKeyDown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      let nextMode = pathMode;
      if (e.key === "Home") nextMode = "host";
      else if (e.key === "End") nextMode = "guest";
      else nextMode = pathMode === "host" ? "guest" : "host";

      setPathMode(nextMode);
      if (nextMode === "host") {
        setGuestError("");
        hostTabRef.current?.focus();
      } else {
        setError("");
        guestTabRef.current?.focus();
      }
    }
  };

  const handleHostSubTabKeyDown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      let nextCreating = isCreating;
      if (e.key === "Home") nextCreating = true;
      else if (e.key === "End") nextCreating = false;
      else nextCreating = !isCreating;

      setIsCreating(nextCreating);
      setError("");
      if (nextCreating) newStudioTabRef.current?.focus();
      else joinByIdTabRef.current?.focus();
    }
  };

  return (
    <div className="relative flex-1 flex flex-col justify-between bg-gray-950 overflow-x-hidden">
      {/* Full-bleed Hero overlapping the fixed header */}
      <section
        id="hero"
        ref={heroRef}
        aria-labelledby="hero-heading"
        className="relative -mt-16 pt-24 sm:pt-28 pb-10 sm:pb-14 min-h-[100svh] flex flex-col items-center justify-between overflow-hidden"
      >
        {/* Decorative symmetrical red-orange studio backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
        >
          <motion.div
            className={`absolute inset-x-0 -top-6 -bottom-6 pointer-events-none ${
              enableParallax && !shouldReduceMotion ? "will-change-transform" : ""
            }`}
            style={
              enableParallax && !shouldReduceMotion
                ? { y: backdropY, scale: backdropScale }
                : undefined
            }
          >
            <Image
              src="/hero-bg.jpg"
              alt=""
              fill
              priority
              unoptimized
              sizes="100vw"
              className="object-cover object-center"
            />
          </motion.div>
          {/* Strong top gradient for header + headline contrast, open center for sun & mics, warm-dark fade into page */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(to bottom, rgba(3,7,18,0.86) 0%, rgba(3,7,18,0.58) 26%, rgba(3,7,18,0.08) 46%, rgba(3,7,18,0.14) 64%, rgba(3,7,18,0.78) 86%, #030712 100%)",
            }}
          />
          {/* Subtle warm edge vignette to keep focus on center studio composition */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse 90% 70% at 50% 52%, transparent 45%, rgba(28,10,6,0.48) 100%)",
            }}
          />
        </div>

        {/* Upper Hero: Headline, Subhead & Use-Case Pills */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.25, ease: "easeOut" }}
          className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 flex flex-col items-center text-center"
        >
          <h1
            id="hero-heading"
            className="text-3xl sm:text-5xl lg:text-[58px] font-bold tracking-tight leading-[1.06] text-white text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]"
          >
            Record each person
            <br />
            <span className="text-orange-300">separately, in 1080p</span>
          </h1>

          <p className="text-sm sm:text-lg font-normal text-gray-100 max-w-xl mx-auto mt-3 sm:mt-4 leading-relaxed text-center drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
            Guests join with one link, mistakes trim cleanly, and every episode exports as MP3 with a transcript.
          </p>

          <ul
            id="use-cases"
            aria-label="Common recording uses"
            className="mt-4 flex flex-wrap items-center justify-center gap-2"
          >
            {["Podcasts", "Interviews", "Remote recordings", "Class projects"].map((label) => (
              <li
                key={label}
                className="px-3.5 py-1 rounded-full bg-gray-950/65 border border-white/20 backdrop-blur-sm text-xs sm:text-sm font-medium text-orange-50"
              >
                {label}
              </li>
            ))}
          </ul>
        </motion.div>

        {/* Lower Hero: Narrower Action Card leaving central studio sun & microphones visible */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.3, delay: 0.05, ease: "easeOut" }}
          className="relative z-10 w-full max-w-xl mx-auto px-4 sm:px-6 mt-24 sm:mt-44 lg:mt-48 text-left"
        >
          <div className="relative w-full backdrop-blur-xl bg-gray-950/90 border border-white/15 hover:border-orange-400/35 transition-colors p-5 sm:p-6 rounded-3xl shadow-[0_16px_48px_rgba(0,0,0,0.65)] overflow-hidden">
            {/* Warm-only subtle ambient corner glows */}
            <div aria-hidden="true" className="absolute -top-24 -right-24 w-48 h-48 bg-orange-600 rounded-full mix-blend-screen filter blur-[64px] opacity-20 pointer-events-none" />
            <div aria-hidden="true" className="absolute -bottom-24 -left-24 w-48 h-48 bg-amber-700 rounded-full mix-blend-screen filter blur-[64px] opacity-15 pointer-events-none" />

            <div className="relative z-10">
              {/* Outer segmented control: Host vs Guest */}
              <div
                role="tablist"
                aria-label="Choose how you are entering"
                className="grid grid-cols-2 gap-1 p-1 mb-5 rounded-xl bg-gray-900/90 border border-white/15"
              >
                <Button
                  ref={hostTabRef}
                  type="button"
                  id="tab-host"
                  role="tab"
                  size="lg"
                  aria-controls="panel-host"
                  tabIndex={pathMode === "host" ? 0 : -1}
                  variant="ghost"
                  aria-selected={pathMode === "host"}
                  onKeyDown={handlePathTabKeyDown}
                  onClick={() => {
                    setPathMode("host");
                    setGuestError("");
                  }}
                  className={`relative w-full min-h-[44px] font-semibold ${
                    pathMode === "host"
                      ? "text-white hover:bg-transparent hover:text-white"
                      : "text-gray-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {pathMode === "host" && (
                    <motion.span
                      layoutId="hero-path-tab-pill"
                      aria-hidden="true"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 34 }
                      }
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-orange-700 to-red-700 shadow-[0_0_24px_rgba(194,65,12,0.35)] pointer-events-none"
                    />
                  )}
                  <span className="relative z-10">I&apos;m hosting</span>
                </Button>
                <Button
                  ref={guestTabRef}
                  type="button"
                  id="tab-guest"
                  role="tab"
                  size="lg"
                  aria-controls="panel-guest"
                  tabIndex={pathMode === "guest" ? 0 : -1}
                  variant="ghost"
                  aria-selected={pathMode === "guest"}
                  onKeyDown={handlePathTabKeyDown}
                  onClick={() => {
                    setPathMode("guest");
                    setError("");
                  }}
                  className={`relative w-full min-h-[44px] font-semibold ${
                    pathMode === "guest"
                      ? "text-white hover:bg-transparent hover:text-white"
                      : "text-gray-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {pathMode === "guest" && (
                    <motion.span
                      layoutId="hero-path-tab-pill"
                      aria-hidden="true"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 34 }
                      }
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-orange-700 to-red-700 shadow-[0_0_24px_rgba(194,65,12,0.35)] pointer-events-none"
                    />
                  )}
                  <span className="relative z-10">I&apos;m a guest</span>
                </Button>
              </div>

              {pathMode === "guest" ? (
                <div
                  role="tabpanel"
                  id="panel-guest"
                  aria-labelledby="tab-guest"
                  className="space-y-4"
                >
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-white">Join your episode</h2>
                    <p className="text-sm text-gray-200 mt-1 leading-relaxed">
                      Paste the invite link or ID your host sent you. No account — just pick a display name.
                    </p>
                  </div>

                  <form onSubmit={handleGuestSubmit} className="space-y-4" noValidate>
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
                        aria-invalid={Boolean(guestError)}
                        aria-describedby={guestError ? "guest-form-error" : undefined}
                        onChange={(e) => setGuestInviteInput(e.target.value)}
                        className="w-full min-h-[44px] bg-gray-900/90 border border-white/20 text-white px-4 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all placeholder-gray-400"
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
                        aria-invalid={Boolean(guestError)}
                        aria-describedby={guestError ? "guest-form-error" : undefined}
                        onChange={(e) => setGuestName(e.target.value)}
                        className="w-full min-h-[44px] bg-gray-900/90 border border-white/20 text-white px-4 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all placeholder-gray-400"
                        placeholder="Your display name"
                      />
                    </div>

                    {guestError && (
                      <div
                        id="guest-form-error"
                        role="alert"
                        className="p-3 bg-red-950/70 border border-red-400/50 rounded-xl text-red-100 text-sm"
                      >
                        {guestError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      className="w-full min-h-[44px] font-bold transition-all"
                      disabled={isGuestJoining}
                    >
                      {isGuestJoining ? "Validating invite..." : "Join studio"}
                    </Button>

                    <p className="text-xs text-gray-300 leading-relaxed">
                      No invite link? Ask your host to resend it — Join by ID is for hosts returning to a room.
                    </p>
                  </form>
                </div>
              ) : (
                <div
                  role="tabpanel"
                  id="panel-host"
                  aria-labelledby="tab-host"
                >
                  {!isLoggedIn ? (
                    <div className="flex flex-col items-center justify-center py-1 space-y-4">
                      <div className="text-center">
                        <h2 className="text-xl font-bold tracking-tight text-white">Welcome to VartaCast</h2>
                        <p className="text-gray-200 text-sm mt-1 leading-relaxed">
                          Sign in with Google to create a studio and start recording.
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
                          : "Continue with Google"}
                      </Button>

                      {authError && (
                        <div
                          id="auth-error"
                          role="alert"
                          className="w-full p-3 bg-red-950/70 border border-red-400/50 rounded-xl text-red-100 text-sm"
                        >
                          {authError}
                        </div>
                      )}

                      <p className="text-xs text-gray-300 text-center">
                        Google sign-in for hosts · Up to 10 people per studio · No account needed for guests.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-xl font-bold tracking-tight text-white">
                          Start a Recording Session
                        </h2>
                        {/* Visually lighter secondary toggle to avoid heavy nested tab bars */}
                        <div
                          className="mt-2.5 inline-flex items-center gap-4 border-b border-white/10 w-full"
                          role="tablist"
                          aria-label="Session mode"
                        >
                          <button
                            ref={newStudioTabRef}
                            type="button"
                            id="tab-new-studio"
                            role="tab"
                            aria-selected={isCreating}
                            aria-controls="panel-new-studio"
                            tabIndex={isCreating ? 0 : -1}
                            onKeyDown={handleHostSubTabKeyDown}
                            className={`relative min-h-[44px] pb-2 pt-1 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded-t transition-colors ${
                              isCreating
                                ? "text-orange-200"
                                : "text-gray-300 hover:text-white"
                            }`}
                            onClick={() => {
                              setIsCreating(true);
                              setError("");
                            }}
                          >
                            <span>New Studio</span>
                            {isCreating && (
                              <motion.span
                                layoutId="hero-host-subtab-underline"
                                aria-hidden="true"
                                transition={
                                  shouldReduceMotion
                                    ? { duration: 0 }
                                    : { type: "spring", stiffness: 460, damping: 36 }
                                }
                                className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-orange-400 pointer-events-none"
                              />
                            )}
                          </button>
                          <button
                            ref={joinByIdTabRef}
                            type="button"
                            id="tab-join-host"
                            role="tab"
                            aria-selected={!isCreating}
                            aria-controls="panel-join-host"
                            tabIndex={!isCreating ? 0 : -1}
                            onKeyDown={handleHostSubTabKeyDown}
                            className={`relative min-h-[44px] pb-2 pt-1 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded-t transition-colors ${
                              !isCreating
                                ? "text-orange-200"
                                : "text-gray-300 hover:text-white"
                            }`}
                            onClick={() => {
                              setIsCreating(false);
                              setError("");
                            }}
                          >
                            <span>Join by ID (host)</span>
                            {!isCreating && (
                              <motion.span
                                layoutId="hero-host-subtab-underline"
                                aria-hidden="true"
                                transition={
                                  shouldReduceMotion
                                    ? { duration: 0 }
                                    : { type: "spring", stiffness: 460, damping: 36 }
                                }
                                className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-orange-400 pointer-events-none"
                              />
                            )}
                          </button>
                        </div>
                      </div>

                      <div
                        role="tabpanel"
                        id={isCreating ? "panel-new-studio" : "panel-join-host"}
                        aria-labelledby={isCreating ? "tab-new-studio" : "tab-join-host"}
                      >
                        <p
                          id="studio-tab-helper"
                          className="text-sm text-gray-200 mb-3.5"
                        >
                          {isCreating
                            ? "New room, new link to share."
                            : "Paste the ID from your invite, e.g. room-8f3k2."}
                        </p>

                        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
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
                                aria-invalid={Boolean(error)}
                                aria-describedby={error ? "studio-tab-helper host-form-error" : "studio-tab-helper"}
                                value={roomId}
                                onChange={(e) => setRoomId(e.target.value)}
                                className="w-full min-h-[44px] bg-gray-900/90 border border-white/20 text-white px-4 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all placeholder-gray-400"
                                placeholder="e.g. room-8f3k2"
                                required
                              />
                            </div>
                          )}

                          {error && (
                            <div
                              id="host-form-error"
                              role="alert"
                              className="p-3 bg-red-950/70 border border-red-400/50 rounded-xl text-red-100 text-sm flex items-center"
                            >
                              <span>{error}</span>
                            </div>
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            className="w-full min-h-[44px] group font-bold transition-all"
                            disabled={isLoading}
                          >
                            {isLoading
                              ? "Connecting..."
                              : isCreating
                              ? "Create Studio"
                              : "Join Studio"}
                          </Button>

                          <p className="text-xs text-gray-300 text-center">
                            Up to 10 people per studio · No account needed for guests.
                          </p>
                        </form>
                      </div>
                    </div>
                  )}
                </div>
              )}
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
