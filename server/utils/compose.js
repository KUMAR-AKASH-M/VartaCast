const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const util = require('util');
const execFilePromise = util.promisify(execFile);
const Recording = require('../models/Recording');
const Room = require('../models/Room');

const uploadsDir = path.join(__dirname, '..', 'uploads');
const MAX_COMPOSE_PARTICIPANTS = 10;
const EBML_MAGIC = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

function hasEbmlHeader(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, header, 0, 4, 0);
    return bytesRead === 4 && header.equals(EBML_MAGIC);
  } finally {
    fs.closeSync(fd);
  }
}

function joinFilesSequentially(inputPaths, outputPath) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(outputPath);
    out.on('error', reject);
    out.on('finish', resolve);

    let idx = 0;
    const pipeNext = () => {
      if (idx >= inputPaths.length) {
        out.end();
        return;
      }
      const rs = fs.createReadStream(inputPaths[idx++]);
      rs.on('error', (err) => out.destroy(err));
      rs.on('end', pipeNext);
      rs.pipe(out, { end: false });
    };
    pipeNext();
  });
}

function sanitizePathSegment(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[^a-zA-Z0-9_-]/g, '');
}

function isInsideUploads(targetPath) {
  const resolvedBase = path.resolve(uploadsDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep) || resolvedTarget === resolvedBase;
}

/**
 * Inspect a media file for video/audio streams and duration via ffprobe (execFile array).
 * @param {string} filePath
 * @returns {Promise<{hasVideo: boolean, hasAudio: boolean, durationSec: number}>}
 */
async function probeMediaStreams(filePath) {
  const { stdout } = await execFilePromise('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type:format=duration',
    '-of', 'json',
    filePath
  ]);
  const parsed = JSON.parse(stdout || '{}');
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const hasVideo = streams.some(s => s && s.codec_type === 'video');
  const hasAudio = streams.some(s => s && s.codec_type === 'audio');
  const rawDur = parseFloat(parsed?.format?.duration);
  const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 1;
  return { hasVideo, hasAudio, durationSec };
}

/**
 * Concatenates individual chunks of a single recording into one file using ffmpeg execFile.
 * Never falls back to raw byte concatenation: on failure, isMerged remains false and an error is thrown.
 * @param {string} roomId
 * @param {string} recordingId
 * @returns {Promise<string>} Path to the merged file
 */
