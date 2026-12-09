// Global process-level error handlers (S-B1)
process.on('uncaughtException', (err) => {
  console.error('CRITICAL: Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('CRITICAL: Unhandled Rejection at:', promise, 'reason:', reason);
});

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { execFile, execSync } = require('child_process');
const util = require('util');
const crypto = require('crypto');
const execFilePromise = util.promisify(execFile);
require('dotenv').config();

// Import models
const Room = require('./models/Room');
const Recording = require('./models/Recording');
const User = require('./models/User');
const RevokedToken = require('./models/RevokedToken');
const { generateTranscript, generateShowNotes } = require('./utils/transcribe');
const { mergeChunks, composeRoom } = require('./utils/compose');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  },
  pingTimeout: 30000,
  pingInterval: 25000,
  transports: ['websocket', 'polling']
});

app.use(cors());
app.use(express.json());

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Path sanitization helpers (S-B6)
function sanitizeId(id) {
  if (typeof id !== 'string') return '';
  return id.replace(/[^a-zA-Z0-9_-]/g, '');
}

function sanitizeFileName(name) {
  if (typeof name !== 'string') return '';
  return path.basename(name).replace(/[^a-zA-Z0-9_.-]/g, '');
}

function isSafePath(baseDir, targetPath) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep) || resolvedTarget === resolvedBase;
}

// Unified helper for merged file path (S-B4, S-B6)
function getMergedFilePath(roomId, recordingId) {
  const safeRoomId = sanitizeId(roomId) || 'default';
  const safeRecordingId = sanitizeId(recordingId);
  const roomDir = path.join(uploadsDir, safeRoomId);
  if (!fs.existsSync(roomDir)) {
    fs.mkdirSync(roomDir, { recursive: true });
  }
  const mergedPath = path.join(roomDir, `${safeRecordingId}_merged.webm`);
  if (!isSafePath(uploadsDir, mergedPath)) {
    throw new Error('Invalid path traversal detected');
  }
  return mergedPath;
}

// Audio-only MP3 mixdown path (item 15). Lives next to the merged file:
// uploads/<roomId>/<recordingId>_audio.mp3. Same sanitisation + safety
// check as getMergedFilePath (S-B6). It is deliberately a different file
// from the <id>_merged.mp3 that extractAudio() (transcribe.js) writes —
// that one is a temp file generateTranscript() deletes after Whisper, so
// it can never be a durable download cache.
function getAudioMixdownPath(roomId, recordingId) {
  const safeRoomId = sanitizeId(roomId) || 'default';
  const safeRecordingId = sanitizeId(recordingId);
  const roomDir = path.join(uploadsDir, safeRoomId);
  if (!fs.existsSync(roomDir)) {
    fs.mkdirSync(roomDir, { recursive: true });
  }
  const mixdownPath = path.join(roomDir, `${safeRecordingId}_audio.mp3`);
  if (!isSafePath(uploadsDir, mixdownPath)) {
    throw new Error('Invalid path traversal detected');
  }
  return mixdownPath;
}

// Mixed WAV master path: uploads/<roomId>/<recordingId>_audio.wav
function getAudioWavPath(roomId, recordingId) {
  const safeRoomId = sanitizeId(roomId) || 'default';
  const safeRecordingId = sanitizeId(recordingId);
  const roomDir = path.join(uploadsDir, safeRoomId);
  if (!fs.existsSync(roomDir)) {
    fs.mkdirSync(roomDir, { recursive: true });
  }
  const wavPath = path.join(roomDir, `${safeRecordingId}_audio.wav`);
  if (!isSafePath(uploadsDir, wavPath)) {
    throw new Error('Invalid path traversal detected');
  }
  return wavPath;
}

// Real auth (Phase 3): Google sign-in. The old optionalAuthGuard
// (API_SECRET shared-secret gate) is RETIRED — user identity now comes
// from a Google ID token verified server-side, and the session is a
// short-lived JWT. google-auth-library and jsonwebtoken are loaded
// lazily so the server still starts when they (or the env vars) are
// missing; the auth endpoint then fails cleanly with 503 instead of
// crashing the process.
let _googleClient = null;
let _googleClientFailed = false;

function getGoogleClient() {
  if (_googleClient) return _googleClient;
  if (_googleClientFailed) return null;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  let OAuth2Client;
  try {
    ({ OAuth2Client } = require('google-auth-library'));
  } catch (err) {
    console.error('google-auth-library is not installed; Google sign-in is unavailable:', err.message);
    _googleClientFailed = true;
    return null;
  }
  _googleClient = new OAuth2Client(clientId);
  return _googleClient;
}

function getJwtLib() {
  try {
    return require('jsonwebtoken');
  } catch (err) {
    console.error('jsonwebtoken is not installed; sessions cannot be issued:', err.message);
    return null;
  }
}

function authNotConfigured(res) {
  return res.status(503).json({
    success: false,
    message: 'Google sign-in is not configured on this server (GOOGLE_CLIENT_ID / JWT_SECRET missing). See GOOGLE-SETUP.md.'
  });
}

// Verify a Google ID token and return the verified profile
// ({ id, email, name, picture }) or throw. The audience check ties the
// token to this app's OAuth client id.
async function verifyGoogleIdToken(idToken) {
  const client = getGoogleClient();
  if (!client) {
    throw new Error('Google sign-in is not configured');
  }
  const ticket = await client.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.sub) {
    throw new Error('Invalid Google ID token');
  }
  return {
    id: payload.sub,
    email: payload.email || '',
    name: payload.name || payload.email || 'Anonymous',
    picture: payload.picture || ''
  };
}

async function verifyGoogleAccessToken(accessToken) {
  const client = getGoogleClient();
  if (!client) {
    throw new Error('Google sign-in is not configured');
  }
  const tokenInfo = await client.getTokenInfo(accessToken);
  if (!tokenInfo || !tokenInfo.sub || tokenInfo.aud !== process.env.GOOGLE_CLIENT_ID) {
    throw new Error('Invalid Google access token');
  }
  const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!userinfoRes.ok) {
    throw new Error('Failed to fetch Google user profile');
  }
  const payload = await userinfoRes.json();
  if (!payload || payload.sub !== tokenInfo.sub) {
    throw new Error('Google profile subject mismatch');
  }
  return {
    id: payload.sub,
    email: payload.email || tokenInfo.email || '',
    name: payload.name || payload.email || tokenInfo.email || 'Anonymous',
    picture: payload.picture || ''
  };
}

// Share links and guest invite links expire SHARE_LINK_TTL_DAYS after minting
// (7 days, matching the session JWT). One constant controls both lifetimes.
const SHARE_LINK_TTL_DAYS = 7;
const SESSION_TTL = `${SHARE_LINK_TTL_DAYS}d`;

function signSessionToken(user) {
  const jwt = getJwtLib();
  const secret = process.env.JWT_SECRET;
  if (!jwt || !secret) {
    throw new Error('Session signing is not configured (JWT_SECRET missing)');
  }
  return jwt.sign(
    { sub: user.googleId, name: user.name, email: user.email, picture: user.picture || '' },
    secret,
    { expiresIn: SESSION_TTL }
  );
}

function verifySessionToken(token) {
  const jwt = getJwtLib();
  const secret = process.env.JWT_SECRET;
  if (!jwt || !secret || typeof token !== 'string' || !token) {
    throw new Error('Invalid session');
  }
  const decoded = jwt.verify(token, secret);
  if (!decoded || !decoded.sub || decoded.type) {
    throw new Error('Invalid session');
  }
  const expiresAt = typeof decoded.exp === 'number'
    ? new Date(decoded.exp * 1000)
    : new Date(Date.now() + SHARE_LINK_TTL_DAYS * 24 * 60 * 60 * 1000);
  return {
    id: decoded.sub,
    name: decoded.name || 'Anonymous',
    email: decoded.email || '',
    picture: decoded.picture || '',
    expiresAt
  };
}

async function isTokenRevoked(token) {
  if (typeof token !== 'string' || !token) return false;
  const hit = await RevokedToken.exists({ token });
  return Boolean(hit);
}

function normalizeGuestName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 50);
}

function signGuestInviteToken(roomId, inviteId, ttlSeconds = SHARE_LINK_TTL_DAYS * 24 * 60 * 60) {
  const jwt = getJwtLib();
  const secret = process.env.JWT_SECRET;
  if (!jwt || !secret) {
    throw new Error('Invite signing is not configured (JWT_SECRET missing)');
  }
  const safeTtl = Math.max(1, Math.floor(ttlSeconds));
  const expiresAt = new Date(Date.now() + safeTtl * 1000);
  const token = jwt.sign(
    { type: 'guest-invite', roomId, jti: inviteId },
    secret,
    { expiresIn: safeTtl }
  );
  return { token, expiresAt };
}

async function verifyGuestInviteAccess(token, expectedRoomId) {
  if (typeof token !== 'string' || !token) {
    return { ok: false, status: 401, message: 'A guest invite link is required to join without signing in.' };
  }
  const jwt = getJwtLib();
  const secret = process.env.JWT_SECRET;
  if (!jwt || !secret) {
    return { ok: false, status: 503, message: 'Guest invites are not configured on the server.' };
  }
  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') {
      return { ok: false, status: 401, message: 'This guest invite link has expired.' };
    }
    return { ok: false, status: 401, message: 'This guest invite link is invalid or has been tampered with.' };
  }
  if (!decoded || decoded.type !== 'guest-invite' || !decoded.roomId || !decoded.jti) {
    return { ok: false, status: 401, message: 'This guest invite link is invalid.' };
  }
  if (expectedRoomId && decoded.roomId !== expectedRoomId) {
    return { ok: false, status: 403, message: 'This guest invite link is for a different studio.' };
  }
  const room = await Room.findOne({ roomId: decoded.roomId });
  if (!room || !room.active) {
    return { ok: false, status: 404, message: 'This studio has ended or is no longer active.' };
  }
  const isRoomExpired = new Date(room.createdAt).getTime() + (24 * 60 * 60 * 1000) < Date.now();
  if (isRoomExpired) {
    return { ok: false, status: 410, message: 'This studio has expired.' };
  }
  if (!room.guestInviteId || room.guestInviteId !== decoded.jti) {
    return { ok: false, status: 401, message: 'This guest invite link has been revoked.' };
  }
  if (room.guestInviteExpiresAt && new Date(room.guestInviteExpiresAt).getTime() <= Date.now()) {
    return { ok: false, status: 401, message: 'This guest invite link has expired.' };
  }
  return { ok: true, room, decoded };
}

function isRoomHostUser(room, userId) {
  if (!room || !userId) return false;
  if (room.hostUserId && room.hostUserId === userId) return true;
  const hostParticipant = room.participants.find(p => p.socketId === room.hostId);
  return Boolean(hostParticipant && !hostParticipant.isGuest && hostParticipant.userId === userId);
}

// Session auth for protected API routes. Accepts a Bearer token on any
// method; for GET requests (only) it also accepts ?token=, because
// <video> and <a download> elements cannot send an Authorization
// header. The token is a 7-day JWT — treat a URL carrying it like a
// password: anyone holding it can use the session until it expires.
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  let token = header && header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token && req.method === 'GET' && typeof req.query?.token === 'string') {
    token = req.query.token;
  }
  if (!token) {
    return res.status(401).json({ success: false, message: 'Sign in required' });
  }
  let user;
  try {
    user = verifySessionToken(token);
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session — sign in again' });
  }
  try {
    if (await isTokenRevoked(token)) {
      return res.status(401).json({ success: false, message: 'Session has been revoked — sign in again' });
    }
  } catch (err) {
    console.error('Error checking revoked token:', err);
    return res.status(500).json({ success: false, message: 'Failed to validate session' });
  }
  req.user = { id: user.id, name: user.name, email: user.email, picture: user.picture };
  req.authToken = token;
  req.authExpiresAt = user.expiresAt;
  next();
}

