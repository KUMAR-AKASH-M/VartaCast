// Session + authenticated API helpers (real auth, Phase 3).
//
// The session is the JWT the server issues at POST /api/auth/google
// after verifying the Google ID token. It lives in localStorage under
// "vartacast_session" as { token, user: { id, name, email, picture } }.
// The Google user id (id) is the stable identity: it is what the
// server stores as Recording.userId and Room participant userId.
//
// Two ways to call the API:
// - apiFetch(path, options): fetch with an Authorization: Bearer header.
//   Use for every fetch() to a protected route.
// - authUrl(path): the same path with ?token=<session> appended. Use for
//   <video src> and <a href> elements, which cannot send headers — the
//   server accepts a query token on GET requests only. Treat such a URL
//   like a password: anyone holding it can use the session until it
//   expires (7 days).

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

const SESSION_KEY = 'vartacast_session';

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

export function authUrl(path) {
  const token = getSessionToken();
  if (!token) return `${API_URL}${path}`;
  const sep = path.includes('?') ? '&' : '?';
  return `${API_URL}${path}${sep}token=${encodeURIComponent(token)}`;
}
