// Session + authenticated API helpers (real auth, Phase 3).
//
// The session is the JWT the server issues at POST /api/auth/google
// after verifying the Google ID token. It lives in localStorage under
// "vartacast_session" as { token, user: { id, name, email, picture } }.
// The Google user id (id) is the stable identity: it is what the
// server stores as Recording.userId and Room participant userId.
//
// Two ways to call protected routes:
// - apiFetch(path, options): fetch with an Authorization: Bearer header.
//   Use for every fetch() to a protected route.
// - mintMediaToken(recordingId) + mediaUrl(path, mediaToken): mints a
//   short-lived (15m) scoped token for <video src> and <a href> elements.
//   7-day session JWTs are never placed in URL query strings.

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

const SESSION_KEY = 'vartacast_session';
const mediaTokenCache = new Map();
const MEDIA_TOKEN_CACHE_MS = 5 * 60 * 1000;

function readSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session || typeof session.token !== 'string' || !session.user) return null;
    return session;
  } catch (err) {
    return null;
  }
}

export function getSession() {
  return readSession();
}

export function getSessionToken() {
  return readSession()?.token || null;
}

export function getSessionUser() {
  return readSession()?.user || null;
}

export function saveSession(session) {
  if (typeof window === 'undefined') return;
  mediaTokenCache.clear();
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  // The header profile lives in the root layout and does not remount on
  // navigation — tell it the session changed.
  window.dispatchEvent(new Event('vartacast-session-changed'));
  // Keep the room page's userName fallback in sync (it reads this key).
  if (session?.user?.name) {
    localStorage.setItem('userName', session.user.name);
  }
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  mediaTokenCache.clear();
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('userName');
  window.dispatchEvent(new Event('vartacast-session-changed'));
}

export async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (response.status === 401) {
    // The session is dead (expired or revoked) — drop it so the next
    // visit shows the sign-in screen instead of retrying forever.
    clearSession();
  }
  return response;
}

export async function mintMediaToken(recordingId) {
  if (!recordingId) return null;
  const cached = mediaTokenCache.get(recordingId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }
  const response = await apiFetch(`/api/recordings/${encodeURIComponent(recordingId)}/media-token`, {
    method: 'POST'
  });
  if (!response.ok) return null;
  const data = await response.json().catch(() => ({}));
  if (!data?.mediaToken) return null;
  mediaTokenCache.set(recordingId, {
    token: data.mediaToken,
    expiresAt: Date.now() + MEDIA_TOKEN_CACHE_MS
  });
  return data.mediaToken;
}

export function mediaUrl(path, mediaToken) {
  if (!mediaToken) return null;
  const sep = path.includes('?') ? '&' : '?';
  return `${API_URL}${path}${sep}mediaToken=${encodeURIComponent(mediaToken)}`;
}
