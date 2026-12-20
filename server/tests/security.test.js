const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFile } = require('node:child_process');
const util = require('node:util');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const execFilePromise = util.promisify(execFile);
const serverDir = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(serverDir, '.env') });

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Room = require('../models/Room');
const Recording = require('../models/Recording');
const RevokedToken = require('../models/RevokedToken');

const TEST_PORT = 5077;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const ALLOWED_ORIGIN = 'http://localhost:3000';
const DISALLOWED_ORIGIN = 'https://evil.example.com';
const uploadsDir = path.join(serverDir, 'uploads');

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const roomId = `sec-room-${runId}`;
const otherRoomId = `sec-other-${runId}`;
const recId = `sec-rec-${runId}`;
const otherRecId = `sec-rec2-${runId}`;
const ownerId = `sec-owner-${runId}`;
const nonOwnerId = `sec-nonowner-${runId}`;
const testSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

let ownerJwt;
let otherJwt;
let revokeJwt;
let guestInviteToken;
let guestDisabledToken;
let serverProc;
let serverLogs = '';
let sampleWebmPath;

const guestInviteId = `inv-${runId}`;
const guestDisabledInviteId = `inv-dis-${runId}`;

function signSession(sub, name, email) {
  return jwt.sign({ sub, name, email, picture: '' }, testSecret, { expiresIn: '1h' });
}

function signInvite(targetRoomId, jti) {
  return jwt.sign({ type: 'guest-invite', roomId: targetRoomId, jti }, testSecret, { expiresIn: '1h' });
}