async function mergeChunks(roomId, recordingId) {
  const safeRoomId = sanitizePathSegment(roomId) || 'default';
  const safeRecordingId = sanitizePathSegment(recordingId);
  if (!safeRecordingId) {
    throw new Error('Invalid recording ID for merge');
  }

  const recording = await Recording.findOne({ _id: recordingId, roomId });
  if (!recording) {
    throw new Error('Recording not found');
  }
  if (!recording.chunks || recording.chunks.length === 0) {
    throw new Error('No chunks found for recording');
  }

  const sortedChunks = [...recording.chunks].sort((a, b) => a.chunkIndex - b.chunkIndex);
  const roomDir = path.join(uploadsDir, safeRoomId);
  if (!isInsideUploads(roomDir)) {
    throw new Error('Invalid room upload directory');
  }
  if (!fs.existsSync(roomDir)) {
    fs.mkdirSync(roomDir, { recursive: true });
  }

  const concatFilePath = path.join(roomDir, `${safeRecordingId}_concat.txt`);
  const tempJoinedPath = path.join(roomDir, `${safeRecordingId}_joined.webm`);
  const outputFilePath = path.join(roomDir, `${safeRecordingId}_merged.webm`);
  if (!isInsideUploads(concatFilePath) || !isInsideUploads(tempJoinedPath) || !isInsideUploads(outputFilePath)) {
    throw new Error('Invalid merge output path');
  }

  const missingChunks = [];
  const concatLines = [];
  const chunkDiskPaths = [];
  for (const chunk of sortedChunks) {
    const safeChunkName = path.basename(String(chunk.fileName || '')).replace(/[^a-zA-Z0-9_.-]/g, '');
    if (!safeChunkName) {
      missingChunks.push(`chunk-${chunk.chunkIndex}`);
      continue;
    }
    const chunkDiskPath = path.join(roomDir, safeChunkName);
    if (!isInsideUploads(chunkDiskPath) || !fs.existsSync(chunkDiskPath)) {
      missingChunks.push(safeChunkName);
      continue;
    }
    const escapedName = safeChunkName.replace(/'/g, "'\\''");
    concatLines.push(`file '${escapedName}'`);
    chunkDiskPaths.push(chunkDiskPath);
  }

  if (concatLines.length === 0 || missingChunks.length > 0) {
    recording.isMerged = false;
    recording.mergeStatus = 'failed';
    recording.mergeError = `Missing recording chunk files for merge: ${missingChunks.join(', ') || 'none found'}`.slice(0, 300);
    recording.mergedFilePath = undefined;
    await recording.save();
    throw new Error(recording.mergeError);
  }

  // A single MediaRecorder.start(timeslice) produces one WebM byte stream where only
  // chunk 0 has the EBML header (1A 45 DF A3) and subsequent chunks are continuation bytes.
  // ffmpeg's concat demuxer drops continuation chunks after chunk 0, so join them sequentially
  // and remux via ffmpeg to rebuild duration/cues metadata. Standalone WebM chunks use concat.
  const isTimeslicedStream = chunkDiskPaths.length > 1 && !chunkDiskPaths.every(hasEbmlHeader);

  console.log(`Starting merge for recording ${recordingId} (${chunkDiskPaths.length} chunk(s), mode=${isTimeslicedStream ? 'timeslice-remux' : 'concat'})...`);
  try {
    if (isTimeslicedStream) {
      await joinFilesSequentially(chunkDiskPaths, tempJoinedPath);
      await execFilePromise('ffmpeg', [
        '-y',
        '-i', tempJoinedPath,
        '-c', 'copy',
        outputFilePath
      ]);
    } else {
      fs.writeFileSync(concatFilePath, `${concatLines.join('\n')}\n`);
      await execFilePromise('ffmpeg', [
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', concatFilePath,
        '-c', 'copy',
        outputFilePath
      ]);
    }

    if (!fs.existsSync(outputFilePath) || fs.statSync(outputFilePath).size === 0) {
      throw new Error('FFmpeg produced no merged output file');
    }

    recording.mergedFilePath = outputFilePath;
    recording.isMerged = true;
    recording.mergeStatus = 'merged';
    recording.mergeError = null;
    await recording.save();
    console.log(`Successfully merged recording ${recordingId}`);
    return outputFilePath;
  } catch (err) {
    console.error(`Error merging with ffmpeg for ${recordingId}:`, err);
    if (fs.existsSync(outputFilePath)) {
      try { fs.unlinkSync(outputFilePath); } catch (_) {}
    }
    recording.isMerged = false;
    recording.mergeStatus = 'failed';
    recording.mergeError = String(err?.message || 'Merge failed').slice(0, 300);
    recording.mergedFilePath = undefined;
    await recording.save();
    throw err;
  } finally {
    if (fs.existsSync(concatFilePath)) {
      try { fs.unlinkSync(concatFilePath); } catch (_) {}
    }
    if (fs.existsSync(tempJoinedPath)) {
      try { fs.unlinkSync(tempJoinedPath); } catch (_) {}
    }
  }
}

function computeGridDimensions(count) {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 9) return { cols: 3, rows: 3 };
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  return { cols, rows };
}

/**
 * Composes multiple user recordings from a room into a single grid video (up to maxParticipants = 10).
 * Handles mixed audio-only, video-only, and audio+video tracks without failing.
 * Uses ffmpeg via execFile argument arrays only.
 * @param {string} roomId
 * @returns {Promise<string>} Path to the composed file
 */