// POST /api/auth/google — exchange a Google ID token for a session.
// Public. Upserts the user by Google id and returns { token, user }.
async function handleGoogleAuth(req, res) {
  try {
    const { idToken, accessToken } = req.body || {};
    if ((!idToken || typeof idToken !== 'string') && (!accessToken || typeof accessToken !== 'string')) {
      return res.status(400).json({ success: false, message: 'Google token is required' });
    }
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.JWT_SECRET) {
      return authNotConfigured(res);
    }
    // Also 503 (not 401) when the Google client cannot be built — the
    // library is missing or the client id is unusable. A bad token is a
    // 401; a server that cannot verify at all is a 503.
    if (!getGoogleClient()) {
      return authNotConfigured(res);
    }
    let profile;
    try {
      profile = idToken
        ? await verifyGoogleIdToken(idToken)
        : await verifyGoogleAccessToken(accessToken);
    } catch (err) {
      console.error('Google token verification failed:', err.message);
      return res.status(401).json({ success: false, message: 'Google sign-in failed — invalid token' });
    }
    const user = await User.findOneAndUpdate(
      { googleId: profile.id },
      { $set: { email: profile.email, name: profile.name, picture: profile.picture, lastLoginAt: new Date() } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    let token;
    try {
      token = signSessionToken(user);
    } catch (err) {
      return authNotConfigured(res);
    }
    return res.json({
      success: true,
      token,
      user: { id: user.googleId, name: user.name, email: user.email, picture: user.picture || '' }
    });
  } catch (err) {
    console.error('Error in Google auth handler:', err);
    return res.status(500).json({ success: false, message: 'Sign-in failed' });
  }
}

// GET /api/auth/me — return the signed-in user (lets the client
// validate a stored session on load). Protected.
function handleAuthMe(req, res) {
  return res.json({ success: true, user: req.user });
}

app.post('/api/auth/google', handleGoogleAuth);
app.get('/api/auth/me', requireAuth, handleAuthMe);

// POST /api/auth/logout — revoke the caller's current JWT immediately.
app.post('/api/auth/logout', requireAuth, async (req, res) => {
  try {
    await RevokedToken.updateOne(
      { token: req.authToken },
      { $set: { expiresAt: req.authExpiresAt || new Date(Date.now() + SHARE_LINK_TTL_DAYS * 24 * 60 * 60 * 1000), revokedAt: new Date() } },
      { upsert: true }
    );
    return res.status(200).json({ success: true, message: 'Logged out' });
  } catch (err) {
    console.error('Error logging out:', err);
    return res.status(500).json({ success: false, message: 'Failed to log out' });
  }
});

// Public guest invite validation (used before entering the lobby without a Google session)
app.get('/api/guest-invite/validate', async (req, res) => {
  try {
    const roomId = typeof req.query?.roomId === 'string' ? req.query.roomId.trim() : '';
    const token = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
    if (!roomId || !token) {
      return res.status(400).json({ valid: false, message: 'Room ID and invite token are required.' });
    }
    const access = await verifyGuestInviteAccess(token, roomId);
    if (!access.ok) {
      return res.status(access.status).json({ valid: false, message: access.message });
    }
    return res.json({
      valid: true,
      roomId: access.room.roomId,
      title: access.room.title || '',
      expiresAt: access.room.guestInviteExpiresAt || null
    });
  } catch (err) {
    console.error('Error validating guest invite:', err);
    return res.status(500).json({ valid: false, message: 'Failed to validate guest invite link.' });
  }
});

// Every /api/recordings and /api/room route now requires a signed-in
// Google user. /api/shared stays public (share links are the public
// access path) and /api/health stays public.
app.use('/api/recordings', requireAuth);
app.use('/api/room', requireAuth);

// Configure multer storage with path sanitization (S-B6)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const safeRoomId = sanitizeId(req.body?.roomId) || 'default';
    const uploadDir = path.join(uploadsDir, safeRoomId);
    
    if (!isSafePath(uploadsDir, uploadDir)) {
      return cb(new Error('Invalid destination directory'));
    }
    
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const original = file.originalname ? sanitizeFileName(file.originalname) : '';
    const fileName = original || `${Date.now()}-${Math.random().toString(36).substring(2, 15)}.webm`;
    cb(null, fileName);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50 MB file size limit
});

// Basic API routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Shared activeRooms Map at module level
const activeRooms = new Map();
const roomAutoRecordingActive = new Set();

function sanitizeRoomSettingsInput(rawSettings, existingSettings = {}) {
  const base = {
    maxParticipants: Number.isFinite(existingSettings?.maxParticipants) ? existingSettings.maxParticipants : 10,
    autoRecording: Boolean(existingSettings?.autoRecording),
    allowGuestRecording: existingSettings?.allowGuestRecording !== undefined ? Boolean(existingSettings.allowGuestRecording) : true,
    hostOnlyChat: Boolean(existingSettings?.hostOnlyChat)
  };
  if (!rawSettings || typeof rawSettings !== 'object') {
    return base;
  }
  if (rawSettings.maxParticipants !== undefined) {
    const parsedMax = Number(rawSettings.maxParticipants);
    if (Number.isFinite(parsedMax)) {
      base.maxParticipants = Math.max(1, Math.min(10, Math.floor(parsedMax)));
    }
  }
  if (typeof rawSettings.autoRecording === 'boolean') {
    base.autoRecording = rawSettings.autoRecording;
  }
  if (typeof rawSettings.allowGuestRecording === 'boolean') {
    base.allowGuestRecording = rawSettings.allowGuestRecording;
  }
  if (typeof rawSettings.hostOnlyChat === 'boolean') {
    base.hostOnlyChat = rawSettings.hostOnlyChat;
  }
  return base;
}

// Reject connections at the Socket.IO handshake if they supply an invalid or revoked JWT.
// Connections without a token remain allowed so invite-link guests can join with inviteToken.
io.use(async (socket, next) => {
  try {
    const headerAuth = socket.handshake?.headers?.authorization;
    const bearer = typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')
      ? headerAuth.slice(7).trim()
      : null;
    const handshakeToken =
      (typeof socket.handshake?.auth?.token === 'string' && socket.handshake.auth.token.trim()) ||
      (typeof socket.handshake?.query?.token === 'string' && socket.handshake.query.token.trim()) ||
      bearer ||
      null;

    if (!handshakeToken) {
      return next();
    }

    let user;
    try {
      user = verifySessionToken(handshakeToken);
    } catch (err) {
      return next(new Error('Invalid or expired session'));
    }

    if (await isTokenRevoked(handshakeToken)) {
      return next(new Error('Session has been revoked'));
    }

    socket.data.user = { id: user.id, name: user.name, email: user.email, picture: user.picture };
    socket.data.authToken = handshakeToken;
    return next();
  } catch (err) {
    return next(new Error('Authentication check failed'));
  }
});

