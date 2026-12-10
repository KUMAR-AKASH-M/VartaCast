const mongoose = require('mongoose');

const ParticipantSchema = new mongoose.Schema({
  socketId: {
    type: String,
    required: true
  },
  name: {
    type: String,
    default: 'Anonymous'
  },
  joinedAt: {
    type: Date,
    default: Date.now
  },
  isMuted: {
    type: Boolean,
    default: false
  },
  isVideoOff: {
    type: Boolean,
    default: false
  },
  deviceId: {
    type: String
  },
  // Verified Google user id of the participant (real auth). Set at
  // join time from the session token; null for guests joining via invite.
  userId: {
    type: String
  },
  isGuest: {
    type: Boolean,
    default: false
  }
});

const RoomSchema = new mongoose.Schema({
  roomId: {
    type: String,
    required: true,
    unique: true
  },
  title: {
    type: String,
    default: ''
  },
  hostId: {
    type: String,
    default: ''
  },
  hostUserId: {
    type: String,
    default: null
  },
  hostDeviceId: {
    type: String
  },
  guestInviteId: {
    type: String,
    default: null
  },
  guestInviteExpiresAt: {
    type: Date,
    default: null
  },
  active: {
    type: Boolean,
    default: true
  },
  participants: [ParticipantSchema],
  createdAt: {
    type: Date,
    default: Date.now
  },
  settings: {
    maxParticipants: {
      type: Number,
      default: 10
    },
    autoRecording: {
      type: Boolean,
      default: false
    },
    allowGuestRecording: {
      type: Boolean,
      default: true
    },
    hostOnlyChat: {
      type: Boolean,
      default: false
    }
  },
  isComposed: {
    type: Boolean,
    default: false
  },
  composedVideoPath: {
    type: String
  },
  isRecording: {
    type: Boolean,
    default: false
  },
  kickedUserIds: {
    type: [String],
    default: []
  },
  kickedDeviceIds: {
    type: [String],
    default: []
  }
}, { timestamps: true });

// Index to improve room lookup performance
RoomSchema.index({ roomId: 1 });
RoomSchema.index({ hostId: 1 });

module.exports = mongoose.model('Room', RoomSchema);
