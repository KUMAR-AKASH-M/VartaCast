const mongoose = require('mongoose');

const RecordingChunkSchema = new mongoose.Schema({
  chunkIndex: {
    type: Number,
    required: true
  },
  startTime: {
    type: Number,  // milliseconds timestamp
    required: true
  },
  endTime: {
    type: Number,  // milliseconds timestamp
    required: true
  },
  fileName: {
    type: String,
    required: true
  },
  filePath: {
    type: String,
    required: true
  },
  fileSize: {
    type: Number,
    default: 0
  },
  mimeType: {
    type: String,
    default: 'video/webm'
  },
  uploaded: {
    type: Boolean,
    default: false
  },
  uploadedAt: {
    type: Date
  }
});

const RecordingSchema = new mongoose.Schema({
  _id: {
    type: String,
    required: true
  },
  roomId: {
    type: String,
    required: true,
    index: true
  },
  // Snapshot of the studio title captured from Room.title at recording time
  // (or via update-room-title while open). Null when no title was set so
  // deleted rooms still show friendly names in the recordings library.
  roomTitle: {
    type: String,
    default: null,
    maxlength: 200
  },
  userId: {
    type: String,
    required: true
  },
  userName: {
    type: String,
    default: 'Anonymous'
  },
  mediaType: {
    type: String,
    enum: ['audio', 'video', 'audio-video'],
    default: 'audio-video'
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  finishedAt: {
    type: Date
  },
  isComplete: {
    type: Boolean,
    default: false
  },
  totalDuration: {
    type: Number,
    default: 0
  },
  totalSize: {
    type: Number,
    default: 0
  },
  mimeType: {
    type: String,
    default: 'video/webm'
  },
  isMerged: {
    type: Boolean,
    default: false
  },
  mergeStatus: {
    type: String,
    enum: ['pending', 'merged', 'failed'],
    default: 'pending'
  },
  mergeError: {
    type: String,
    default: null
  },
  mergedFilePath: {
    type: String
  },
  // Public share link token (item 13). Minted with crypto.randomBytes, 64 hex
  // chars (256 bits) — unguessable, so the link itself is the access control.
  // Absent (undefined) until the owner creates a share link; unique + sparse so
  // many recordings can stay unshared while no two share a token.
  shareToken: {
    type: String,
    index: true,
    unique: true,
    sparse: true
  },
  // Share link expiry (item 16). Set to 7 days after minting
  // (SHARE_LINK_TTL_DAYS in server/index.js). Null means the link never
  // expires — that is the case for links minted before expiry existed.
  // The public share endpoints treat an expired link exactly like an
  // unknown token (same 404), so nothing leaks about it.
  shareExpiresAt: {
    type: Date,
    default: null
  },
  // Episode title. When unset at metadata creation, defaults to
  // "<Room title> — <date>" (displayTitle in server/index.js). The rename
  // endpoint also caps titles at 200 chars; maxlength here is defence
  // in depth for any other write path.
  title: {
    type: String,
    default: null,
    maxlength: 200
  },
  chunks: [RecordingChunkSchema],
  transcript: {
    type: [{
      text: String,
      start: Number,
      end: Number
    }],
    default: null
  },
  showNotes: {
    type: String,
    default: null
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
});

// Create an index for faster lookups
RecordingSchema.index({ roomId: 1, userId: 1, startedAt: -1 });

module.exports = mongoose.model('Recording', RecordingSchema);