// WebSocket Handling with payload guards and try/catch in every handler (S-B1)
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Authenticate either a signed-in Google user OR a signed guest invite
  // (only for an existing active room, requiring a display name).
  async function authenticateSocketRoomJoin(payload) {
    const { roomId, token, inviteToken, userName: claimedName } = payload;

    let authedUser = null;
    let tokenExplicitlyRejected = false;
    const effectiveToken = token || socket.data.authToken || null;
    if (effectiveToken) {
      try {
        const verified = verifySessionToken(effectiveToken);
        if (await isTokenRevoked(effectiveToken)) {
          tokenExplicitlyRejected = true;
          authedUser = null;
        } else {
          authedUser = verified;
        }
      } catch (err) {
        if (token) tokenExplicitlyRejected = true;
        authedUser = null;
      }
    }
    if (authedUser) {
      return {
        ok: true,
        isGuest: false,
        userId: authedUser.id,
        userName: authedUser.name,
        user: authedUser
      };
    }

    if (tokenExplicitlyRejected && !inviteToken) {
      return { ok: false, message: 'Session is invalid or has been logged out. Please sign in again.' };
    }

    if (inviteToken) {
      const access = await verifyGuestInviteAccess(inviteToken, roomId);
      if (!access.ok) {
        return { ok: false, message: access.message };
      }
      const guestName = normalizeGuestName(claimedName);
      if (!guestName) {
        return { ok: false, message: 'Please enter a display name to join as a guest.' };
      }
      return {
        ok: true,
        isGuest: true,
        userId: null,
        userName: guestName,
        user: null
      };
    }

    return { ok: false, message: 'Sign in with Google or open a valid guest invite link to join a studio.' };
  }

  function isSocketSignalAuthorized(senderSocket, targetSocketId) {
    const senderRoom = activeRooms.get(senderSocket.id);
    if (!senderRoom || !senderSocket.rooms.has(senderRoom.roomId)) {
      return { authorized: false, reason: 'sender-not-joined' };
    }
    const targetRoom = activeRooms.get(targetSocketId);
    if (!targetRoom || targetRoom.roomId !== senderRoom.roomId) {
      return { authorized: false, reason: 'target-not-in-room' };
    }
    return { authorized: true };
  }

  // Join a room
  socket.on('join-room', async (payload) => {
    try {
      if (!payload || typeof payload !== 'object') {
        socket.emit('room-error', { message: 'Invalid payload' });
        return;
      }
      const { roomId, deviceId } = payload;
      if (!roomId) {
        socket.emit('room-error', { message: 'Room ID is required' });
        return;
      }

      // Verify identity BEFORE socket.join(roomId): either a Google session
      // JWT or a signed, unrevoked guest invite token for this room.
      const auth = await authenticateSocketRoomJoin(payload);
      if (!auth.ok) {
        socket.emit('room-error', { message: auth.message });
        return;
      }
      const { isGuest, userName, userId } = auth;
      socket.data.user = auth.user;
      socket.data.isGuest = isGuest;

      let room = await Room.findOne({ roomId });
      if (isGuest && !room) {
        socket.emit('room-error', { message: 'This studio is not active or the invite has expired.' });
        return;
      }

      const checkRoomBeforeJoin = (targetRoom) => {
        const isExpired = new Date(targetRoom.createdAt).getTime() + (24 * 60 * 60 * 1000) < Date.now();
        if (isExpired || !targetRoom.active) {
          return { ok: false, message: 'This room has expired' };
        }
        const alreadyListed = targetRoom.participants.some(p => p.socketId === socket.id);
        const cap = Math.max(1, Math.min(10, Number(targetRoom.settings?.maxParticipants) || 10));
        if (!alreadyListed && targetRoom.participants.length >= cap) {
          return { ok: false, message: `Room is full (maximum ${cap} participants allowed)` };
        }
        return { ok: true };
      };

      if (room) {
        const gate = checkRoomBeforeJoin(room);
        if (!gate.ok) {
          socket.emit('room-error', { message: gate.message });
          return;
        }
      }

      let isHost = false;
      let created = false;
      let prevParticipantCount = room ? room.participants.length : 0;

      if (!room) {
        const initialSettings = sanitizeRoomSettingsInput(payload.settings);
        // Atomic create-or-get: two concurrent join-room emits (a client
        // double-join, or a retry) must not both try to insert the same
        // roomId — the second insert used to die with E11000 and the
        // creator got a room-error.
        room = await Room.findOneAndUpdate(
          { roomId },
          { $setOnInsert: {
            roomId,
            hostId: socket.id,
            hostUserId: userId,
            hostDeviceId: deviceId,
            settings: initialSettings,
            participants: [{
              socketId: socket.id,
              name: userName,
              userId,
              isGuest: false,
              deviceId
            }]
          } },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        // We created it only if our socket is already its participant.
        // A racing emit from another socket finds a room whose participants
        // don't include us, and joins it as an existing room below.
        created = room.participants.some(p => p.socketId === socket.id);
        if (created) {
          isHost = true;
          prevParticipantCount = 0;
        } else {
          prevParticipantCount = room.participants.length;
        }
      }

      if (!created) {
        const gate = checkRoomBeforeJoin(room);
        if (!gate.ok) {
          socket.emit('room-error', { message: gate.message });
          return;
        }

        // Check if this is the signed-in host reconnecting (guests never become host)
        if (!isGuest && ((deviceId && deviceId === room.hostDeviceId) || (userId && room.hostUserId === userId))) {
          console.log(`Host ${userName} reconnected with device ID ${deviceId}`);
          room.hostId = socket.id; // Update the host socket ID
          if (userId && !room.hostUserId) room.hostUserId = userId;
          isHost = true;
        }

        // Add participant to existing room — skip if a duplicate join-room
        // emit already listed this socket, so the room stays idempotent.
        if (!room.participants.some(p => p.socketId === socket.id)) {
          room.participants.push({
            socketId: socket.id,
            name: userName,
            userId,
            isGuest,
            deviceId
          });
        }
      }

      await room.save();

      // Join socket room only AFTER passing expiry, active, and maxParticipants checks
      socket.join(roomId);
      console.log(`${userName}${isGuest ? ' [guest]' : ''} (${socket.id}) joined room ${roomId}`);
      activeRooms.set(socket.id, { roomId, userName, userId, isGuest, deviceId });

      const becameFirstParticipant = (created || prevParticipantCount === 0) && room.participants.length === 1;
      const canTriggerAutoRecording =
        Boolean(room.settings?.autoRecording) &&
        becameFirstParticipant &&
        (isHost || room.settings?.allowGuestRecording !== false) &&
        !roomAutoRecordingActive.has(roomId);

      if (canTriggerAutoRecording) {
        roomAutoRecordingActive.add(roomId);
      }

      // Notify other participants that someone joined
      socket.to(roomId).emit('user-joined', { 
        id: socket.id,
        name: userName,
        isGuest
      });
      
      // Send list of current participants to the new user
      socket.emit('room-info', {
        participants: room.participants.map(p => ({ 
          id: p.socketId,
          name: p.name,
          userId: p.userId || null,
          isGuest: !!p.isGuest,
          isMuted: p.isMuted,
          isVideoOff: p.isVideoOff
        })),
        title: room.title || '',
        isHost,
        isGuest,
        hasGuestInvite: isHost ? Boolean(room.guestInviteId) : false,
        settings: room.settings,
        hostId: room.hostId,
        isRecording: roomAutoRecordingActive.has(roomId)
      });

      if (canTriggerAutoRecording) {
        socket.emit('host-command', {
          command: 'start-recording',
          auto: true,
          message: 'Auto-recording started automatically'
        });
        io.to(roomId).emit('recording-started', {
          roomId,
          auto: true,
          startedBy: socket.id
        });
      }
    } catch (err) {
      console.error('Error in join-room handler:', err);
      socket.emit('room-error', { message: 'Error joining room' });
    }
  });

  // Keep-alive ping handler
  socket.on('ping', (payload) => {
    try {
      socket.emit('pong');
    } catch (err) {
      console.error('Error in ping handler:', err);
    }
  });

  // WebRTC signaling: offer (only relayed between sockets that joined the same room)
  socket.on('offer', (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { offer, target } = payload;
      if (!offer || !target) return;
      const authCheck = isSocketSignalAuthorized(socket, target);
      if (!authCheck.authorized) {
        if (authCheck.reason === 'sender-not-joined') {
          socket.emit('room-error', { message: 'Join the room before sending signaling messages' });
        }
        return;
      }
      console.log(`Relaying offer from ${socket.id} to ${target}`);
      io.to(target).emit('offer', { offer, sender: socket.id });
    } catch (err) {
      console.error('Error in offer handler:', err);
    }
  });

  // WebRTC signaling: answer (only relayed between sockets that joined the same room)
  socket.on('answer', (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { answer, target } = payload;
      if (!answer || !target) return;
      const authCheck = isSocketSignalAuthorized(socket, target);
      if (!authCheck.authorized) {
        if (authCheck.reason === 'sender-not-joined') {
          socket.emit('room-error', { message: 'Join the room before sending signaling messages' });
        }
        return;
      }
      console.log(`Relaying answer from ${socket.id} to ${target}`);
      io.to(target).emit('answer', { answer, sender: socket.id });
    } catch (err) {
      console.error('Error in answer handler:', err);
    }
  });

  // WebRTC signaling: ice-candidate (only relayed between sockets that joined the same room)
  socket.on('ice-candidate', (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { candidate, target } = payload;
      if (!candidate || !target) return;
      const authCheck = isSocketSignalAuthorized(socket, target);
      if (!authCheck.authorized) {
        if (authCheck.reason === 'sender-not-joined') {
          socket.emit('room-error', { message: 'Join the room before sending signaling messages' });
        }
        return;
      }
      io.to(target).emit('ice-candidate', { 
        candidate,
        sender: socket.id 
      });
    } catch (err) {
      console.error('Error in ice-candidate handler:', err);
    }
  });

  // Handle reconnection attempt
  socket.on('reconnect-attempt', async (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { roomId } = payload;
      if (!roomId) return;

      // Same gate as join-room: verify Google session or guest invite before joining.
      const auth = await authenticateSocketRoomJoin(payload);
      if (!auth.ok) return;
      const { isGuest, userName, userId } = auth;
      socket.data.user = auth.user;
      socket.data.isGuest = isGuest;

      let room = await Room.findOne({ roomId });
      if (!room) return;

      const isExpired = new Date(room.createdAt).getTime() + (24 * 60 * 60 * 1000) < Date.now();
      if (isExpired || !room.active) {
        socket.emit('room-error', { message: 'This room has expired' });
        return;
      }

      const alreadyListed = room.participants.some(p => p.socketId === socket.id);
      const cap = Math.max(1, Math.min(10, Number(room.settings?.maxParticipants) || 10));
      if (!alreadyListed && room.participants.length >= cap) {
        socket.emit('room-error', { message: `Room is full (maximum ${cap} participants allowed)` });
        return;
      }

      socket.join(roomId);
      console.log(`${userName}${isGuest ? ' [guest]' : ''} (${socket.id}) reconnected to room ${roomId}`);
      
      activeRooms.set(socket.id, { roomId, userName, userId, isGuest });
      
      const participantIndex = room.participants.findIndex(
        p => p.socketId === socket.id
      );
      
      if (participantIndex >= 0) {
        room.participants[participantIndex].joinedAt = new Date();
      } else {
        room.participants.push({ 
          socketId: socket.id, 
          name: userName,
          userId,
          isGuest,
          joinedAt: new Date()
        });
      }
      
      await room.save();
      
      socket.to(roomId).emit('user-joined', { 
        id: socket.id,
        name: userName,
        isGuest
      });
      
      socket.emit('room-info', {
        participants: room.participants.map(p => ({
          id: p.socketId,
          name: p.name,
          userId: p.userId || null,
          isGuest: !!p.isGuest
        }))
      });
    } catch (err) {
      console.error('Error in reconnect-attempt handler:', err);
    }
  });

  // Shared participant-removal helper for explicit leave-room and disconnect
  async function removeSocketFromRooms(socket, targetRoomId = null) {
    activeRooms.delete(socket.id);

    const query = targetRoomId
      ? { roomId: targetRoomId, "participants.socketId": socket.id }
      : { "participants.socketId": socket.id };

    const rooms = await Room.find(query);

    for (const room of rooms) {
      const wasHost = room.hostId === socket.id;
      room.participants = room.participants.filter(
        p => p.socketId !== socket.id
      );

      if (room.participants.length === 0) {
        roomAutoRecordingActive.delete(room.roomId);
        await Room.deleteOne({ _id: room._id });
      } else {
        // Host left: hand the room to the earliest-joined signed-in participant
        // so guests never inherit host powers (S-B8 + guest invite boundaries).
        let newHost = null;
        if (wasHost) {
          newHost = room.participants.find(p => !p.isGuest) || null;
          if (newHost) {
            room.hostId = newHost.socketId;
            room.hostUserId = newHost.userId || null;
            room.hostDeviceId = newHost.deviceId;
            console.log(`Host left room ${room.roomId}, transferred to ${newHost.name} (${newHost.socketId})`);
          } else {
            room.hostId = '';
            room.hostUserId = null;
            room.hostDeviceId = null;
          }
        }
        await room.save();
        socket.to(room.roomId).emit('user-left', { id: socket.id });
        if (newHost) {
          io.to(room.roomId).emit('host-changed', {
            hostId: newHost.socketId,
            hostName: newHost.name
          });
        }
      }

      if (targetRoomId) {
        socket.leave(room.roomId);
      }
    }
  }

  // Handle explicit room leave (e.g. Leave Studio button)
  socket.on('leave-room', async (payload) => {
    try {
      const targetRoomId = payload && typeof payload === 'object' ? payload.roomId : null;
      await removeSocketFromRooms(socket, targetRoomId);
    } catch (err) {
      console.error('Error in leave-room handler:', err);
    }
  });

  // Handle disconnection
  socket.on('disconnect', async () => {
    try {
      console.log('User disconnected:', socket.id);
      await removeSocketFromRooms(socket);
    } catch (err) {
      console.error('Error in disconnect handler:', err);
    }
  });

  // Handle chat messages
  socket.on('chat-message', async (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { roomId, text, timestamp } = payload;
      if (!roomId || !text) return;
      
      const room = await Room.findOne({ roomId });
      if (!room) return;
      
      const participant = room.participants.find(p => p.socketId === socket.id);
      if (!participant) return;

      if (room.settings?.hostOnlyChat && (room.hostId !== socket.id || socket.data.isGuest)) {
        socket.emit('room-error', { message: 'Host-only chat is enabled for this room' });
        return;
      }
      
      const senderName = participant.name || 'Anonymous';
      
      io.to(roomId).emit('chat-message', {
        senderId: socket.id,
        senderName,
        text,
        timestamp: timestamp || Date.now()
      });
    } catch (err) {
      console.error('Error in chat-message handler:', err);
    }
  });
  
  // Handle host actions (mute, kick, etc.)
  socket.on('host-action', async (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { roomId, action, targetId, value } = payload;
      if (!roomId || !action) return;

      const room = await Room.findOne({ roomId });
      if (!room || room.hostId !== socket.id || socket.data.isGuest) {
        console.log(`Unauthorized host action from ${socket.id}`);
        return;
      }
      
      console.log(`Host action: ${action} on ${targetId}`);
      
      switch (action) {
        case 'kick': {
          if (!targetId) return;
          const targetSocket = io.sockets.sockets.get(targetId);
          io.to(targetId).emit('host-command', { 
            command: 'kicked',
            message: 'You have been removed from the room by the host'
          });

          room.participants = room.participants.filter(
            p => p.socketId !== targetId
          );

          await room.save();
          activeRooms.delete(targetId);

          if (targetSocket) {
            targetSocket.leave(roomId);
            setImmediate(() => {
              if (targetSocket.connected) {
                targetSocket.disconnect(true);
              }
            });
          }

          io.to(roomId).emit('participant-kicked', { id: targetId });
          break;
        }
          
        case 'mute':
          if (!targetId) return;
          {
            const muteIdx = room.participants.findIndex(p => p.socketId === targetId);
            if (muteIdx >= 0) {
              room.participants[muteIdx].isMuted = value;
              await room.save();
              
              io.to(targetId).emit('host-command', { 
                command: 'mute',
                value: value,
                message: value ? 'You have been muted by the host' : 'You have been unmuted by the host'
              });
              
              io.to(roomId).emit('participant-updated', { 
                id: targetId, 
                isMuted: value 
              });
            }
          }
          break;
          
        case 'video':
          if (!targetId) return;
          {
            const videoIdx = room.participants.findIndex(p => p.socketId === targetId);
            if (videoIdx >= 0) {
              room.participants[videoIdx].isVideoOff = value;
              await room.save();
              
              io.to(targetId).emit('host-command', { 
                command: 'video',
                value: value,
                message: value ? 'Your video has been turned off by the host' : 'Your video has been turned on by the host'
              });
              
              io.to(roomId).emit('participant-updated', { 
                id: targetId, 
                isVideoOff: value 
              });
            }
          }
          break;
          
        case 'start-recording-all':
          roomAutoRecordingActive.add(roomId);
          if (room.settings?.allowGuestRecording === false) {
            io.to(socket.id).emit('host-command', {
              command: 'start-recording',
              message: 'The host has started recording'
            });
          } else {
            io.to(roomId).emit('host-command', { 
              command: 'start-recording',
              message: 'The host has started recording for everyone'
            });
          }
          break;
          
        case 'stop-recording-all':
          roomAutoRecordingActive.delete(roomId);
          io.to(roomId).emit('host-command', { 
            command: 'stop-recording',
            message: 'The host has stopped recording for everyone'
          });
          break;
      }
    } catch (err) {
      console.error('Error in host-action handler:', err);
    }
  });

  // Guard socket-based recording start requests when allowGuestRecording is disabled
  socket.on('recording-start', async (payload) => {
    try {
      const roomId = payload && typeof payload === 'object' ? payload.roomId : activeRooms.get(socket.id)?.roomId;
      if (!roomId) return;
      const room = await Room.findOne({ roomId });
      if (!room) return;
      const isHostSocket = room.hostId === socket.id && !socket.data.isGuest;
      if (room.settings?.allowGuestRecording === false && !isHostSocket) {
        socket.emit('room-error', { message: 'Guest recording is disabled by the host in Room Settings' });
        return;
      }
      roomAutoRecordingActive.add(roomId);
      io.to(roomId).emit('recording-started', { roomId, auto: false, startedBy: socket.id });
    } catch (err) {
      console.error('Error in recording-start handler:', err);
    }
  });

  // Update room settings
  socket.on('update-room-settings', async (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { roomId, settings } = payload;
      if (!roomId || !settings) return;

      const room = await Room.findOne({ roomId, hostId: socket.id });
      if (!room || socket.data.isGuest) {
        console.log(`Unauthorized room settings update from ${socket.id}`);
        return;
      }
      
      room.settings = sanitizeRoomSettingsInput(settings, room.settings);
      
      await room.save();
      io.to(roomId).emit('room-settings-updated', { settings: room.settings });
    } catch (err) {
      console.error('Error in update-room-settings handler:', err);
    }
  });

  // Update friendly studio title (host only)
  socket.on('update-room-title', async (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { roomId, title } = payload;
      if (!roomId || typeof title !== 'string') return;

      const room = await Room.findOne({ roomId, hostId: socket.id });
      if (!room || socket.data.isGuest) {
        console.log(`Unauthorized room title update from ${socket.id}`);
        return;
      }

      const normalizedTitle = normalizeRoomTitle(title);
      room.title = normalizedTitle ? normalizedTitle.slice(0, 80) : '';
      await room.save();

      // Update any in-progress recordings in this room so a mid-session
      // rename lands on the snapshot when they finish.
      await Recording.updateMany(
        { roomId, isComplete: false },
        { $set: { roomTitle: room.title || null } }
      );

      io.to(roomId).emit('room-title-updated', { title: room.title });
    } catch (err) {
      console.error('Error in update-room-title handler:', err);
    }
  });
});

