const mongoose = require('mongoose');

// Server-side denylist for signed-out session JWTs so logout immediately
// invalidates the token across HTTP routes and Socket.IO connections.
// Stores the SHA-256 hex digest of each revoked token (never the raw JWT).
// Expired entries are pruned by the hourly cleanup job.
const RevokedTokenSchema = new mongoose.Schema({
  token: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true
  },
  revokedAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('RevokedToken', RevokedTokenSchema);
