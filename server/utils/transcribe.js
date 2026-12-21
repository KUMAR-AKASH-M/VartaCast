const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const util = require('util');
const execFilePromise = util.promisify(execFile);
const OpenAI = require('openai');

const LOCAL_TRANSCRIBE_SCRIPT = path.resolve(__dirname, '../scripts/transcribe.py');
const LOCAL_TRANSCRIBE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const LOCAL_TRANSCRIBE_MAX_BUFFER = 50 * 1024 * 1024; // 50 MB
const LOCAL_UNAVAILABLE_MESSAGE =
  'Local transcription unavailable: install server requirements (pip install -r server/requirements.txt)';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'done', 'for', 'from', 'get',
  'got', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'him',
  'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just', 'know',
  'like', 'll', 'm', 'may', 'me', 'might', 'more', 'most', 'my', 'no', 'not',
  'now', 'of', 'off', 'ok', 'okay', 'on', 'once', 'one', 'only', 'or', 'other',
  'our', 'ours', 'out', 'over', 're', 'really', 'right', 's', 'same', 'say',
  'says', 'see', 'she', 'so', 'some', 'such', 't', 'than', 'that', 'the',
  'their', 'theirs', 'them', 'then', 'there', 'these', 'they', 'thing', 'things',
  'think', 'this', 'those', 'through', 'to', 'too', 'uh', 'um', 'under', 'up',
  'us', 've', 'very', 'want', 'was', 'we', 'well', 'were', 'what', 'when',
  'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would',
  'yeah', 'yep', 'yes', 'you', 'your', 'yours'
]);

const FILLER_WORDS = new Set([
  'uh', 'um', 'ah', 'er', 'hmm', 'mm', 'yeah', 'yep', 'yes', 'nope', 'no',
  'ok', 'okay', 'right', 'sure', 'well', 'so', 'like', 'huh', 'mhm'
]);

const KEYWORD_CUES = new Set([
  'action', 'advice', 'agree', 'agreed', 'always', 'benefit', 'build',
  'challenge', 'change', 'conclusion', 'critical', 'decide', 'decided',
  'decision', 'essential', 'example', 'finally', 'first', 'fix', 'focus',
  'goal', 'impact', 'important', 'improve', 'issue', 'key', 'launch',
  'learn', 'learned', 'lesson', 'measure', 'metric', 'metrics', 'must',
  'need', 'never', 'next', 'plan', 'problem', 'reason', 'recommend',
  'remember', 'result', 'results', 'risk', 'second', 'should', 'solution',
  'step', 'steps', 'strategy', 'summary', 'takeaway', 'third', 'tip',
  'because', 'therefore'
]);

let cachedOpenAIKey = null;
let cachedOpenAIClient = null;

function getOpenAIClient() {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    cachedOpenAIKey = null;
    cachedOpenAIClient = null;
    return null;
  }
  if (cachedOpenAIClient && cachedOpenAIKey === apiKey) {
    return cachedOpenAIClient;
  }
  cachedOpenAIKey = apiKey;
  cachedOpenAIClient = new OpenAI({ apiKey });
  return cachedOpenAIClient;
}

/**
 * Extract audio from a video file using ffmpeg
 * @param {string} videoPath
 * @returns {Promise<string>} path to the extracted mp3 file
 */
async function extractAudio(videoPath) {
  const audioPath = videoPath.replace(/\.webm|\.mp4/g, '.mp3');

  if (fs.existsSync(audioPath)) {
    return audioPath;
  }

  console.log(`Extracting audio from ${videoPath} to ${audioPath}...`);
  try {
    // Use execFile with arguments array to avoid shell injection (S-B7)
    await execFilePromise('ffmpeg', ['-y', '-i', videoPath, '-q:a', '0', '-map', 'a', audioPath]);
    return audioPath;
  } catch (error) {
    console.error('Failed to extract audio:', error);
    throw new Error('Audio extraction failed');
  }
}