async function checkUserAllowedToRecordInRoom(roomId, userId) {
  if (!roomId) return { allowed: true };
  const room = await Room.findOne({ roomId }).select('hostUserId participants hostId settings');
  if (!room) return { allowed: true };
  if (room.settings && room.settings.allowGuestRecording === false && !isRoomHostUser(room, userId)) {
    return {
      allowed: false,
      message: 'Guest recording is disabled by the host for this room'
    };
  }
  return { allowed: true, room };
}

// API endpoint for chunked recording uploads
app.post('/api/recordings/chunk', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    
    if (!file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : '';
    if (roomId) {
      const gate = await checkUserAllowedToRecordInRoom(roomId, req.user.id);
      if (!gate.allowed) {
        try {
          if (file.path && fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
          }
        } catch (_) {}
        return res.status(403).json({ success: false, message: gate.message });
      }
    }
    
    res.status(200).json({
      success: true,
      message: 'Chunk uploaded successfully',
      file: {
        filename: file.filename,
        path: file.path,
        size: file.size
      }
    });
  } catch (error) {
    console.error('Error uploading chunk:', error);
    res.status(500).json({ success: false, message: 'Failed to upload chunk', error: error.message });
  }
});

// API endpoint for recording metadata
app.post('/api/recordings/metadata', async (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, message: 'Invalid metadata payload' });
    }

    const {
      roomId,
      recordingId,
      chunkIndex,
      fileName,
      startTime,
      endTime,
      duration,
      size,
      mimeType
    } = req.body;

    // Identity comes from the verified session (requireAuth), never the
    // request body.
    const userId = req.user.id;
    const userName = req.user.name;

    if (
      typeof roomId !== 'string' || !roomId.trim() ||
      typeof recordingId !== 'string' || !recordingId.trim() ||
      typeof fileName !== 'string' || !fileName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'roomId, recordingId, and fileName must be non-empty strings'
      });
    }

    if (
      !Number.isInteger(chunkIndex) || chunkIndex < 0 ||
      typeof startTime !== 'number' || !Number.isFinite(startTime) || startTime < 0 ||
      typeof endTime !== 'number' || !Number.isFinite(endTime) || endTime < startTime ||
      typeof size !== 'number' || !Number.isFinite(size) || size < 0 ||
      (duration !== undefined && (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0)) ||
      (mimeType !== undefined && (typeof mimeType !== 'string' || !mimeType.trim()))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid chunkIndex, timestamps, size, duration, or mimeType'
      });
    }

    const gate = await checkUserAllowedToRecordInRoom(roomId, userId);
    if (!gate.allowed) {
      return res.status(403).json({ success: false, message: gate.message });
    }

    const safeRoomId = sanitizeId(roomId);
    const safeRecordingId = sanitizeId(recordingId);
    const safeFileName = sanitizeFileName(fileName);
    if (!safeRoomId || !safeRecordingId || !safeFileName) {
      return res.status(400).json({ success: false, message: 'Invalid roomId, recordingId, or fileName' });
    }

    const filePath = path.join(uploadsDir, safeRoomId, safeFileName);
    if (!isSafePath(uploadsDir, filePath) || !fs.existsSync(filePath)) {
      return res.status(400).json({
        success: false,
        message: 'Uploaded chunk file does not exist on disk'
      });
    }

    let recording = await Recording.findOne({
      roomId,
      userId,
      _id: recordingId
    });

    if (!recording) {
      const liveRoom = await Room.findOne({ roomId }).select('title');
      const snapshotTitle = normalizeRoomTitle(liveRoom?.title) || normalizeRoomTitle(req.body?.roomTitle);
      const startedDate = new Date(startTime);
      const defaultTitle = formatDefaultRecordingTitle(snapshotTitle, startedDate, roomId);

      recording = new Recording({
        _id: recordingId,
        roomId,
        roomTitle: snapshotTitle,
        title: normalizeRoomTitle(req.body?.title) || defaultTitle,
        userId,
        userName: userName || 'Anonymous',
        startedAt: Number.isFinite(startedDate.getTime()) ? startedDate : new Date(),
        mimeType: mimeType || 'video/webm',
        chunks: []
      });
    }

    // Deduplicate by chunkIndex: never append or count size twice
    const existingChunk = recording.chunks.find(c => c.chunkIndex === chunkIndex);
    if (existingChunk) {
      return res.status(200).json({
        success: true,
        duplicate: true,
        message: 'Chunk metadata already registered',
        recordingId: recording._id,
        chunkIndex
      });
    }

    recording.chunks.push({
      chunkIndex,
      startTime,
      endTime,
      fileName: safeFileName,
      filePath,
      fileSize: size,
      mimeType: mimeType || 'video/webm',
      uploaded: true,
      uploadedAt: new Date()
    });

    recording.totalSize = (Number.isFinite(recording.totalSize) ? recording.totalSize : 0) + size;
    const startedMs = recording.startedAt && Number.isFinite(recording.startedAt.getTime())
      ? recording.startedAt.getTime()
      : startTime;
    const computedDuration = endTime - startedMs;
    recording.totalDuration = Number.isFinite(computedDuration) && computedDuration >= 0
      ? computedDuration
      : 0;

    await recording.save();

    res.status(200).json({
      success: true,
      message: 'Chunk metadata saved successfully',
      recordingId: recording._id,
      chunkIndex
    });

  } catch (error) {
    console.error('Error saving chunk metadata:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to save chunk metadata',
      error: error.message
    });
  }
});

// API endpoint for completing a recording
app.post('/api/recordings/complete', async (req, res) => {
  try {
    const {
      recordingId,
      roomId,
      totalDuration,
      totalSize,
      finishedAt
    } = req.body;

    // Identity comes from the verified session (requireAuth), never the
    // request body — a caller must own the recording to complete it.
    const userId = req.user.id;
    
    if (!recordingId || !roomId || !userId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required parameters' 
      });
    }
    
    const recording = await Recording.findOne({
      _id: recordingId,
      roomId,
      userId
    });
    
    if (!recording) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found' 
      });
    }
    
    if (!recording.roomTitle) {
      const liveRoom = await Room.findOne({ roomId }).select('title');
      const snapshotTitle = normalizeRoomTitle(liveRoom?.title);
      if (snapshotTitle) {
        recording.roomTitle = snapshotTitle;
      }
    }

    if (!recording.title || !recording.title.trim()) {
      recording.title = formatDefaultRecordingTitle(recording.roomTitle, recording.startedAt, recording.roomId);
    }

    recording.finishedAt = new Date(finishedAt || Date.now());
    recording.isComplete = true;
    if (typeof totalDuration === 'number' && Number.isFinite(totalDuration) && totalDuration >= 0) {
      recording.totalDuration = totalDuration;
    } else if (!Number.isFinite(recording.totalDuration)) {
      recording.totalDuration = 0;
    }
    if (typeof totalSize === 'number' && Number.isFinite(totalSize) && totalSize >= 0) {
      recording.totalSize = totalSize;
    } else if (!Number.isFinite(recording.totalSize)) {
      recording.totalSize = 0;
    }
    
    await recording.save();
    
    // Trigger merging of chunks, eager MP3 mixdown, and background room composition
    mergeChunks(roomId, recordingId)
      .then(async (mergedPath) => {
        console.log(`Finished merging chunks for ${recordingId}: ${mergedPath}`);
        const mixdownPath = getAudioMixdownPath(roomId, recordingId);
        try {
          await ensureAudioMixdown(mergedPath, mixdownPath);
          console.log(`Built eager MP3 mixdown for ${recordingId}: ${mixdownPath}`);
        } catch (mixErr) {
          if (!(mixErr instanceof NoAudioStreamError)) {
            console.error(`Failed eager MP3 mixdown for ${recordingId}:`, mixErr);
          }
        }
        composeRoom(roomId)
          .then((composedPath) => {
            console.log(`Background room composition finished for ${roomId}: ${composedPath}`);
          })
          .catch((composeErr) => {
            console.error(`Background room composition error for ${roomId}:`, composeErr);
          });
      })
      .catch(err => {
        console.error(`Failed to merge chunks for ${recordingId}:`, err);
      });
    
    res.status(200).json({
      success: true,
      message: 'Recording completed successfully',
      recording: {
        id: recording._id,
        roomId: recording.roomId,
        userId: recording.userId,
        title: displayTitle(recording),
        startedAt: recording.startedAt,
        finishedAt: recording.finishedAt,
        totalDuration: recording.totalDuration,
        totalSize: recording.totalSize,
        chunkCount: recording.chunks.length,
        isMerged: !!recording.isMerged
      }
    });
    
  } catch (error) {
    console.error('Error completing recording:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to complete recording',
      error: error.message
    });
  }
});

// API endpoint to trigger room composition
app.post('/api/recordings/compose/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    
    const room = await Room.findOne({ roomId });
    if (!room) {
      return res.status(404).json({ success: false, message: 'Room not found' });
    }
    
    composeRoom(roomId)
      .then(composedPath => {
        console.log(`Composition finished for ${roomId}: ${composedPath}`);
      })
      .catch(err => {
        console.error(`Composition failed for ${roomId}:`, err);
      });
      
    res.status(202).json({
      success: true,
      message: 'Composition started in the background'
    });
    
  } catch (error) {
    console.error('Error triggering composition:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to trigger composition',
      error: error.message
    });
  }
});

// Room validation endpoints
app.get('/api/room/validate/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!roomId) {
      return res.status(400).json({ valid: false, message: 'Room ID is required' });
    }
    
    const room = await Room.findOne({ roomId });
    
    if (!room) {
      return res.json({ 
        valid: false, 
        message: 'This room does not exist or has expired' 
      });
    }
    
    const isExpired = new Date(room.createdAt).getTime() + (24 * 60 * 60 * 1000) < Date.now();
    
    if (isExpired || !room.active) {
      return res.json({ 
        valid: false, 
        message: 'This room has expired' 
      });
    }
    
    return res.json({ 
      valid: true, 
      message: 'Valid room',
      participants: room.participants.length 
    });
  } catch (error) {
    console.error('Error validating room:', error);
    res.status(500).json({ 
      valid: false, 
      message: 'Error validating room' 
    });
  }
});

