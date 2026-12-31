"use client";

import { useState, useEffect, useRef } from "react";
import { API_URL, GOOGLE_CLIENT_ID, apiFetch, getSessionUser, getSessionToken, saveSession, clearSession } from "../utils/auth";
import { useRouter } from "next/navigation";
import HeaderProfile from "../components/HeaderProfile";

const RECENT_STUDIOS_KEY = "vartacast_recent_studios";


const steps=[['01','Create room','One link for your guest. No install, no account for them.'],['02','Record locally','Every voice captured on its own device, not squeezed through the call.'],['03','Transcribe offline','faster-whisper runs on your machine. No API key, no per-minute bill.'],['04','Share the take','Send a link during the session. It turns ready when rendering finishes.']];
const faqs=[['Does my guest need an account?','No. Guests join from the invite link and record their own local track.'],['Where does transcription run?','On your machine with faster-whisper. Raw audio stays private and offline.'],['What if an upload drops?','Chunks retry and the take stays in the library with its status visible.'],['Is it production ready?','Honest answer: solo beta, self-hosted. Built in the open, not pretending to be a big platform.']];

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
  const [openFaq, setOpenFaq] = useState(0);
  const [previewRec, setPreviewRec] = useState(false);
  const [previewSecs, setPreviewSecs] = useState(0);
  useEffect(() => {
    if (!previewRec) return;
    const id = setInterval(() => setPreviewSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [previewRec]);
  const previewTimer = [previewSecs / 3600, (previewSecs / 60) % 60, previewSecs % 60]
    .map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
  const [entryOpen, setEntryOpen] = useState(false);
  const openEntry = (mode = "host") => { setPathMode(mode); setEntryOpen(true); };
  const createStudioAfterSignInRef = useRef(false);
  const credentialHandlerRef = useRef(null);
  const tokenClientRef = useRef(null);
  const hostTabRef = useRef(null);
  const guestTabRef = useRef(null);
  const newStudioTabRef = useRef(null);
  const joinByIdTabRef = useRef(null);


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
        setEntryOpen(true);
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

  useEffect(() => {
    if (!entryOpen) return;
    const previouslyFocused = document.activeElement;
    const dialog = document.querySelector('.vc-entry-wrap');
    const focusables = () => dialog ? [...dialog.querySelectorAll('button, input, select, a[href]')].filter((el) => !el.disabled && el.offsetParent !== null) : [];
    const first = focusables()[1] || focusables()[0];
    if (first) first.focus();
    const onKey = (e) => {
      if (e.key === "Escape") setEntryOpen(false);
      if (e.key === "Tab") {
        const items = focusables();
        if (!items.length) return;
        const idx = items.indexOf(document.activeElement);
        if (e.shiftKey && idx <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && idx === items.length - 1) { e.preventDefault(); items[0].focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
    };
  }, [entryOpen]);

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
    <div className="vc">
      <nav className="vc-nav"><a className="vc-logo" href="#"><span className="vc-dot" />VartaCast</a><div className="vc-links"><a href="#workflow">Workflow</a><a href="#transcribe">Local AI</a><a href="#compare">Compare</a></div><span className="vc-nav-profile"><HeaderProfile lightSurface /></span><button type="button" className="vc-btn vc-btn-solid" style={{ border: 0, cursor: "pointer", font: "inherit" }} onClick={() => openEntry("host")}>Open studio</button></nav>
      <header className="vc-hero">
        <div>
          <p className="vc-eyebrow">00 / REMOTE PODCAST STUDIO</p>
          <h1 id="hero-heading">Record the conversation.<br /><em>Keep every voice clean.</em></h1>
          <p className="vc-lede">Invite a guest by link, record each track locally in the browser, then transcribe offline on your own machine.</p>
          <div className="vc-cta">
            <button type="button" className="vc-btn vc-btn-solid vc-btn-lg" style={{ border: 0, cursor: "pointer", font: "inherit" }} onClick={() => openEntry("host")}>Create room</button>
            <a className="vc-btn vc-btn-ghost vc-btn-lg" href="#workflow">How it works</a>
          </div>
          <p className="vc-meta">NO API KEY · NO CLOUD TAX · GUEST NEEDS NO ACCOUNT</p>

        </div>

        <section id="studio" className="vc-studio" aria-label="Studio preview">
          <div className="vc-studio-top"><span>SESSION / EPISODE 01</span><span className={previewRec ? "vc-onair on" : "vc-onair"}>{previewRec ? "● ON AIR" : "○ READY"}</span><span aria-label="Preview timer">{previewTimer}</span></div>
          <div className="vc-tiles">
            <div className="vc-tile active"><div className="vc-avatar">H</div><div className="vc-name">Host <span>REC LOCAL</span></div><div className="vc-meter"><i style={{ width: previewRec ? "72%" : "18%" }} /></div></div>
            <div className="vc-tile"><div className="vc-avatar alt">G</div><div className="vc-name">Guest <span>SYNCED</span></div><div className="vc-meter"><i style={{ width: previewRec ? "54%" : "12%" }} /></div></div>
          </div>
          <div className="vc-transport">
            <button type="button" aria-label="Mute">Mic</button>
            <button type="button" aria-label="Camera">Cam</button>
            <button type="button" className="vc-record" onClick={() => setPreviewRec(!previewRec)}>{previewRec ? "■ Stop" : "● Record"}</button>
            <button type="button">Share link</button>
            <button type="button">Leave</button>
          </div>
          <p className="vc-note">A peek at the studio — press Record to see it in motion.</p>
        </section>
      </header>

      <section id="workflow" className="vc-section">
        <p className="vc-eyebrow">01 / WORKFLOW</p>
        <h2>From invite to transcript, in four calm steps.</h2>
        <div className="vc-grid">{steps.map((s) => <article key={s[0]} className="vc-card"><span>{s[0]}</span><h3>{s[1]}</h3><p>{s[2]}</p></article>)}</div>
      </section>

      <section id="transcribe" className="vc-paper">
        <div>
          <p className="vc-eyebrow">02 / LOCAL AI</p>
          <h2>Zero API bills.</h2>
          <p>Transcription and show notes run locally with faster-whisper. Raw audio does not need to leave your machine to become text.</p>
          <span className="vc-badge">OFFLINE · PRIVATE · NO KEY</span>
        </div>
        <div className="vc-transcript">
          <p className="vc-thead">DEMO TRANSCRIPT</p>
          {[["00:04", "Host", "Welcome back. Today we talk about building in public."], ["00:11", "Guest", "The honest version, including what broke first."], ["00:18", "Host", "That is exactly where we start."]].map((l, i) => <p key={i} className="vc-line"><span>{l[0]}</span><b>{l[1]}</b>{l[2]}</p>)}
        </div>
      </section>

      <section id="compare" className="vc-section">
        <p className="vc-eyebrow">03 / COMPARE</p>
        <h2>Honest about what it is.</h2>
        <div className="vc-table">
          <div className="vc-row vc-head" aria-hidden="true"><span /><span className="hl">VartaCast</span><span>Riverside-type</span><span>Zoom-type</span></div>
          {[["Raw tracks", "Local per guest", "Cloud upload", "Call-quality mix"], ["Transcription", "Offline, your machine", "Per-minute API", "Manual"], ["Guest friction", "Link only", "Account often", "App install"], ["Maturity", "Solo beta · self-hosted", "Polished platform", "Workaround"]].map((r, i) => <div key={i} className="vc-row"><b>{r[0]}</b><span className="hl" data-label="VartaCast">{r[1]}</span><span data-label="Riverside-type">{r[2]}</span><span data-label="Zoom-type">{r[3]}</span></div>)}
        </div>
      </section>

      <section className="vc-section">
        <p className="vc-eyebrow">04 / FAQ</p>
        <h2>Questions, answered plainly.</h2>
        {faqs.map((f, i) => (
          <div key={i} className="vc-q">
            <button type="button" aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? -1 : i)}><span>{String(i + 1).padStart(2, "0")}</span>{f[0]}<i>{openFaq === i ? "−" : "+"}</i></button>
            {openFaq === i && <p>{f[1]}</p>}
          </div>
        ))}
      </section>

      <footer className="vc-footer">
        <div className="vc-foot-links">
          <span className="vc-logo"><span className="vc-dot" aria-hidden="true" />VartaCast</span>
          <span>Next.js · WebRTC · faster-whisper</span>
          <span className="vc-foot-legal"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support">Support</a><a href="https://github.com/KUMAR-AKASH-M/VartaCast">GitHub</a></span>
        </div>
        <div className="vc-wordmark">VARTACAST</div>
      </footer>
      {entryOpen && (
        <div className="vc-entry-overlay" onClick={() => setEntryOpen(false)}>
          <div className="vc-entry-wrap" role="dialog" aria-modal="true" aria-label="Open studio" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="vc-entry-close" aria-label="Close" onClick={() => setEntryOpen(false)}>×</button>
        <div className="vc-entry" id="studio-entry">
          <div role="tablist" aria-label="Choose how you are entering" className="vc-tabs">
            <button ref={hostTabRef} type="button" id="tab-host" role="tab" aria-controls="panel-host" tabIndex={pathMode === "host" ? 0 : -1} aria-selected={pathMode === "host"} onKeyDown={handlePathTabKeyDown} onClick={() => { setPathMode("host"); setGuestError(""); }}>I&apos;m hosting</button>
            <button ref={guestTabRef} type="button" id="tab-guest" role="tab" aria-controls="panel-guest" tabIndex={pathMode === "guest" ? 0 : -1} aria-selected={pathMode === "guest"} onKeyDown={handlePathTabKeyDown} onClick={() => { setPathMode("guest"); setError(""); }}>I&apos;m a guest</button>
          </div>

          {pathMode === "guest" ? (
            <div role="tabpanel" id="panel-guest" aria-labelledby="tab-guest" className="vc-panel">
              <h2>Join your episode</h2>
              <p>Paste the invite link or ID your host sent you. No account — just pick a display name.</p>
              <form onSubmit={handleGuestSubmit} noValidate>
                <div className="vc-field">
                  <label htmlFor="guest-invite-input">Invite link or ID</label>
                  <input type="text" id="guest-invite-input" value={guestInviteInput} aria-invalid={Boolean(guestError)} aria-describedby={guestError ? "guest-form-error" : undefined} onChange={(e) => setGuestInviteInput(e.target.value)} placeholder="Paste invite link or ID (e.g. room-8f3k2)" />
                </div>
                <div className="vc-field">
                  <label htmlFor="guest-display-name">Display name</label>
                  <input type="text" id="guest-display-name" value={guestName} aria-invalid={Boolean(guestError)} aria-describedby={guestError ? "guest-form-error" : undefined} onChange={(e) => setGuestName(e.target.value)} placeholder="Your display name" />
                </div>
                {guestError && <div id="guest-form-error" role="alert" className="vc-error">{guestError}</div>}
                <button type="submit" className="vc-btn vc-btn-solid vc-btn-lg vc-submit" disabled={isGuestJoining}>{isGuestJoining ? "Validating invite..." : "Join studio"}</button>
                <p style={{ marginTop: 12 }}>No invite link? Ask your host to resend it — Join by ID is for hosts returning to a room.</p>
              </form>
            </div>
          ) : (
            <div role="tabpanel" id="panel-host" aria-labelledby="tab-host" className="vc-panel">
              {isRestoring && !isLoggedIn ? (
                <div className="vc-skeleton" aria-hidden="true"><span /><span /><span /></div>
              ) : !isLoggedIn ? (
                <div>
                  <h2>Welcome to VartaCast</h2>
                  <p>Sign in with Google to create a studio and start recording.</p>
                  <button type="button" className="vc-btn vc-btn-solid vc-btn-lg vc-submit" onClick={() => triggerSignedOutGooglePrompt(true)} disabled={isLoggingIn}>
                    {isLoggingIn ? "Signing you in…" : "Continue with Google"}
                  </button>
                  {authError && <div id="auth-error" role="alert" className="vc-error" style={{ marginTop: 12 }}>{authError}</div>}
                  <p style={{ marginTop: 12, textAlign: "center" }}>Google sign-in for hosts · Up to 10 people per studio · No account needed for guests.</p>
                </div>
              ) : (
                <div>
                  <h2>Start a Recording Session</h2>
                  <div className="vc-subtabs" role="tablist" aria-label="Session mode">
                    <button ref={newStudioTabRef} type="button" id="tab-new-studio" role="tab" aria-selected={isCreating} aria-controls="panel-new-studio" tabIndex={isCreating ? 0 : -1} onKeyDown={handleHostSubTabKeyDown} onClick={() => { setIsCreating(true); setError(""); }}>New Studio</button>
                    <button ref={joinByIdTabRef} type="button" id="tab-join-host" role="tab" aria-selected={!isCreating} aria-controls="panel-join-host" tabIndex={!isCreating ? 0 : -1} onKeyDown={handleHostSubTabKeyDown} onClick={() => { setIsCreating(false); setError(""); }}>Join by ID (host)</button>
                  </div>
                  <div role="tabpanel" id={isCreating ? "panel-new-studio" : "panel-join-host"} aria-labelledby={isCreating ? "tab-new-studio" : "tab-join-host"}>
                    <p id="studio-tab-helper">{isCreating ? "New room, new link to share." : "Paste the ID from your invite, e.g. room-8f3k2."}</p>
                    <form onSubmit={handleSubmit} noValidate>
                      {!isCreating && (
                        <div className="vc-field">
                          <label htmlFor="roomId">Studio ID</label>
                          <input type="text" id="roomId" aria-invalid={Boolean(error)} aria-describedby={error ? "studio-tab-helper host-form-error" : "studio-tab-helper"} value={roomId} onChange={(e) => setRoomId(e.target.value)} placeholder="e.g. room-8f3k2" required />
                        </div>
                      )}
                      {error && <div id="host-form-error" role="alert" className="vc-error">{error}</div>}
                      <button type="submit" className="vc-btn vc-btn-solid vc-btn-lg vc-submit" disabled={isLoading}>{isLoading ? "Connecting..." : isCreating ? "Create room" : "Join studio"}</button>
                      <p style={{ marginTop: 12, textAlign: "center" }}>Up to 10 people per studio · No account needed for guests.</p>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
          </div>
        </div>
      )}
    </div>
  );
}