async function composeRoom(roomId) {
  const safeRoomId = sanitizePathSegment(roomId) || 'default';
  const mergedCandidates = await Recording.find({ roomId, isMerged: true }).sort({ startedAt: 1 });
  const recordings = mergedCandidates
    .filter(rec => rec.mergedFilePath && fs.existsSync(rec.mergedFilePath))
    .slice(0, MAX_COMPOSE_PARTICIPANTS);

  if (recordings.length === 0) {
    throw new Error('No merged recordings found in this room to compose');
  }

  const roomDir = path.join(uploadsDir, safeRoomId);
  if (!isInsideUploads(roomDir)) {
    throw new Error('Invalid room directory for composition');
  }
  if (!fs.existsSync(roomDir)) {
    fs.mkdirSync(roomDir, { recursive: true });
  }
  const outputFilePath = path.join(roomDir, `composed_${safeRoomId}_${Date.now()}.mp4`);
  if (!isInsideUploads(outputFilePath)) {
    throw new Error('Invalid composition output path');
  }

  const probes = await Promise.all(recordings.map(rec => probeMediaStreams(rec.mergedFilePath)));
  const hasAnyVideo = probes.some(p => p.hasVideo);
  const audioIndices = probes
    .map((p, idx) => (p.hasAudio ? idx : -1))
    .filter(idx => idx >= 0);

  if (!hasAnyVideo && audioIndices.length === 0) {
    throw new Error('No usable audio or video streams found in merged recordings');
  }

  const args = ['-y'];
  for (const rec of recordings) {
    args.push('-i', rec.mergedFilePath);
  }

  if (recordings.length === 1) {
    const only = probes[0];
    if (only.hasVideo) {
      args.push('-map', '0:v:0');
      args.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '22', '-pix_fmt', 'yuv420p');
    } else {
      args.push('-vn');
    }
    if (only.hasAudio) {
      args.push('-map', '0:a:0', '-c:a', 'aac');
    } else {
      args.push('-an');
    }
    args.push(outputFilePath);
  } else if (!hasAnyVideo) {
    // All participants recorded audio-only: mix audio streams cleanly into an MP4 audio master.
    const filterParts = [];
    if (audioIndices.length === 1) {
      filterParts.push(`[${audioIndices[0]}:a]anull[a]`);
    } else {
      const inputs = audioIndices.map(idx => `[${idx}:a]`).join('');
      filterParts.push(`${inputs}amix=inputs=${audioIndices.length}:duration=longest:normalize=0[a]`);
    }
    args.push('-filter_complex', filterParts.join(';'));
    args.push('-map', '[a]', '-vn', '-c:a', 'aac');
    args.push(outputFilePath);
  } else {
    const n = recordings.length;
    const { cols, rows } = computeGridDimensions(n);
    const cellW = Math.floor(1920 / cols / 2) * 2;
    const cellH = Math.floor(1080 / rows / 2) * 2;
    const maxDuration = Math.max(...probes.map(p => p.durationSec), 1);
    const durStr = maxDuration.toFixed(3);

    const filterParts = [];
    const tileLabels = [];
    const layoutCoords = [];

    for (let i = 0; i < n; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      layoutCoords.push(`${col * cellW}_${row * cellH}`);

      if (probes[i].hasVideo) {
        filterParts.push(
          `[${i}:v]fps=25,scale=${cellW}:${cellH}:force_original_aspect_ratio=decrease,pad=${cellW}:${cellH}:(ow-iw)/2:(oh-ih)/2,setsar=1[v${i}]`
        );
      } else {
        // Audio-only track gets a dark studio placeholder tile so video composition never fails.
        filterParts.push(
          `color=c=0x111827:s=${cellW}x${cellH}:r=25:d=${durStr}[v${i}]`
        );
      }
      tileLabels.push(`[v${i}]`);
    }

    filterParts.push(`${tileLabels.join('')}xstack=inputs=${n}:layout=${layoutCoords.join('|')}:fill=black[v]`);

    if (audioIndices.length === 1) {
      filterParts.push(`[${audioIndices[0]}:a]anull[a]`);
    } else if (audioIndices.length > 1) {
      const audioInputs = audioIndices.map(idx => `[${idx}:a]`).join('');
      filterParts.push(`${audioInputs}amix=inputs=${audioIndices.length}:duration=longest:normalize=0[a]`);
    }

    args.push('-filter_complex', filterParts.join(';'));
    args.push('-map', '[v]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '22', '-pix_fmt', 'yuv420p');
    if (audioIndices.length > 0) {
      args.push('-map', '[a]', '-c:a', 'aac');
    } else {
      args.push('-an');
    }
    args.push(outputFilePath);
  }

  console.log(`Starting composition for room ${roomId} (${recordings.length} track(s))...`);
  try {
    await execFilePromise('ffmpeg', args);
    await Room.updateOne(
      { roomId },
      { $set: { composedVideoPath: outputFilePath, isComposed: true } }
    );
    console.log(`Successfully composed room ${roomId}: ${outputFilePath}`);
    return outputFilePath;
  } catch (err) {
    console.error(`Error composing room ${roomId}:`, err);
    if (fs.existsSync(outputFilePath)) {
      try { fs.unlinkSync(outputFilePath); } catch (_) {}
    }
    throw err;
  }
}

module.exports = {
  mergeChunks,
  composeRoom
};