// Mint (or re-issue while active) a signed 7-day guest invite link for a studio.
// Host-only (requires verified Google session matching the room host).
app.post('/api/room/:roomId/guest-invite', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!roomId) {
      return res.status(400).json({ success: false, message: 'Room ID is required' });
    }
    const room = await Room.findOne({ roomId });
    if (!room || !room.active) {
      return res.status(404).json({ success: false, message: 'Studio room not found' });
    }
    if (!isRoomHostUser(room, req.user.id)) {
      return res.status(403).json({ success: false, message: 'Only the studio host can create a guest link' });
    }

    const nowMs = Date.now();
    const hasLiveInvite = Boolean(
      room.guestInviteId &&
      room.guestInviteExpiresAt &&
      new Date(room.guestInviteExpiresAt).getTime() > nowMs
    );

    let inviteId = room.guestInviteId;
    let ttlSeconds = SHARE_LINK_TTL_DAYS * 24 * 60 * 60;
    if (hasLiveInvite) {
      ttlSeconds = Math.max(1, Math.floor((new Date(room.guestInviteExpiresAt).getTime() - nowMs) / 1000));
    } else {
      inviteId = crypto.randomBytes(16).toString('hex');
    }

    const { token: inviteToken, expiresAt } = signGuestInviteToken(roomId, inviteId, ttlSeconds);
    if (!hasLiveInvite) {
      room.guestInviteId = inviteId;
      room.guestInviteExpiresAt = expiresAt;
      await room.save();
      io.to(roomId).emit('guest-invite-updated', { hasGuestInvite: true });
    }

    return res.status(200).json({
      success: true,
      roomId,
      inviteToken,
      expiresAt: room.guestInviteExpiresAt
    });
  } catch (error) {
    console.error('Error creating guest invite:', error);
    return res.status(500).json({ success: false, message: 'Failed to create guest invite link' });
  }
});

// Revoke the active guest invite link for a studio (host-only).
app.delete('/api/room/:roomId/guest-invite', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!roomId) {
      return res.status(400).json({ success: false, message: 'Room ID is required' });
    }
    const room = await Room.findOne({ roomId });
    if (!room || !room.active) {
      return res.status(404).json({ success: false, message: 'Studio room not found' });
    }
    if (!isRoomHostUser(room, req.user.id)) {
      return res.status(403).json({ success: false, message: 'Only the studio host can revoke the guest link' });
    }

    room.guestInviteId = null;
    room.guestInviteExpiresAt = null;
    await room.save();
    io.to(roomId).emit('guest-invite-updated', { hasGuestInvite: false });

    return res.status(200).json({ success: true, roomId });
  } catch (error) {
    console.error('Error revoking guest invite:', error);
    return res.status(500).json({ success: false, message: 'Failed to revoke guest invite link' });
  }
});

// API to get rooms with recordings
/* =========================================================================
   RECORDINGS LIBRARY (item 14)
   Recordings outlive their room: the disconnect handler deletes only the
   Room document when the last participant leaves, and room expiry is a
   join-time check — no code path ever deletes Recording documents. But
   until now there was no way back to a recording once its room was gone:
   the library page was room-scoped and every list endpoint took a roomId.
   This section adds a room-independent library list plus episode titles.
   ========================================================================= */

// Normalize optional room title for snapshots: trim, cap at 200 chars,
// and treat empty/whitespace-only strings as null (never "").
function normalizeRoomTitle(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 200);
  return trimmed.length > 0 ? trimmed : null;
}

function formatDefaultRecordingTitle(roomTitle, startedAt, roomId) {
  const baseLabel = normalizeRoomTitle(roomTitle) || normalizeRoomTitle(roomId) || 'Studio Session';
  const d = startedAt ? new Date(startedAt) : new Date();
  const safeDate = Number.isFinite(d.getTime()) ? d : new Date();
  const dateLabel = safeDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
  return `${baseLabel} — ${dateLabel}`.slice(0, 200);
}

// Display title for a recording: the stored episode title when set,
// otherwise "<Room title> — <date>".
function displayTitle(recording) {
  if (recording && typeof recording.title === 'string' && recording.title.trim().length > 0) {
    return recording.title.trim();
  }
  return formatDefaultRecordingTitle(recording?.roomTitle, recording?.startedAt, recording?.roomId);
}

// Library row shape, shared by the global list and the room-scoped list.
// Deliberately minimal: no chunks, no mergedFilePath (an absolute server
// path), no shareToken (a secret) — a list row needs none of those.
function formatLibraryRecording(recording) {
  return {
    id: recording._id,
    roomId: recording.roomId,
    roomTitle: recording.roomTitle || null,
    userId: recording.userId,
    userName: recording.userName,
    title: displayTitle(recording),
    startedAt: recording.startedAt,
    finishedAt: recording.finishedAt,
    duration: recording.totalDuration,
    size: recording.totalSize,
    chunkCount: recording.chunks ? recording.chunks.length : 0,
    isMerged: !!recording.isMerged
  };
}

// GET /api/recordings — the library: every finished recording across all
// rooms, newest first. Queries Recording directly, never Room, so a
// recording whose room expired (or was deleted when its last participant
// left) still lists. Only finished recordings: one still being captured
// is not an episode yet.
async function handleLibraryList(req, res) {
  try {
    const recordings = await Recording.find({
      isComplete: true
    }).sort({ startedAt: -1 });

    res.status(200).json({
      success: true,
      recordings: recordings.map(formatLibraryRecording)
    });
  } catch (error) {
    console.error('Error getting recordings library:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get recordings',
      error: error.message
    });
  }
}
app.get('/api/recordings', handleLibraryList);

// PATCH /api/recordings/:recordingId — rename an episode. The title is
// the only writable field. Empty/whitespace-only titles are rejected so
// a rename can never blank the display title (the fallback covers null,
// never an empty string); titles are trimmed and capped at 200 chars.
async function handleRenameRecording(req, res) {
  try {
    const { recordingId } = req.params;
    const { title } = (req.body || {});

    if (typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'A non-empty title is required'
      });
    }
    if (title.trim().length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Title must be 200 characters or fewer'
      });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'Recording not found'
      });
    }

    // Only the recording's owner can rename it — a signed-in user must
    // not rename someone else's episode.
    if (recording.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only the recording owner can rename it'
      });
    }

    recording.title = title.trim();
    await recording.save();

    return res.status(200).json({
      success: true,
      recording: {
        id: recording._id,
        title: displayTitle(recording)
      }
    });
  } catch (error) {
    console.error('Error renaming recording:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to rename recording',
      error: error.message
    });
  }
}
app.patch('/api/recordings/:recordingId', handleRenameRecording);

// DELETE /api/recordings/:recordingId — delete an episode (Phase 3,
// delete recordings). Owner-only, like rename and share-revoke: a
// signed-in user must not delete someone else's episode. Deleting
// removes the Recording document and every file that belongs to it on
// disk: the merged .webm, the cached audio MP3, the ffmpeg concat list,
// the transcribe temp MP3, and each chunk file. Files that are already
// gone from disk are not an error — the document still goes. The share
// link dies with the document (the token is a field on it). The room
// directory is NOT removed: it is shared with the room's other
// recordings. Room-level composed videos (composed_<roomId>_<ts>.mp4)
// are not part of a single recording and are left alone, and no Room
// document is touched.
function collectRecordingFiles(recording) {
  const files = [];
  const roomDir = path.join(uploadsDir, sanitizeId(recording.roomId) || 'default');

  // Merged file: the canonical path, plus the stored path if it differs
  // (an older merge may have stored an absolute path).
  try {
    files.push(getMergedFilePath(recording.roomId, recording._id));
  } catch (err) {
    console.error('Error resolving merged file path for delete:', err);
  }
  if (typeof recording.mergedFilePath === 'string' && recording.mergedFilePath) {
    files.push(recording.mergedFilePath);
  }

  // Cached audio MP3 and WAV masters + the ffmpeg concat list mergeChunks wrote.
  try {
    files.push(getAudioMixdownPath(recording.roomId, recording._id));
    files.push(getAudioWavPath(recording.roomId, recording._id));
  } catch (err) {
    console.error('Error resolving audio mixdown path for delete:', err);
  }
  files.push(path.join(roomDir, `${sanitizeId(recording._id)}_concat.txt`));

  // Transcribe temp MP3 (extractAudio in utils/transcribe.js). Whisper's
  // generateTranscript deletes it after a run, but a recording that was
  // never transcribed — or whose transcription failed — may still have it.
  files.push(path.join(roomDir, `${sanitizeId(recording._id)}_merged.mp3`));

  // Chunk files. Multer stored each chunk as uploads/<roomId>/<fileName>,
  // so the fileName (basename + sanitised) is the authoritative path; a
  // stored filePath is used only if it stays inside the uploads dir.
  for (const chunk of (recording.chunks || [])) {
    const safeName = sanitizeFileName(chunk.fileName);
    if (safeName) {
      files.push(path.join(roomDir, safeName));
    }
    if (typeof chunk.filePath === 'string' && chunk.filePath) {
      files.push(chunk.filePath);
    }
  }

  // Every candidate must resolve inside the uploads dir — a hostile or
  // stale stored path can never delete anything outside it.
  return files.filter((candidate) => {
    try {
      return isSafePath(uploadsDir, candidate);
    } catch (err) {
      return false;
    }
  });
}

function deleteRecordingFiles(recording, fsImpl = fs) {
  let deleted = 0;
  for (const file of collectRecordingFiles(recording)) {
    try {
      if (fsImpl.existsSync(file)) {
        fsImpl.rmSync(file, { force: true });
        deleted += 1;
      }
    } catch (err) {
      // A file that cannot be removed (permissions, a race with another
      // request) must not fail the delete — the document still goes.
      console.error(`Error deleting recording file ${file}:`, err);
    }
  }
  return deleted;
}

async function handleDeleteRecording(req, res) {
  try {
    const { recordingId } = req.params;

    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    // Only the recording's owner can delete it.
    if (recording.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the recording owner can delete it' });
    }

    // Files first, document second: even if a file removal throws (it is
    // caught above), the document is deleted and the share link dies.
    deleteRecordingFiles(recording);
    await recording.deleteOne();

    return res.status(200).json({ success: true, recordingId: recording._id });
  } catch (error) {
    console.error('Error deleting recording:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete recording',
      error: error.message
    });
  }
}
app.delete('/api/recordings/:recordingId', handleDeleteRecording);

app.get('/api/rooms/with-recordings', async (req, res) => {
  try {
    const recordings = await Recording.aggregate([
      { $match: { isComplete: true } },
      { $sort: { startedAt: -1 } },
      { 
        $group: {
          _id: "$roomId",
          recordingCount: { $sum: 1 },
          lastRecording: { $max: "$startedAt" }
        }
      },
      { $sort: { lastRecording: -1 } },
      { 
        $project: {
          _id: 0,
          roomId: "$_id",
          recordingCount: 1,
          lastRecording: 1
        }
      }
    ]);
    
    res.status(200).json({
      success: true,
      rooms: recordings
    });
  } catch (error) {
    console.error('Error getting rooms with recordings:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to get rooms with recordings',
      error: error.message
    });
  }
});

/* =========================================================================
   DOWNLOAD & SPECIFIC RECORDING ENDPOINTS (S-B2)
   Registered BEFORE the generic /:roomId/:recordingId route
   ========================================================================= */

/* =========================================================================
   AUDIO-ONLY MP3 MIXDOWN (item 15)
   A finished recording merges into one .webm (video+audio). Podcasters
   want a single mixed audio master, so the merged file's audio stream is
   extracted down to one MP3. The mixdown is generated on first download
   and cached next to the merged file — repeat downloads serve the cache
   and only re-encode when the merged file is newer than the cached MP3.
   Audio-only recordings (no video track) work the same way: only the
   audio stream is mapped. A recording that is not merged yet gets a 404
   "still being rendered", like the other endpoints — this never triggers
   a merge. A merged file with no audio stream at all (video-only) gets
   a 404 that says so, not a 500 from ffmpeg.
   ========================================================================= */

