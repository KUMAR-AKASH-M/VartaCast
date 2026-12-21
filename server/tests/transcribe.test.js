const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const util = require('node:util');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const execFilePromise = util.promisify(execFile);

const {
  generateTranscript,
  generateShowNotes,
  generateExtractiveShowNotes,
  LOCAL_UNAVAILABLE_MESSAGE
} = require('../utils/transcribe');

const TRANSCRIBE_SCRIPT = path.resolve(__dirname, '../scripts/transcribe.py');
const EXPECTED_UNAVAILABLE_MSG =
  'Local transcription unavailable: install server requirements (pip install -r server/requirements.txt)';

const OLD_MOCK_PHRASES = [
  'Riverside',
  'IndexedDB',
  'wavesurfer.js',
  'scalable applications',
  'OpenAI Whisper'
];

const tempDirs = [];
function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vartacast-transcribe-test-'));
  tempDirs.push(dir);
  return dir;
}

function withEnv(overrides, fn) {
  const prev = {};
  for (const key of Object.keys(overrides)) {
    prev[key] = Object.prototype.hasOwnProperty.call(process.env, key)
      ? process.env[key]
      : undefined;
    if (overrides[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = overrides[key];
    }
  }
  const restore = () => {
    for (const key of Object.keys(prev)) {
      if (prev[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = prev[key];
      }
    }
  };
  return Promise.resolve()
    .then(fn)
    .finally(restore);
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Transcription & Extractive Show Notes (no DB / no model download)', () => {
  it('exports the exact honest unavailable error message', () => {
    assert.equal(LOCAL_UNAVAILABLE_MESSAGE, EXPECTED_UNAVAILABLE_MSG);
  });

  it('throws honest error when local python is unavailable and OPENAI_API_KEY is unset (never mocks)', async () => {
    await withEnv(
      { PYTHON_BIN: '/nonexistent/python-binary-for-test', OPENAI_API_KEY: undefined },
      async () => {
        await assert.rejects(
          () => generateTranscript('/tmp/does-not-matter.mp3', 60000),
          (err) => {
            assert.equal(err.message, EXPECTED_UNAVAILABLE_MSG);
            return true;
          }
        );
      }
    );
  });

  it('throws honest error when local script exits nonzero and OPENAI_API_KEY is unset', async () => {
    const dir = makeTempDir();
    const fakePy = path.join(dir, 'fail-python');
    fs.writeFileSync(fakePy, '#!/bin/sh\necho "boom" >&2\nexit 1\n', { mode: 0o755 });

    await withEnv({ PYTHON_BIN: fakePy, OPENAI_API_KEY: undefined }, async () => {
      await assert.rejects(
        () => generateTranscript('/tmp/sample.mp3', 30000),
        { message: EXPECTED_UNAVAILABLE_MSG }
      );
    });
  });

  it('throws honest error when local script emits invalid JSON and OPENAI_API_KEY is unset', async () => {
    const dir = makeTempDir();
    const fakePy = path.join(dir, 'bad-json-python');
    fs.writeFileSync(fakePy, '#!/bin/sh\necho "not-json"\n', { mode: 0o755 });

    await withEnv({ PYTHON_BIN: fakePy, OPENAI_API_KEY: undefined }, async () => {
      await assert.rejects(
        () => generateTranscript('/tmp/sample.mp3', 30000),
        { message: EXPECTED_UNAVAILABLE_MSG }
      );
    });
  });

  it('parses and normalizes JSON segments from local python script stdout', async () => {
    const dir = makeTempDir();
    const fakePy = path.join(dir, 'stub-python');
    const stubOutput = JSON.stringify([
      { text: '  Hello   from local audio.  ', start: 0.4, end: 2499.6 },
      { text: '   ', start: 3000, end: 3500 },
      { text: 'Second segment here.', start: 4000, end: 3800 }
    ]);
    fs.writeFileSync(
      fakePy,
      `#!/bin/sh\nprintf '%s\\n' '${stubOutput}'\n`,
      { mode: 0o755 }
    );

    await withEnv({ PYTHON_BIN: fakePy, OPENAI_API_KEY: undefined }, async () => {
      const segments = await generateTranscript('/tmp/sample.mp3', 10000);
      assert.deepEqual(segments, [
        { text: 'Hello from local audio.', start: 0, end: 2500 },
        { text: 'Second segment here.', start: 4000, end: 4000 }
      ]);
    });
  });

  it('returns empty message for empty/missing transcript in show notes', async () => {
    assert.equal(
      generateExtractiveShowNotes([]),
      'No transcript available to generate show notes.'
    );
    assert.equal(
      generateExtractiveShowNotes(null),
      'No transcript available to generate show notes.'
    );
    await withEnv({ OPENAI_API_KEY: undefined }, async () => {
      assert.equal(
        await generateShowNotes([]),
        'No transcript available to generate show notes.'
      );
    });
  });

  it('generates extractive show notes strictly from real transcript without mock content', async () => {
    const transcript = [
      {
        text: 'Welcome to our marine biology episode about coral restoration in warm coastal waters.',
        start: 0,
        end: 8000
      },
      {
        text: 'Uh yeah okay.',
        start: 8500,
        end: 10000
      },
      {
        text: 'First, our team measured water temperature and salinity across twelve reef sites every morning.',
        start: 11000,
        end: 20000
      },
      {
        text: 'Because rising heat causes bleaching, the key solution is to focus on resilient coral species that recover quickly.',
        start: 35000,
        end: 47000
      },
      {
        text: 'We decided to plan a six month monitoring schedule and share every metric openly with local divers.',
        start: 72000,
        end: 85000
      },
      {
        text: 'Finally, remember that community divers are essential because they spot damaged colonies before storms arrive.',
        start: 125000,
        end: 140000
      }
    ];

    const notes = await withEnv({ OPENAI_API_KEY: undefined }, () =>
      generateShowNotes(transcript)
    );

    assert.match(notes, /^## Show Notes\b/);
    assert.match(notes, /### Summary/);
    assert.match(notes, /### Chapters/);
    assert.match(notes, /### Key Takeaways/);

    // Summary uses first meaningful real sentences
    assert.match(notes, /marine biology episode about coral restoration/);
    assert.match(notes, /twelve reef sites/);

    // Chapters reflect real bucketed timestamps and actual segment text
    assert.match(notes, /- \*\*00:00\*\* -/);
    assert.match(notes, /- \*\*01:12\*\* -/);
    assert.match(notes, /- \*\*02:05\*\* -/);

    // Key takeaways prefer longer / keyword-rich real sentences
    assert.match(notes, /resilient coral species/);
    assert.match(notes, /community divers are essential/);

    // Never leaks any old mock text
    for (const phrase of OLD_MOCK_PHRASES) {
      assert.equal(
        notes.includes(phrase),
        false,
        `Show notes must not contain mock phrase "${phrase}"`
      );
    }
  });

  it('handles unpunctuated transcripts and hour-plus timestamps cleanly', () => {
    const transcript = [
      { text: 'opening remarks on sourdough fermentation timing and kitchen humidity', start: 0, end: 12000 },
      { text: 'important lesson about bulk fermentation temperature control', start: 3725000, end: 3740000 }
    ];

    const notes = generateExtractiveShowNotes(transcript);
    assert.match(notes, /sourdough fermentation/);
    assert.match(notes, /- \*\*00:00\*\* -/);
    assert.match(notes, /- \*\*1:02:05\*\* -/);
    assert.match(notes, /bulk fermentation temperature control/);
  });

  it('transcribe.py CLI supports --help and fails cleanly on missing file with stderr only', async () => {
    const helpRes = await execFilePromise('python3', [TRANSCRIBE_SCRIPT, '--help']);
    assert.match(helpRes.stdout, /audio_path/);

    let failed = false;
    try {
      await execFilePromise('python3', [TRANSCRIBE_SCRIPT, '/nonexistent/audio.wav']);
    } catch (err) {
      failed = true;
      assert.notEqual(err.code, 0);
      assert.equal(err.stdout.trim(), '', 'stdout must remain empty on error');
      assert.match(err.stderr, /audio file not found/i);
    }
    assert.equal(failed, true, 'Expected nonzero exit for missing audio file');
  });
});
