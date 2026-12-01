const mongoose = require('mongoose');

// A signed-in creator. One row per Google account; googleId is the
// stable identity that recordings and room participants point at
// (Recording.userId, Room participants userId).
const UserSchema = new mongoose.Schema({
  googleId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  email: {
    type: String,
    required: true
  },
  name: {
    type: String,
    required: true
  },
  picture: {
    type: String,
    default: ''
  },
  lastLoginAt: {
    type: Date
  }
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);