function normalizeSegments(rawSegments) {
  if (!Array.isArray(rawSegments)) {
    throw new Error('Transcription output must be a JSON array of segments');
  }

  const normalized = [];
  for (const seg of rawSegments) {
    if (!seg || typeof seg !== 'object') continue;
    const text = String(seg.text || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const rawStart = Number(seg.start);
    const rawEnd = Number(seg.end);
    if (!Number.isFinite(rawStart)) continue;
    const start = Math.max(0, Math.round(rawStart));
    const end = Number.isFinite(rawEnd) ? Math.max(start, Math.round(rawEnd)) : start;
    normalized.push({ text, start, end });
  }
  return normalized;
}

async function runLocalWhisper(audioPath) {
  const pythonBin = (process.env.PYTHON_BIN || 'python3').trim() || 'python3';
  const { stdout } = await execFilePromise(
    pythonBin,
    [LOCAL_TRANSCRIBE_SCRIPT, audioPath],
    {
      timeout: LOCAL_TRANSCRIBE_TIMEOUT_MS,
      maxBuffer: LOCAL_TRANSCRIBE_MAX_BUFFER,
      env: process.env
    }
  );

  const trimmed = String(stdout || '').trim();
  if (!trimmed) {
    throw new Error('Local transcription returned empty output');
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (parseErr) {
    throw new Error(`Local transcription returned invalid JSON: ${parseErr.message}`);
  }

  return normalizeSegments(parsed);
}

/**
 * Generate a transcription using local faster-whisper first, with optional
 * fallback to OpenAI Whisper when OPENAI_API_KEY is configured.
 * Never returns mock transcript data.
 * @param {string} audioPath
 * @param {number} _totalDuration duration in milliseconds (unused; kept for call compatibility)
 * @returns {Promise<Array<{text: string, start: number, end: number}>>}
 */
async function generateTranscript(audioPath, _totalDuration = 60000) {
  let localError;
  try {
    console.log(`Transcribing ${audioPath} locally with faster-whisper...`);
    return await runLocalWhisper(audioPath);
  } catch (err) {
    localError = err;
    const stderrDetail = err && err.stderr ? ` (${String(err.stderr).trim().slice(0, 500)})` : '';
    console.warn(`Local faster-whisper transcription failed: ${err.message}${stderrDetail}`);
  }

  const openai = getOpenAIClient();
  if (!openai) {
    const error = new Error(LOCAL_UNAVAILABLE_MESSAGE);
    error.cause = localError;
    throw error;
  }

  try {
    console.log(`Falling back to OpenAI Whisper API for ${audioPath}...`);
    const fileStream = fs.createReadStream(audioPath);

    const response = await openai.audio.transcriptions.create({
      file: fileStream,
      model: 'whisper-1',
      response_format: 'verbose_json',
      timestamp_granularities: ['segment']
    });

    // Source/mixdown audio is cached and kept on disk; never delete it after transcription.
    if (Array.isArray(response.segments)) {
      return normalizeSegments(
        response.segments.map((seg) => ({
          text: seg.text,
          start: Number(seg.start) * 1000,
          end: Number(seg.end) * 1000
        }))
      );
    }

    return [];
  } catch (error) {
    console.error('OpenAI Transcription failed:', error);
    throw new Error('Transcription failed');
  }
}

function formatTimestamp(ms) {
  const totalSeconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function tokenizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ''))
    .filter(Boolean);
}

function isMeaningfulSentence(text) {
  const cleaned = String(text || '').trim();
  if (cleaned.length < 20) return false;
  const words = tokenizeWords(cleaned);
  if (words.length < 4) return false;
  const nonFillerCount = words.filter((w) => !FILLER_WORDS.has(w)).length;
  return nonFillerCount >= 3;
}

function truncateAtWord(text, maxLength) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  const sliced = cleaned.slice(0, maxLength - 3);
  const lastSpace = sliced.lastIndexOf(' ');
  const boundary = lastSpace > Math.floor(maxLength * 0.5) ? lastSpace : sliced.length;
  return `${sliced.slice(0, boundary).replace(/[,;:\s]+$/, '')}...`;
}

function chooseChapterBucketMs(spanMs) {
  const candidates = [30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 1_800_000];
  for (const bucketMs of candidates) {
    if (Math.ceil(Math.max(1, spanMs) / bucketMs) <= 8) {
      return bucketMs;
    }
  }
  return Math.ceil(spanMs / 8);
}