// Thrown when the merged file carries no audio stream. Handlers turn it
// into a 404, not a 500.
class NoAudioStreamError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NoAudioStreamError';
  }
}

async function probeMediaDurationMs(filePath, execFn = execFilePromise) {
  try {
    const { stdout } = await execFn('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'csv=p=0',
      filePath
    ]);
    const seconds = parseFloat(String(stdout || '').trim());
    if (!Number.isFinite(seconds) || seconds <= 0) {
      return null;
    }
    return Math.round(seconds * 1000);
  } catch (err) {
    return null;
  }
}

const NOISE_REDUCTION_FILTER = 'afftdn';

async function assertHasAudioStream(mergedFilePath, execFn = execFilePromise) {
  const { stdout } = await execFn('ffprobe', [
    '-v', 'error',
    '-select_streams', 'a',
    '-show_entries', 'stream=codec_type',
    '-of', 'csv=p=0',
    mergedFilePath
  ]);
  if (!stdout || !stdout.trim()) {
    throw new NoAudioStreamError('This recording has no audio track');
  }
}

// Build (or reuse) the noise-reduced audio-only MP3 mixdown for a merged recording.
// Leaves the original merged file untouched.
async function ensureAudioMixdown(mergedFilePath, mixdownPath, execFn = execFilePromise) {
  if (fs.existsSync(mixdownPath)) {
    const mergedStat = fs.statSync(mergedFilePath);
    const mixdownStat = fs.statSync(mixdownPath);
    if (mixdownStat.mtimeMs >= mergedStat.mtimeMs) {
      return mixdownPath;
    }
  }

  await assertHasAudioStream(mergedFilePath, execFn);

  await execFn('ffmpeg', [
    '-y', '-i', mergedFilePath,
    '-vn', '-map', '0:a:0',
    '-af', NOISE_REDUCTION_FILTER,
    '-c:a', 'libmp3lame', '-q:a', '0',
    mixdownPath
  ]);

  if (!fs.existsSync(mixdownPath)) {
    throw new Error('Audio mixdown failed: no output file was produced');
  }
  return mixdownPath;
}

// Build (or reuse) the noise-reduced mixed WAV master for a merged recording.
async function ensureAudioWav(mergedFilePath, wavPath, execFn = execFilePromise) {
  if (fs.existsSync(wavPath)) {
    const mergedStat = fs.statSync(mergedFilePath);
    const wavStat = fs.statSync(wavPath);
    if (wavStat.mtimeMs >= mergedStat.mtimeMs) {
      return wavPath;
    }
  }

  await assertHasAudioStream(mergedFilePath, execFn);

  await execFn('ffmpeg', [
    '-y', '-i', mergedFilePath,
    '-vn', '-map', '0:a:0',
    '-af', NOISE_REDUCTION_FILTER,
    '-c:a', 'pcm_s16le',
    wavPath
  ]);

  if (!fs.existsSync(wavPath)) {
    throw new Error('WAV export failed: no output file was produced');
  }
  return wavPath;
}

// Download the audio-only MP3 mixdown for a recording (owner-only).
async function handleDownloadAudio(req, res) {
  try {
    const { recordingId } = req.params;

    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    if (recording.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the recording owner can download audio for this recording' });
    }

    // Unified merged file path (S-B4)
    const mergedFilePath = recording.mergedFilePath || getMergedFilePath(recording.roomId, recording._id);

    if (!fs.existsSync(mergedFilePath)) {
      return res.status(404).json({
        success: false,
        message: 'This recording is still being rendered. Please try again in a bit.'
      });
    }

    const mixdownPath = getAudioMixdownPath(recording.roomId, recording._id);
    try {
      await ensureAudioMixdown(mergedFilePath, mixdownPath);
    } catch (mixdownErr) {
      if (mixdownErr instanceof NoAudioStreamError) {
        return res.status(404).json({ success: false, message: mixdownErr.message });
      }
      throw mixdownErr;
    }

    res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.mp3"`);
    res.setHeader('Content-Type', 'audio/mpeg');

    const fileStream = fs.createReadStream(mixdownPath);
    return fileStream.pipe(res);
  } catch (error) {
    console.error('Error extracting audio:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to extract audio',
      error: error.message
    });
  }
}
app.get('/api/recordings/download-audio/:recordingId', handleDownloadAudio);

// Download the mixed WAV master for a recording (owner-only).
async function handleDownloadAudioWav(req, res) {
  try {
    const { recordingId } = req.params;

    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    if (recording.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the recording owner can download audio for this recording' });
    }

    const mergedFilePath = recording.mergedFilePath || getMergedFilePath(recording.roomId, recording._id);

    if (!fs.existsSync(mergedFilePath)) {
      return res.status(404).json({
        success: false,
        message: 'This recording is still being rendered. Please try again in a bit.'
      });
    }

    const wavPath = getAudioWavPath(recording.roomId, recording._id);
    try {
      await ensureAudioWav(mergedFilePath, wavPath);
    } catch (wavErr) {
      if (wavErr instanceof NoAudioStreamError) {
        return res.status(404).json({ success: false, message: wavErr.message });
      }
      throw wavErr;
    }

    res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.wav"`);
    res.setHeader('Content-Type', 'audio/wav');

    const fileStream = fs.createReadStream(wavPath);
    return fileStream.pipe(res);
  } catch (error) {
    console.error('Error exporting WAV audio:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export WAV audio',
      error: error.message
    });
  }
}
app.get('/api/recordings/download-wav/:recordingId', handleDownloadAudioWav);

// API endpoint to merge and download a complete recording (S-B2, S-B4)
app.get('/api/recordings/download/:recordingId', async (req, res) => {
  try {
    const { recordingId } = req.params;
    
    if (!recordingId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Recording ID is required' 
      });
    }
    
    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found' 
      });
    }
    
    // Unified merged file path (S-B4)
    const mergedFilePath = recording.mergedFilePath || getMergedFilePath(recording.roomId, recording._id);
    
    // If merged file exists and is valid, serve it
    if (fs.existsSync(mergedFilePath)) {
      const mergedFileStats = fs.statSync(mergedFilePath);
      const recordingLastModified = new Date(recording.updatedAt || recording.finishedAt || recording.startedAt);
      
      if (mergedFileStats.mtime > recordingLastModified || recording.isMerged) {
        console.log('Serving existing merged recording:', mergedFilePath);
        
        // Ensure db is in sync
        if (!recording.isMerged || recording.mergedFilePath !== mergedFilePath) {
          recording.isMerged = true;
          recording.mergedFilePath = mergedFilePath;
          await recording.save();
        }

        res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.webm"`);
        res.setHeader('Content-Type', 'video/webm');
        
        const fileStream = fs.createReadStream(mergedFilePath);
        return fileStream.pipe(res);
      }
    }
    
    // If no merged file exists or it's outdated, merge the chunks
    console.log(`Merging ${recording.chunks ? recording.chunks.length : 0} chunks for recording ${recordingId}`);
    
    if (!recording.chunks || recording.chunks.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No chunks available for this recording' 
      });
    }
    
    const safeRoomId = sanitizeId(recording.roomId);
    const roomDir = path.join(uploadsDir, safeRoomId);
    if (!fs.existsSync(roomDir)) {
      fs.mkdirSync(roomDir, { recursive: true });
    }

    const chunkListPath = path.join(roomDir, `${sanitizeId(recordingId)}-chunks.txt`);
    const chunkList = recording.chunks
      .sort((a, b) => a.chunkIndex - b.chunkIndex)
      .map(chunk => {
        const safeName = sanitizeFileName(chunk.fileName);
        return `file '${safeName}'`;
      })
      .join('\n');
    
    fs.writeFileSync(chunkListPath, chunkList);
    
    try {
      // Use execFile to avoid shell command injection (S-B7)
      await execFilePromise('ffmpeg', ['-f', 'concat', '-safe', '0', '-i', chunkListPath, '-c', 'copy', '-y', mergedFilePath]);
      
      if (fs.existsSync(chunkListPath)) {
        fs.unlinkSync(chunkListPath);
      }
      
      // Update recording with unified merged file path and isMerged flag (S-B4)
      recording.mergedFilePath = mergedFilePath;
      recording.isMerged = true;
      await recording.save();

      ensureAudioMixdown(mergedFilePath, getAudioMixdownPath(recording.roomId, recording._id)).catch(() => {});

      res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.webm"`);
      res.setHeader('Content-Type', 'video/webm');
      
      const fileStream = fs.createReadStream(mergedFilePath);
      return fileStream.pipe(res);
    } catch (ffmpegErr) {
      console.error('Error merging chunks with ffmpeg:', ffmpegErr);
      if (fs.existsSync(chunkListPath)) {
        fs.unlinkSync(chunkListPath);
      }
      return res.status(500).json({ 
        success: false, 
        message: 'Failed to merge recording chunks',
        error: ffmpegErr.message
      });
    }
  } catch (error) {
    console.error('Error processing download request:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to process download request',
      error: error.message
    });
  }
});

// API endpoint to check merge status and get info about a downloadable recording (S-B2, S-B4)
app.get('/api/recordings/download-info/:recordingId', async (req, res) => {
  try {
    const { recordingId } = req.params;
    
    if (!recordingId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Recording ID is required' 
      });
    }
    
    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found' 
      });
    }
    
    // Unified merged file path (S-B4)
    const mergedFilePath = recording.mergedFilePath || getMergedFilePath(recording.roomId, recording._id);
    const mergedFileExists = fs.existsSync(mergedFilePath);
    let mergedFileSize = 0;
    let mediaDurationMs = recording.totalDuration || 0;
    
    if (mergedFileExists) {
      const stats = fs.statSync(mergedFilePath);
      mergedFileSize = stats.size;
      const probed = await probeMediaDurationMs(mergedFilePath);
      if (probed) mediaDurationMs = probed;
      if (!recording.isMerged || recording.mergedFilePath !== mergedFilePath) {
        recording.isMerged = true;
        recording.mergedFilePath = mergedFilePath;
        await recording.save();
      }
    }
    
    res.status(200).json({
      success: true,
      recording: {
        id: recording._id,
        roomId: recording.roomId,
        userId: recording.userId,
        userName: recording.userName,
        title: displayTitle(recording),
        startedAt: recording.startedAt,
        finishedAt: recording.finishedAt,
        totalDuration: recording.totalDuration,
        mediaDurationMs,
        totalSize: recording.totalSize,
        chunkCount: recording.chunks ? recording.chunks.length : 0,
        isMerged: !!recording.isMerged,
        mergedFilePath: recording.mergedFilePath || (mergedFileExists ? mergedFilePath : undefined),
        mergedFileExists,
        mergedFileSize
      }
    });
  } catch (error) {
    console.error('Error getting download info:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to get download info',
      error: error.message
    });
  }
});