async function waitForHealth(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'ok' && json.db === 'connected') return json;
      }
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server health timed out. Logs:\n${serverLogs}`);
}

async function createSampleWebm(outPath) {
  await execFilePromise('ffmpeg', [
    '-y',
    '-f', 'lavfi', '-i', 'testsrc=duration=1:size=320x240:rate=15',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1',
    '-c:v', 'libvpx', '-b:v', '150k',
    '-c:a', 'libopus',
    outPath
  ]);
}

describe('VartaCast Backend Security & Contract Baseline', () => {
  before(async () => {
    assert.ok(process.env.MONGO_URI, 'MONGO_URI must be set to run integration tests');
    await mongoose.connect(process.env.MONGO_URI);

    ownerJwt = signSession(ownerId, 'Sec Owner', 'owner@test.local');
    otherJwt = signSession(nonOwnerId, 'Sec Other', 'other@test.local');
    revokeJwt = signSession(`sec-rev-${runId}`, 'Sec Revoke', 'rev@test.local');
    guestInviteToken = signInvite(roomId, guestInviteId);
    guestDisabledToken = signInvite(otherRoomId, guestDisabledInviteId);

    const roomDir = path.join(uploadsDir, roomId);
    fs.mkdirSync(roomDir, { recursive: true });
    sampleWebmPath = path.join(roomDir, `${recId}_merged.webm`);
    await createSampleWebm(sampleWebmPath);

    await Room.create({
      roomId,
      title: 'Security Test Studio',
      hostId: 'sec-host-sock',
      hostUserId: ownerId,
      participants: [],
      settings: { maxParticipants: 10, autoRecording: false, allowGuestRecording: true, hostOnlyChat: false },
      guestInviteId,
      guestInviteExpiresAt: new Date(Date.now() + 60 * 60 * 1000)
    });

    await Room.create({
      roomId: otherRoomId,
      title: 'Guest Disabled Studio',
      hostId: 'sec-host-sock-2',
      hostUserId: ownerId,
      participants: [],
      settings: { maxParticipants: 10, autoRecording: false, allowGuestRecording: false, hostOnlyChat: false },
      guestInviteId: guestDisabledInviteId,
      guestInviteExpiresAt: new Date(Date.now() + 60 * 60 * 1000)
    });

    await Recording.create({
      _id: recId,
      roomId,
      title: 'Security Test Recording',
      userId: ownerId,
      userName: 'Sec Owner',
      startedAt: new Date(),
      finishedAt: new Date(),
      isComplete: true,
      isMerged: true,
      mergedFilePath: sampleWebmPath,
      totalDuration: 1000,
      totalSize: fs.statSync(sampleWebmPath).size,
      chunks: []
    });

    await Recording.create({
      _id: otherRecId,
      roomId,
      title: 'Second Recording',
      userId: ownerId,
      userName: 'Sec Owner',
      startedAt: new Date(),
      finishedAt: new Date(),
      isComplete: true,
      isMerged: false,
      totalDuration: 1000,
      totalSize: 0,
      chunks: []
    });

    serverProc = spawn(process.execPath, ['index.js'], {
      cwd: serverDir,
      env: {
        ...process.env,
        PORT: String(TEST_PORT),
        JWT_SECRET: testSecret,
        CLIENT_ORIGIN: `${ALLOWED_ORIGIN},http://127.0.0.1:3000`
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    serverProc.stdout.on('data', (d) => { serverLogs += d.toString(); });
    serverProc.stderr.on('data', (d) => { serverLogs += d.toString(); });

    await waitForHealth();
  });

  after(async () => {
    try {
      if (serverProc && !serverProc.killed) {
        serverProc.kill('SIGTERM');
        await new Promise((r) => setTimeout(r, 400));
      }
      await Recording.deleteMany({ roomId: { $in: [roomId, otherRoomId] } });
      await Room.deleteMany({ roomId: { $in: [roomId, otherRoomId] } });
      await RevokedToken.deleteMany({ token: crypto.createHash('sha256').update(revokeJwt).digest('hex') });
      const roomDir = path.join(uploadsDir, roomId);
      if (fs.existsSync(roomDir)) fs.rmSync(roomDir, { recursive: true, force: true });
      const otherDir = path.join(uploadsDir, otherRoomId);
      if (fs.existsSync(otherDir)) fs.rmSync(otherDir, { recursive: true, force: true });
      await mongoose.disconnect();
    } catch (_) {}
  });

  it('health endpoint is DB-aware and returns helmet headers', async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.db, 'connected');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  it('enforces CORS allowlist and never emits wildcard *', async () => {
    const allowedRes = await fetch(`${BASE_URL}/api/health`, {
      headers: { Origin: ALLOWED_ORIGIN }
    });
    assert.equal(allowedRes.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN);
    assert.notEqual(allowedRes.headers.get('access-control-allow-origin'), '*');

    const deniedRes = await fetch(`${BASE_URL}/api/health`, {
      headers: { Origin: DISALLOWED_ORIGIN }
    });
    assert.equal(deniedRes.headers.get('access-control-allow-origin'), null);
  });

  it('auth rejects missing/invalid tokens and revokes JWT on logout with SHA-256 hash', async () => {
    assert.equal((await fetch(`${BASE_URL}/api/auth/me`)).status, 401);
    assert.equal((await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: 'Bearer not-a-jwt' }
    })).status, 401);

    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${revokeJwt}` }
    });
    assert.equal(meRes.status, 200);

    const outRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${revokeJwt}` }
    });
    assert.equal(outRes.status, 200);

    const hash = crypto.createHash('sha256').update(revokeJwt).digest('hex');
    const doc = await RevokedToken.findOne({ token: hash }).lean();
    assert.ok(doc, 'Revoked token must be stored as SHA-256 hash');
    assert.equal(doc.token.length, 64);

    assert.equal((await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${revokeJwt}` }
    })).status, 401);
  });

  it('rejects session JWT in ?token= query string everywhere and enforces scoped mediaToken', async () => {
    // Session JWT in query string rejected on API and stream/download endpoints
    assert.equal((await fetch(`${BASE_URL}/api/recordings?token=${encodeURIComponent(ownerJwt)}`)).status, 401);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/stream/${roomId}/${recId}_merged.webm?token=${encodeURIComponent(ownerJwt)}`)).status, 401);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/download/${recId}?token=${encodeURIComponent(ownerJwt)}`)).status, 401);

    // Non-owner cannot mint media token
    const deniedMint = await fetch(`${BASE_URL}/api/recordings/${recId}/media-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherJwt}` }
    });
    assert.equal(deniedMint.status, 403);

    // Owner mints short-lived scoped mediaToken
    const mintRes = await fetch(`${BASE_URL}/api/recordings/${recId}/media-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerJwt}` }
    });
    assert.equal(mintRes.status, 200);
    const { mediaToken } = await mintRes.json();
    assert.ok(mediaToken);

    // Media token works ONLY on its exact recording media route, never on general API
    assert.equal((await fetch(`${BASE_URL}/api/recordings/stream/${roomId}/${recId}_merged.webm?mediaToken=${encodeURIComponent(mediaToken)}`)).status, 200);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/download/${otherRecId}?mediaToken=${encodeURIComponent(mediaToken)}`)).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${mediaToken}` }
    })).status, 401);
  });

  it('enforces ownership across recording endpoints', async () => {
    const asOther = { Authorization: `Bearer ${otherJwt}`, 'Content-Type': 'application/json' };
    assert.equal((await fetch(`${BASE_URL}/api/recordings/${roomId}/${recId}`, { headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/${recId}`, { method: 'PATCH', headers: asOther, body: JSON.stringify({ title: 'Hack' }) })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/${recId}`, { method: 'DELETE', headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/download/${recId}`, { headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/download-info/${recId}`, { headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/download-audio/${recId}`, { headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/download-wav/${recId}`, { headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/${recId}/share`, { method: 'POST', headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/${recId}/retry-merge`, { method: 'POST', headers: asOther })).status, 403);
    assert.equal((await fetch(`${BASE_URL}/api/recordings/stream/${roomId}/${recId}_merged.webm`, { headers: asOther })).status, 403);
  });

  it('scopes guest invites strictly to target room and allowGuestRecording', async () => {
    // Wrong room rejected
    const wrongRoom = await fetch(`${BASE_URL}/api/recordings/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-guest-invite': guestInviteToken,
        'x-room-id': otherRoomId,
        'x-guest-name': 'Guest'
      },
      body: JSON.stringify({ roomId: otherRoomId, recordingId: `bad-${runId}` })
    });
    assert.equal(wrongRoom.status, 403);

    // allowGuestRecording: false rejected
    const disabledRes = await fetch(`${BASE_URL}/api/recordings/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-guest-invite': guestDisabledToken,
        'x-room-id': otherRoomId,
        'x-guest-name': 'Guest'
      },
      body: JSON.stringify({ roomId: otherRoomId, recordingId: `dis-${runId}` })
    });
    assert.equal(disabledRes.status, 403);

    // Valid guest invite succeeds and assigns ownership to room host
    const validGuestRecId = `guest-ok-${runId}`;
    const okRes = await fetch(`${BASE_URL}/api/recordings/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-guest-invite': guestInviteToken,
        'x-room-id': roomId,
        'x-guest-name': 'Guest One'
      },
      body: JSON.stringify({ roomId, recordingId: validGuestRecId })
    });
    assert.equal(okRes.status, 200);
    const saved = await Recording.findById(validGuestRecId).lean();
    assert.equal(saved.userId, ownerId);
    assert.equal(saved.userName, 'Guest One');
  });

  it('rejects path traversal on start, stream, and chunk, strips file.path, and validates MIME', async () => {
    const asOwner = { Authorization: `Bearer ${ownerJwt}`, 'Content-Type': 'application/json' };
    const badStart = await fetch(`${BASE_URL}/api/recordings/start`, {
      method: 'POST',
      headers: asOwner,
      body: JSON.stringify({ roomId: '../etc', recordingId: '../passwd' })
    });
    assert.equal(badStart.status, 400);

    const badStream = await fetch(`${BASE_URL}/api/recordings/stream/..%2Fetc/passwd`, {
      headers: { Authorization: `Bearer ${ownerJwt}` }
    });
    assert.equal(badStream.status, 400);

    // Reject disallowed MIME type (text/html)
    const badForm = new FormData();
    badForm.append('roomId', roomId);
    badForm.append('file', new Blob(['<html></html>'], { type: 'text/html' }), 'bad.html');
    const badChunk = await fetch(`${BASE_URL}/api/recordings/chunk`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerJwt}`, 'x-room-id': roomId },
      body: badForm
    });
    assert.equal(badChunk.status, 400);

    // Reject disguised HTML uploaded as chunk-0.webm (EBML header check)
    const spoofForm = new FormData();
    spoofForm.append('roomId', roomId);
    spoofForm.append('file', new Blob(['<html></html>'], { type: 'video/webm' }), `${recId}-spoof-chunk-0.webm`);
    const spoofChunk = await fetch(`${BASE_URL}/api/recordings/chunk`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerJwt}`, 'x-room-id': roomId },
      body: spoofForm
    });
    assert.equal(spoofChunk.status, 400);

    // Valid webm chunk with Chrome-style unquoted codecs param succeeds and never leaks file.path
    const goodBytes = fs.readFileSync(sampleWebmPath);
    const goodForm = new FormData();
    goodForm.append('roomId', roomId);
    goodForm.append('file', new Blob([goodBytes], { type: 'video/webm;codecs=vp9,opus' }), `${recId}-chunk-0.webm`);
    const goodChunk = await fetch(`${BASE_URL}/api/recordings/chunk`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerJwt}`, 'x-room-id': roomId },
      body: goodForm
    });
    assert.equal(goodChunk.status, 200);
    const chunkJson = await goodChunk.json();
    assert.equal(chunkJson.file.path, undefined, 'file.path must not be exposed');
    assert.ok(chunkJson.file.filename);
  });

  it('validates HTTP Range strictly with 416 for invalid bounds and 206 for valid ranges', async () => {
    const fileSize = fs.statSync(sampleWebmPath).size;
    const headers = { Authorization: `Bearer ${ownerJwt}` };

    const okRange = await fetch(`${BASE_URL}/api/recordings/stream/${roomId}/${recId}_merged.webm`, {
      headers: { ...headers, Range: 'bytes=0-15' }
    });
    assert.equal(okRange.status, 206);
    assert.equal(okRange.headers.get('content-range'), `bytes 0-15/${fileSize}`);

    for (const bad of ['bytes=abc-def', 'bytes=-0', `bytes=${fileSize}-`, `bytes=0-${fileSize}`, 'bytes=20-10']) {
      const res = await fetch(`${BASE_URL}/api/recordings/stream/${roomId}/${recId}_merged.webm`, {
        headers: { ...headers, Range: bad }
      });
      assert.equal(res.status, 416, `Expected 416 for Range: ${bad}`);
    }
  });

  it('returns 429 when HTTP rate limit on /api/auth/google is exceeded', async () => {
    let saw429 = false;
    for (let i = 0; i < 25; i++) {
      const res = await fetch(`${BASE_URL}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      if (res.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true, 'Expected 429 after exceeding auth rate limit');
  });
});