function extractSentences(segments) {
  const sentences = [];
  let idx = 0;
  for (const seg of segments) {
    const parts = seg.text
      .split(/(?<=[.!?])\s+/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    for (const text of parts) {
      sentences.push({ idx: idx++, text, start: seg.start });
    }
  }
  return sentences;
}

/**
 * Generate deterministic extractive show notes strictly from a real transcript.
 * Never fabricates or mocks content.
 * @param {Array<{text: string, start: number, end: number}>} transcript
 * @returns {string} Markdown formatted show notes
 */
function generateExtractiveShowNotes(transcript) {
  if (!Array.isArray(transcript) || transcript.length === 0) {
    return 'No transcript available to generate show notes.';
  }

  const segments = transcript
    .filter((seg) => seg && typeof seg === 'object')
    .map((seg) => ({
      text: String(seg.text || '').replace(/\s+/g, ' ').trim(),
      start: Number.isFinite(Number(seg.start)) ? Math.max(0, Number(seg.start)) : 0,
      end: Number.isFinite(Number(seg.end)) ? Math.max(0, Number(seg.end)) : 0
    }))
    .filter((seg) => seg.text.length > 0);

  if (segments.length === 0) {
    return 'No transcript available to generate show notes.';
  }

  const allSentences = extractSentences(segments);
  const meaningfulSentences = allSentences.filter((s) => isMeaningfulSentence(s.text));
  const candidatePool = meaningfulSentences.length > 0 ? meaningfulSentences : allSentences;

  // Summary: first 1–3 meaningful sentences from the transcript.
  const summaryParts = [];
  let summaryLength = 0;
  for (const sent of candidatePool) {
    if (summaryParts.length >= 3) break;
    if (summaryParts.length >= 1 && summaryLength >= 280) break;
    summaryParts.push(sent.text);
    summaryLength += sent.text.length + 1;
  }
  const summary = truncateAtWord(summaryParts.join(' '), 450);

  // Chapters: group actual segments into time buckets with real snippets.
  const baseStart = segments[0].start;
  const maxEnd = segments.reduce((acc, seg) => Math.max(acc, seg.end || seg.start), baseStart);
  const spanMs = Math.max(0, maxEnd - baseStart);
  const bucketMs = chooseChapterBucketMs(spanMs);

  const buckets = new Map();
  for (const seg of segments) {
    const bucketIdx = Math.floor((seg.start - baseStart) / bucketMs);
    if (!buckets.has(bucketIdx)) {
      buckets.set(bucketIdx, []);
    }
    buckets.get(bucketIdx).push(seg);
  }

  const chapterLines = Array.from(buckets.keys())
    .sort((a, b) => a - b)
    .map((bucketIdx) => {
      const bucketSegs = buckets.get(bucketIdx);
      const chosen = bucketSegs.find((s) => isMeaningfulSentence(s.text)) || bucketSegs[0];
      return `- **${formatTimestamp(chosen.start)}** - ${truncateAtWord(chosen.text, 90)}`;
    });

  // Key Takeaways: rank unique sentences by substantive length, keyword cues, and recurring topic terms.
  const termCounts = new Map();
  for (const sent of candidatePool) {
    for (const word of tokenizeWords(sent.text)) {
      if (word.length < 3 || STOPWORDS.has(word)) continue;
      termCounts.set(word, (termCounts.get(word) || 0) + 1);
    }
  }

  const seenNormalized = new Set();
  const uniqueCandidates = [];
  for (const sent of candidatePool) {
    const norm = sent.text.toLowerCase();
    if (seenNormalized.has(norm)) continue;
    seenNormalized.add(norm);
    uniqueCandidates.push(sent);
  }

  const scored = uniqueCandidates.map((sent) => {
    const words = tokenizeWords(sent.text);
    const lengthScore = Math.min(words.length, 35) * 0.6;
    const distinctContent = new Set(words.filter((w) => w.length >= 3 && !STOPWORDS.has(w)));
    let keywordScore = 0;
    let topicScore = 0;
    for (const word of distinctContent) {
      if (KEYWORD_CUES.has(word)) keywordScore += 3;
      const freq = termCounts.get(word) || 0;
      if (freq >= 2) topicScore += Math.min(freq, 5) * 0.5;
    }
    const leadPenalty = sent.idx === 0 && uniqueCandidates.length > 4 ? 2 : 0;
    return {
      ...sent,
      score: lengthScore + keywordScore + topicScore - leadPenalty
    };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const takeawayCount = Math.min(5, scored.length);
  const keyTakeaways = scored
    .slice(0, takeawayCount)
    .sort((a, b) => a.idx - b.idx)
    .map((item) => `- ${truncateAtWord(item.text, 240)}`);

  return [
    '## Show Notes',
    '',
    '### Summary',
    summary,
    '',
    '### Chapters',
    ...chapterLines,
    '',
    '### Key Takeaways',
    ...keyTakeaways
  ].join('\n');
}

/**
 * Generate show notes from a transcript using OpenAI when OPENAI_API_KEY is
 * set, otherwise deriving extractive notes directly from the real transcript.
 * @param {Array<{text: string, start: number, end: number}>} transcript
 * @returns {Promise<string>} Markdown formatted show notes
 */
async function generateShowNotes(transcript) {
  if (!Array.isArray(transcript) || transcript.length === 0) {
    return 'No transcript available to generate show notes.';
  }

  const openai = getOpenAIClient();
  if (!openai) {
    console.log('No OPENAI_API_KEY found, generating extractive show notes from transcript.');
    return generateExtractiveShowNotes(transcript);
  }

  try {
    const formattedTranscript = transcript
      .map((t) => `[${formatTimestamp(t.start)}] ${String(t.text || '').trim()}`)
      .join('\n');

    const response = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content:
            'You are an expert podcast producer. Create professional show notes from the provided transcript. Include a short summary, bulleted chapters (with timestamps), and 3-5 key takeaways. Use Markdown format.'
        },
        {
          role: 'user',
          content: formattedTranscript
        }
      ]
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error('OpenAI Show Notes generation failed:', error);
    throw new Error('Show Notes generation failed');
  }
}

module.exports = {
  extractAudio,
  generateTranscript,
  generateShowNotes,
  generateExtractiveShowNotes,
  LOCAL_UNAVAILABLE_MESSAGE
};