// Export a trimmed copy of an episode as a brand-new Recording document
// (owner-only; never overwrites or alters the original recording/files).
app.post('/api/recordings/:recordingId/trim', async (req, res) => {
  try {
    const { recordingId } = req.params;
    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    if (recording.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the recording owner can export a trimmed copy' });
    }

    const { startMs, endMs } = req.body || {};
    if (
      typeof startMs !== 'number' ||
      typeof endMs !== 'number' ||
      !Number.isFinite(startMs) ||
      !Number.isFinite(endMs)
    ) {
      return res.status(400).json({ success: false, message: 'Valid numeric startMs and endMs are required' });
    }

    const sourcePath = recording.mergedFilePath || getMergedFilePath(recording.roomId, recording._id);
    if (!fs.existsSync(sourcePath)) {
      return res.status(404).json({
        success: false,
        message: 'This recording is still being rendered. Please try again in a bit.'
      });
    }

    const probedDurationMs = await probeMediaDurationMs(sourcePath);
    const effectiveDurationMs = probedDurationMs || recording.totalDuration || 0;
    if (!effectiveDurationMs || effectiveDurationMs <= 0) {
      return res.status(400).json({ success: false, message: 'Could not determine recording duration' });
    }

    if (startMs < 0) {
      return res.status(400).json({ success: false, message: 'Start time cannot be negative' });
    }
    if (startMs >= endMs) {
      return res.status(400).json({ success: false, message: 'Start time must be strictly before end time' });
    }
    if (endMs - startMs < 100) {
      return res.status(400).json({ success: false, message: 'Trim range must be at least 0.1 seconds' });
    }
    if (endMs > effectiveDurationMs) {
      return res.status(400).json({ success: false, message: 'End time exceeds recording duration' });
    }

    const trimmedId = crypto.randomUUID();
    const outputPath = getMergedFilePath(recording.roomId, trimmedId);
    const safeRoomDir = path.dirname(outputPath);
    if (!fs.existsSync(safeRoomDir)) {
      fs.mkdirSync(safeRoomDir, { recursive: true });
    }

    const startSec = (startMs / 1000).toFixed(3);
    const durationSec = ((endMs - startMs) / 1000).toFixed(3);

    try {
      await execFilePromise('ffmpeg', [
        '-y',
        '-ss', startSec,
        '-i', sourcePath,
        '-t', durationSec,
        '-map', '0:v?',
        '-map', '0:a?',
        '-c:v', 'libvpx',
        '-deadline', 'realtime',
        '-cpu-used', '8',
        '-b:v', '1M',
        '-c:a', 'libopus',
        '-avoid_negative_ts', 'make_zero',
        outputPath
      ]);
    } catch (ffmpegErr) {
      if (fs.existsSync(outputPath)) {
        try { fs.unlinkSync(outputPath); } catch (_) {}
      }
      throw ffmpegErr;
    }

    if (!fs.existsSync(outputPath)) {
      throw new Error('Trim failed: no output file was produced');
    }

    const outputStats = fs.statSync(outputPath);
    const outDurationMs = (await probeMediaDurationMs(outputPath)) || Math.round(endMs - startMs);
    const originalTitle = displayTitle(recording);
    const trimmedTitle = `${originalTitle.slice(0, 190).trim()} (trimmed)`;

    const trimmedRecording = new Recording({
      _id: trimmedId,
      roomId: recording.roomId,
      roomTitle: recording.roomTitle || null,
      title: trimmedTitle,
      userId: req.user.id,
      userName: recording.userName,
      mediaType: recording.mediaType || 'audio-video',
      startedAt: new Date(),
      finishedAt: new Date(),
      isComplete: true,
      totalDuration: outDurationMs,
      totalSize: outputStats.size,
      mimeType: recording.mimeType || 'video/webm',
      isMerged: true,
      mergedFilePath: outputPath,
      chunks: []
    });

    await trimmedRecording.save();

    return res.status(201).json({
      success: true,
      recording: {
        id: trimmedRecording._id,
        roomId: trimmedRecording.roomId,
        roomTitle: trimmedRecording.roomTitle || null,
        title: trimmedRecording.title,
        userId: trimmedRecording.userId,
        userName: trimmedRecording.userName,
        totalDuration: trimmedRecording.totalDuration,
        totalSize: trimmedRecording.totalSize,
        isMerged: true
      }
    });
  } catch (error) {
    console.error('Error trimming recording:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to export trimmed recording',
      error: error.message
    });
  }
});

// API endpoint to generate or fetch AI transcript
app.post('/api/recordings/transcribe/:recordingId', async (req, res) => {
  try {
    const { recordingId } = req.params;

    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    if (recording.transcript && recording.transcript.length > 0) {
      return res.status(200).json({
        success: true,
        transcript: recording.transcript
      });
    }

    const mergedFilePath = recording.mergedFilePath || getMergedFilePath(recording.roomId, recording._id);

    if (!fs.existsSync(mergedFilePath)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Merged video file not found. Please wait for the final video render before transcribing.' 
      });
    }

    const mixdownPath = getAudioMixdownPath(recording.roomId, recording._id);
    try {
      await ensureAudioMixdown(mergedFilePath, mixdownPath);
    } catch (mixdownErr) {
      if (mixdownErr instanceof NoAudioStreamError) {
        return res.status(400).json({ success: false, message: mixdownErr.message });
      }
      throw mixdownErr;
    }
    const transcript = await generateTranscript(mixdownPath, recording.totalDuration);

    recording.transcript = transcript;
    await recording.save();

    res.status(200).json({
      success: true,
      transcript: recording.transcript
    });
  } catch (error) {
    console.error('Error generating transcript:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to generate transcript',
      error: error.message
    });
  }
});

// API endpoint to generate or fetch AI show notes
app.post('/api/recordings/shownotes/:recordingId', async (req, res) => {
  try {
    const { recordingId } = req.params;

    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    if (recording.showNotes) {
      return res.status(200).json({
        success: true,
        showNotes: recording.showNotes
      });
    }

    if (!recording.transcript || recording.transcript.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No transcript available. Please generate the transcript before requesting show notes.' 
      });
    }

    const showNotes = await generateShowNotes(recording.transcript);

    recording.showNotes = showNotes;
    await recording.save();

    res.status(200).json({
      success: true,
      showNotes: recording.showNotes
    });
  } catch (error) {
    console.error('Error generating show notes:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to generate show notes',
      error: error.message
    });
  }
});

// Serve recording chunks for playback with path sanitization (S-B6)
app.get('/api/recordings/stream/:roomId/:fileName', (req, res) => {
  try {
    const safeRoomId = sanitizeId(req.params.roomId);
    const safeFileName = sanitizeFileName(req.params.fileName);
    const filePath = path.join(uploadsDir, safeRoomId, safeFileName);
    
    if (!isSafePath(uploadsDir, filePath) || !fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Recording file not found'
      });
    }
    
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunkSize = (end - start) + 1;
      const file = fs.createReadStream(filePath, { start, end });
      
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': 'video/webm'
      });
      
      file.pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': 'video/webm'
      });
      
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (error) {
    console.error('Error streaming recording:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to stream recording',
      error: error.message
    });
  }
});


/* =========================================================================
   PUBLIC SHARE LINKS (item 13; expiry + revoke in item 16)
   A recording gets an unguessable token (crypto.randomBytes, 32 bytes ->
   64 hex chars). Anyone with the link can view it — that IS the feature,
   so these routes live under /api/shared, NOT /api/recordings: the
   requireAuth middleware is mounted on /api/recordings and would gate
   them for anyone without a session. Minting and revoking stay under
   /api/recordings (signed-in, owner-only); resolving and streaming are
   public. Links expire SHARE_LINK_TTL_DAYS after minting (7 days by
   default; change the constant, not the handlers). An expired link is
   indistinguishable from an unknown one — the same 404 everywhere.
   Revoking clears the token and the expiry; re-minting after a revoke
   or an expiry issues a fresh token.
   ========================================================================= */

// Mint a share token. 256 bits from crypto.randomBytes, hex-encoded.
function mintShareToken() {
  return crypto.randomBytes(32).toString('hex');
}

// A token is exactly 64 lowercase hex chars. Anything else is not a token
// at all — reject it before it ever reaches MongoDB (no lookup, and the
// 404 is the same whether the format is bad or the token is unknown).
function isValidShareToken(token) {
  return typeof token === 'string' && /^[0-9a-f]{64}$/.test(token);
}

// Share links expire SHARE_LINK_TTL_DAYS after minting (constant defined above).
function shareLinkExpiry() {
  return new Date(Date.now() + SHARE_LINK_TTL_DAYS * 24 * 60 * 60 * 1000);
}

function isShareLinkExpired(recording) {
  if (!recording.shareExpiresAt) return false;
  return new Date(recording.shareExpiresAt).getTime() <= Date.now();
}

// Look a token up. Returns the recording or null; never throws for a
// malformed token. An expired link returns null too — callers answer the
// same 404 as for an unknown token, so nothing leaks about whether the
// token ever existed or when it expired.
async function findRecordingByShareToken(token) {
  if (!isValidShareToken(token)) return null;
  const recording = await Recording.findOne({ shareToken: token });
  if (!recording) return null;
  if (isShareLinkExpired(recording)) return null;
  return recording;
}

// The merged file for a shared recording, via the same unified path as
// every other endpoint (S-B4). Returns null when it has not been rendered
// yet — callers answer 404 "still rendering", they do not trigger a merge.
function getSharedMergedFilePath(recording) {
  const mergedFilePath = recording.mergedFilePath || getMergedFilePath(recording.roomId, recording._id);
  return fs.existsSync(mergedFilePath) ? mergedFilePath : null;
}

// Create (or return the existing) share link for a recording. Idempotent:
// minting twice returns the same token, so an old link never breaks.
app.post('/api/recordings/:recordingId/share', async (req, res) => {
  try {
    const { recordingId } = req.params;

    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    // Only the recording's owner can publish it — minting a public link
    // for someone else's episode would bypass auth entirely.
    if (recording.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the recording owner can share it' });
    }

    // Idempotent while the link is live: minting twice returns the same
    // token (and its expiry), so an old link never breaks. An expired
    // link falls through and gets a fresh token + fresh expiry below.
    if (recording.shareToken && !isShareLinkExpired(recording)) {
      return res.status(200).json({
        success: true,
        shareToken: recording.shareToken,
        shareExpiresAt: recording.shareExpiresAt || null,
        recordingId: recording._id
      });
    }

    // A 256-bit token cannot realistically collide, but the unique index
    // would reject it if it ever did — retry with a fresh token. The
    // expiry is set once, before the loop: retries re-mint the token,
    // not the lifetime.
    recording.shareExpiresAt = shareLinkExpiry();
    let saved = false;
    for (let attempt = 0; attempt < 3 && !saved; attempt++) {
      recording.shareToken = mintShareToken();
      try {
        await recording.save();
        saved = true;
      } catch (err) {
        if (!err || err.code !== 11000 || attempt === 2) throw err;
      }
    }

    return res.status(200).json({
      success: true,
      shareToken: recording.shareToken,
      shareExpiresAt: recording.shareExpiresAt,
      recordingId: recording._id
    });
  } catch (error) {
    console.error('Error creating share link:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create share link',
      error: error.message
    });
  }
});

// Revoke a share link (item 16). Owner-only, like minting: clearing
// someone else's link would be the same class of bug. Clears both the
// token and the expiry, so the old link 404s everywhere immediately;
// re-minting afterwards issues a fresh token. No link yet → 404, so the
// client can tell a revoke of nothing from a revoke that worked.
async function handleRevokeShareLink(req, res) {
  try {
    const { recordingId } = req.params;

    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }

    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }

    if (recording.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the recording owner can revoke its share link' });
    }

    if (!recording.shareToken) {
      return res.status(404).json({ success: false, message: 'This recording has no share link to revoke' });
    }

    recording.shareToken = undefined;
    recording.shareExpiresAt = null;
    await recording.save();

    return res.status(200).json({ success: true, recordingId: recording._id });
  } catch (error) {
    console.error('Error revoking share link:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to revoke share link',
      error: error.message
    });
  }
}
app.delete('/api/recordings/:recordingId/share', handleRevokeShareLink);

// Public metadata for a share link. Deliberately minimal: no chunk list and
// no mergedFilePath — that is an absolute server path, and a share viewer
// has no use for it. Transcript + show notes are included when the owner
// already generated them (read-only — the shared page never triggers
// generation).
async function handleSharedResolve(req, res) {
  try {
    const recording = await findRecordingByShareToken(req.params.token);

    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'This share link is invalid or has been removed'
      });
    }

    const mergedFileExists = getSharedMergedFilePath(recording) !== null;

    return res.status(200).json({
      success: true,
      recording: {
        id: recording._id,
        roomId: recording.roomId,
        userName: recording.userName,
        title: displayTitle(recording),
        startedAt: recording.startedAt,
        finishedAt: recording.finishedAt,
        totalDuration: recording.totalDuration,
        totalSize: recording.totalSize,
        isMerged: !!recording.isMerged,
        mergedFileExists,
        // Transcript + show notes (shared-page follow-up to item 13).
        // Included when present, null otherwise — the shared page shows
        // a "not yet" line and never triggers generation.
        transcript: recording.transcript || null,
        showNotes: recording.showNotes || null
      }
    });
  } catch (error) {
    console.error('Error resolving share link:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to open share link',
      error: error.message
    });
  }
}
app.get('/api/shared/:token', handleSharedResolve);

// Stream the merged file for a share link, with Range support — same
// behaviour as /api/recordings/stream/:roomId/:fileName, resolved by token
// instead of room + file name. No on-demand merge: if the merged file is
// not rendered yet the viewer gets a 404 that says to try again shortly.
async function handleSharedStream(req, res) {
  try {
    const recording = await findRecordingByShareToken(req.params.token);

    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'This share link is invalid or has been removed'
      });
    }

    const mergedFilePath = getSharedMergedFilePath(recording);

    if (!mergedFilePath) {
      return res.status(404).json({
        success: false,
        message: 'This recording is still being rendered. Please try again in a bit.'
      });
    }

    const stat = fs.statSync(mergedFilePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunkSize = (end - start) + 1;
      const file = fs.createReadStream(mergedFilePath, { start, end });

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': 'video/webm'
      });

      return file.pipe(res);
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': 'video/webm'
    });

    return fs.createReadStream(mergedFilePath).pipe(res);
  } catch (error) {
    console.error('Error streaming shared recording:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to stream recording',
      error: error.message
    });
  }
}
app.get('/api/shared/:token/stream', handleSharedStream);

// Download the merged file for a share link. Same file as the stream, as
// an attachment. No on-demand merge here either.
async function handleSharedDownload(req, res) {
  try {
    const recording = await findRecordingByShareToken(req.params.token);

    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'This share link is invalid or has been removed'
      });
    }

    const mergedFilePath = getSharedMergedFilePath(recording);

    if (!mergedFilePath) {
      return res.status(404).json({
        success: false,
        message: 'This recording is still being rendered. Please try again in a bit.'
      });
    }

    res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.webm"`);
    res.setHeader('Content-Type', 'video/webm');

    return fs.createReadStream(mergedFilePath).pipe(res);
  } catch (error) {
    console.error('Error downloading shared recording:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to download recording',
      error: error.message
    });
  }
}
app.get('/api/shared/:token/download', handleSharedDownload);

// Download the audio-only MP3 mixdown for a share link. Same mixdown file
// as /api/recordings/download-audio, resolved by token instead of id.
// Public, like the other /api/shared routes.
async function handleSharedAudioMp3(req, res) {
  try {
    const recording = await findRecordingByShareToken(req.params.token);

    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'This share link is invalid or has been removed'
      });
    }

    const mergedFilePath = getSharedMergedFilePath(recording);

    if (!mergedFilePath) {
      return res.status(404).json({
        success: false,
        message: 'This recording is still being rendered. Please try again in a bit.'
      });
    }

    const mixdownPath = getAudioMixdownPath(recording.roomId, recording._id);
    try {
      await ensureAudioMixdown(mergedFilePath, mixdownPath);
    } catch (mixdownErr) {
      if (mixdownErr instanceof NoAudioStreamError) {
        return res.status(404).json({ success: false, message: mixdownErr.message });
      }
      throw mixdownErr;
    }

    res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.mp3"`);
    res.setHeader('Content-Type', 'audio/mpeg');

    return fs.createReadStream(mixdownPath).pipe(res);
  } catch (error) {
    console.error('Error downloading shared audio:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to download audio',
      error: error.message
    });
  }
}
app.get('/api/shared/:token/audio.mp3', handleSharedAudioMp3);

// Download the mixed WAV master for a share link. Same WAV builder as
// /api/recordings/download-wav, resolved by token instead of id (public).
async function handleSharedAudioWav(req, res) {
  try {
    const recording = await findRecordingByShareToken(req.params.token);

    if (!recording) {
      return res.status(404).json({
        success: false,
        message: 'This share link is invalid or has been removed'
      });
    }

    const mergedFilePath = getSharedMergedFilePath(recording);

    if (!mergedFilePath) {
      return res.status(404).json({
        success: false,
        message: 'This recording is still being rendered. Please try again in a bit.'
      });
    }

    const wavPath = getAudioWavPath(recording.roomId, recording._id);
    try {
      await ensureAudioWav(mergedFilePath, wavPath);
    } catch (wavErr) {
      if (wavErr instanceof NoAudioStreamError) {
        return res.status(404).json({ success: false, message: wavErr.message });
      }
      throw wavErr;
    }

    res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.wav"`);
    res.setHeader('Content-Type', 'audio/wav');

    return fs.createReadStream(wavPath).pipe(res);
  } catch (error) {
    console.error('Error downloading shared WAV audio:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to download WAV audio',
      error: error.message
    });
  }
}
app.get('/api/shared/:token/audio.wav', handleSharedAudioWav);

// API to get recordings for a specific room (includes isMerged in response - C-B4)
app.get('/api/recordings/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    
    if (!roomId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Room ID is required' 
      });
    }
    
    const recordings = await Recording.find({ 
      roomId, 
      isComplete: true 
    }).sort({ startedAt: -1 });
    
    const formattedRecordings = recordings.map(formatLibraryRecording);
    
    res.status(200).json({
      success: true,
      recordings: formattedRecordings
    });
  } catch (error) {
    console.error('Error getting recordings:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to get recordings',
      error: error.message
    });
  }
});

// API to get specific recording details with chunk information (includes isMerged - C-B4)
app.get('/api/recordings/:roomId/:recordingId', async (req, res) => {
  try {
    const { roomId, recordingId } = req.params;
    
    if (!roomId || !recordingId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Room ID and Recording ID are required' 
      });
    }
    
    const recording = await Recording.findOne({ 
      _id: recordingId,
      roomId 
    });
    
    if (!recording) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found' 
      });
    }
    
    const syncedRecordings = await Recording.find({
      roomId,
      _id: { $ne: recordingId },
      $or: [
        { 
          startedAt: { 
            $lte: recording.finishedAt 
          }, 
          finishedAt: { 
            $gte: recording.startedAt 
          } 
        }
      ]
    }).select('-chunks');
    
    res.status(200).json({
      success: true,
      recording: {
        id: recording._id,
        roomId: recording.roomId,
        userId: recording.userId,
        userName: recording.userName,
        title: displayTitle(recording),
        startedAt: recording.startedAt,
        finishedAt: recording.finishedAt,
        totalDuration: recording.totalDuration,
        totalSize: recording.totalSize,
        isMerged: !!recording.isMerged,
        mergedFilePath: recording.mergedFilePath,
        transcript: recording.transcript || null,
        showNotes: recording.showNotes || null,
        chunks: recording.chunks ? recording.chunks.map(chunk => ({
          index: chunk.chunkIndex,
          startTime: chunk.startTime,
          endTime: chunk.endTime,
          fileName: chunk.fileName,
          size: chunk.fileSize
        })) : [],
        syncedRecordings: syncedRecordings.map(rec => ({
          id: rec._id,
          userId: rec.userId,
          userName: rec.userName,
          title: displayTitle(rec),
          startedAt: rec.startedAt,
          finishedAt: rec.finishedAt,
          totalDuration: rec.totalDuration,
          isMerged: !!rec.isMerged
        }))
      }
    });
  } catch (error) {
    console.error('Error getting recording details:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to get recording details',
      error: error.message
    });
  }
});

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let cleanupTimer = null;

/**
 * Scheduled maintenance job:
 * - clears expired share links (preserving Recording documents)
 * - clears expired guest invite tokens
 * - deletes expired or empty rooms older than 24h
 * - deletes orphan chunk files with no matching Recording document
 * - prunes expired RevokedToken denylist entries
 */
async function runCleanupJob(now = new Date()) {
  const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const expiredShareResult = await Recording.updateMany(
    { shareExpiresAt: { $lte: now }, shareToken: { $exists: true } },
    { $unset: { shareToken: 1, shareExpiresAt: 1 } }
  );

  const expiredInviteResult = await Room.updateMany(
    { guestInviteExpiresAt: { $lte: now }, guestInviteId: { $ne: null } },
    { $set: { guestInviteId: null, guestInviteExpiresAt: null } }
  );

  const staleRooms = await Room.find({
    $or: [
      { createdAt: { $lt: cutoff24h } },
      { active: false, createdAt: { $lt: cutoff24h } },
      { 'participants.0': { $exists: false }, createdAt: { $lt: cutoff24h } }
    ]
  }).select('roomId');
  const deletedRoomIds = staleRooms.map(r => r.roomId);
  for (const rid of deletedRoomIds) {
    roomAutoRecordingActive.delete(rid);
  }
  const deletedRoomsResult = deletedRoomIds.length > 0
    ? await Room.deleteMany({ _id: { $in: staleRooms.map(r => r._id) } })
    : { deletedCount: 0 };

  // Orphan chunk files: files in uploads/<roomId>/ whose filename indicates
  // a chunk (or unreferenced file) not referenced by any live Recording.
  const recordings = await Recording.find({}).select('roomId chunks');
  const referencedChunkPaths = new Set();
  for (const rec of recordings) {
    const roomDir = path.resolve(uploadsDir, sanitizeId(rec.roomId) || 'default');
    for (const chunk of (rec.chunks || [])) {
      const safeName = sanitizeFileName(chunk.fileName);
      if (safeName) {
        referencedChunkPaths.add(path.resolve(roomDir, safeName));
      }
      if (typeof chunk.filePath === 'string' && chunk.filePath) {
        referencedChunkPaths.add(path.resolve(chunk.filePath));
      }
    }
  }

  let deletedOrphanChunks = 0;
  if (fs.existsSync(uploadsDir)) {
    const entries = fs.readdirSync(uploadsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === 'merged') continue;
      const roomDir = path.resolve(uploadsDir, entry.name);
      if (!isSafePath(uploadsDir, roomDir)) continue;
      const files = fs.readdirSync(roomDir, { withFileTypes: true });
      for (const fileEntry of files) {
        if (!fileEntry.isFile()) continue;
        const name = fileEntry.name;
        // Never touch merged masters, mixdowns, composed room outputs, or non-chunk files
        const isChunkFile = /-chunk-\d+\./i.test(name);
        if (!isChunkFile) continue;
        const fullPath = path.resolve(roomDir, name);
        if (!isSafePath(uploadsDir, fullPath)) continue;
        if (!referencedChunkPaths.has(fullPath)) {
          try {
            fs.rmSync(fullPath, { force: true });
            deletedOrphanChunks += 1;
          } catch (err) {
            console.error(`Cleanup: failed to remove orphan chunk ${fullPath}:`, err);
          }
        }
      }
    }
  }

  const prunedTokensResult = await RevokedToken.deleteMany({ expiresAt: { $lte: now } });

  const summary = {
    clearedShareLinks: expiredShareResult.modifiedCount || 0,
    clearedGuestInvites: expiredInviteResult.modifiedCount || 0,
    deletedRooms: deletedRoomsResult.deletedCount || 0,
    deletedOrphanChunks,
    prunedRevokedTokens: prunedTokensResult.deletedCount || 0
  };
  console.log('[CleanupJob] Completed:', summary);
  return summary;
}

// Startup sequence: verify env, ffmpeg, mongo before serving (S-B1)
async function startServer() {
  try {
    // 1. Verify MONGO_URI
    if (!process.env.MONGO_URI) {
      console.error('Fatal: MONGO_URI is missing from environment variables (.env)');
      process.exit(1);
    }

    // 2. Verify ffmpeg on PATH
    try {
      execSync('ffmpeg -version', { stdio: 'ignore' });
      console.log('FFmpeg detected on PATH');
    } catch (ffmpegErr) {
      console.error('Fatal: FFmpeg is not found on PATH or failed to execute.');
      process.exit(1);
    }

    // 3. Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    // Clear any legacy explicit shareToken: null fields so MongoDB's sparse unique
    // index skips unshared recordings rather than colliding on null.
    await Recording.updateMany({ shareToken: { $type: 'null' } }, { $unset: { shareToken: 1 } });

    // 4. Start scheduled hourly cleanup job
    if (cleanupTimer) clearInterval(cleanupTimer);
    cleanupTimer = setInterval(() => {
      runCleanupJob().catch(err => console.error('Cleanup job error:', err));
    }, CLEANUP_INTERVAL_MS);

    // 5. Start HTTP & Socket server
    const PORT = process.env.PORT || 5000;
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = {
  app,
  server,
  io,
  startServer,
  runCleanupJob,
  ensureAudioMixdown,
  ensureAudioWav,
  formatDefaultRecordingTitle,
  displayTitle
};

