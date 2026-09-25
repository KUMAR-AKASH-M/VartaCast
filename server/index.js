const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
require('dotenv').config();

// Import models
const Room = require('./models/Room');
const Recording = require('./models/Recording');
const { extractAudio, generateTranscript, generateShowNotes } = require('./utils/transcribe');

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

// Configure multer storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const { roomId } = req.body;
    const uploadDir = path.join(uploadsDir, roomId || 'default');
    
    // Create room-specific directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Preserve original filename or create a unique one
    const fileName = file.originalname || `${Date.now()}-${Math.random().toString(36).substring(2, 15)}.webm`;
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

// Create a shared activeRooms Map at module level instead of per-connection
const activeRooms = new Map();

// WebSocket Handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join a room
  socket.on('join-room', async ({ roomId, userName, deviceId }) => {
    socket.join(roomId);
    console.log(`${userName || 'Anonymous'} (${socket.id}) joined room ${roomId}`);
    
    // Store user's current room for reconnection handling
    activeRooms.set(socket.id, { roomId, userName, deviceId });

    // Add user to room in database
    try {
      let room = await Room.findOne({ roomId });
      let isHost = false;
      
      if (!room) {
        // Create room if it doesn't exist
        room = new Room({
          roomId,
          hostId: socket.id,
          hostDeviceId: deviceId,
          participants: [{ 
            socketId: socket.id, 
            name: userName,
            deviceId
          }]
        });
        isHost = true;
      } else {
        // Check if room is expired
        const isExpired = new Date(room.createdAt).getTime() + (24 * 60 * 60 * 1000) < Date.now();
        
        if (isExpired || !room.active) {
          socket.emit('room-error', { message: 'This room has expired' });
          return;
        }

        // Check if this is the host reconnecting (using deviceId)
        if (deviceId && deviceId === room.hostDeviceId) {
          console.log(`Host ${userName} reconnected with device ID ${deviceId}`);
          room.hostId = socket.id; // Update the host socket ID
          isHost = true;
        }
        
        // Add participant to existing room
        room.participants.push({ 
          socketId: socket.id, 
          name: userName,
          deviceId 
        });
      }
      
      await room.save();
      
      // Notify other participants that someone joined
      socket.to(roomId).emit('user-joined', { 
        id: socket.id,
        name: userName 
      });
      
      // Send list of current participants to the new user
      socket.emit('room-info', {
        participants: room.participants.map(p => ({ 
          id: p.socketId,
          name: p.name,
          isMuted: p.isMuted,
          isVideoOff: p.isVideoOff
        })),
        isHost,
        settings: room.settings,
        hostId: room.hostId
      });
    } catch (err) {
      console.error('Error managing room:', err);
      socket.emit('room-error', { message: 'Error joining room' });
    }
  });

  // Add keep-alive ping handler
  socket.on('ping', ({ roomId }) => {
    socket.emit('pong');
  });

  // WebRTC signaling
  socket.on('offer', ({ offer, target }) => {
    console.log(`Relaying offer from ${socket.id} to ${target}`);
    io.to(target).emit('offer', { offer, sender: socket.id });
  });

  socket.on('answer', ({ answer, target }) => {
    console.log(`Relaying answer from ${socket.id} to ${target}`);
    io.to(target).emit('answer', { answer });
  });

  socket.on('ice-candidate', ({ candidate, target }) => {
    // Add sender information to help with debugging
    io.to(target).emit('ice-candidate', { 
      candidate,
      sender: socket.id 
    });
  });

  // Handle reconnection attempt
  socket.on('reconnect-attempt', async ({ roomId, userName }) => {
    if (roomId) {
      // Re-join the room
      socket.join(roomId);
      console.log(`${userName || 'User'} (${socket.id}) reconnected to room ${roomId}`);
      
      // Update active rooms map
      activeRooms.set(socket.id, { roomId, userName });
      
      try {
        // Find room in database
        let room = await Room.findOne({ roomId });
        
        if (room) {
          // Update participant or add if not exists
          const participantIndex = room.participants.findIndex(
            p => p.socketId === socket.id
          );
          
          if (participantIndex >= 0) {
            // Update existing participant
            room.participants[participantIndex].joinedAt = new Date();
          } else {
            // Add new participant
            room.participants.push({ 
              socketId: socket.id,
              name: userName,
              joinedAt: new Date()
            });
          }
          
          await room.save();
          
          // Notify others in the room
          socket.to(roomId).emit('user-joined', { 
            id: socket.id,
            name: userName 
          });
          
          // Send room info to the reconnected user
          socket.emit('room-info', {
            participants: room.participants.map(p => ({
              id: p.socketId,
              name: p.name
            }))
          });
        }
      } catch (err) {
        console.error('Error handling reconnection:', err);
      }
    }
  });

  // Handle disconnection with improved cleanup
  socket.on('disconnect', async () => {
    console.log('User disconnected:', socket.id);
    
    // Get the room this user was in
    const userRoom = activeRooms.get(socket.id);
    activeRooms.delete(socket.id);
    
    try {
      // Find all rooms where this user was a participant
      const rooms = await Room.find({
        "participants.socketId": socket.id
      });
      
      for (const room of rooms) {
        // Filter out the disconnected user
        room.participants = room.participants.filter(
          p => p.socketId !== socket.id
        );
        
        // If room is empty, delete it
        if (room.participants.length === 0) {
          await Room.deleteOne({ _id: room._id });
        } else {
          // Otherwise, save the updated participants list
          await room.save();
          
          // Notify others in the room
          socket.to(room.roomId).emit('user-left', { id: socket.id });
        }
      }
    } catch (err) {
      console.error('Error handling disconnect:', err);
    }
  });

  // Handle chat messages
  socket.on('chat-message', async ({ roomId, text, timestamp }) => {
    try {
      // Find the room to get the user's name
      const room = await Room.findOne({ roomId });
      if (!room) return;
      
      // Find the participant who sent the message
      const participant = room.participants.find(p => p.socketId === socket.id);
      if (!participant) return;
      
      const senderName = participant.name || 'Anonymous';
      
      // Broadcast the message to everyone in the room including the sender
      io.to(roomId).emit('chat-message', {
        senderId: socket.id,
        senderName,
        text,
        timestamp
      });
      
      // Optionally store the message in the database
      // This could be added to the Room model or a separate Message model
    } catch (err) {
      console.error('Error handling chat message:', err);
    }
  });
  
  // Handle host actions (mute, kick, etc.)
  socket.on('host-action', async ({ roomId, action, targetId, value }) => {
    try {
      // Verify this socket is actually the host
      const room = await Room.findOne({ roomId });
      
      if (!room || room.hostId !== socket.id) {
        console.log(`Unauthorized host action from ${socket.id}`);
        return;
      }
      
      console.log(`Host action: ${action} on ${targetId}`);
      
      switch (action) {
        case 'kick':
          // Find the target socket in the room and kick them
          io.to(targetId).emit('host-command', { 
            command: 'kicked',
            message: 'You have been removed from the room by the host'
          });
          
          // Remove from room participants
          room.participants = room.participants.filter(
            p => p.socketId !== targetId
          );
          
          await room.save();
          
          // Notify all remaining participants
          io.to(roomId).emit('participant-kicked', { id: targetId });
          break;
          
        case 'mute':
          // Update participant's mute status
          const muteIdx = room.participants.findIndex(p => p.socketId === targetId);
          if (muteIdx >= 0) {
            room.participants[muteIdx].isMuted = value;
            await room.save();
            
            // Notify target and all participants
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
          break;
          
        case 'video':
          // Update participant's video status
          const videoIdx = room.participants.findIndex(p => p.socketId === targetId);
          if (videoIdx >= 0) {
            room.participants[videoIdx].isVideoOff = value;
            await room.save();
            
            // Notify target and all participants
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
          break;
          
        case 'start-recording-all':
          // Tell all participants to start recording
          io.to(roomId).emit('host-command', { 
            command: 'start-recording',
            message: 'The host has started recording for everyone'
          });
          break;
          
        case 'stop-recording-all':
          // Tell all participants to stop recording
          io.to(roomId).emit('host-command', { 
            command: 'stop-recording',
            message: 'The host has stopped recording for everyone'
          });
          break;
      }
      
    } catch (err) {
      console.error('Error handling host action:', err);
    }
  });

  // Update room settings
  socket.on('update-room-settings', async ({ roomId, settings }) => {
    try {
      // Verify this socket is the host
      const room = await Room.findOne({ roomId, hostId: socket.id });
      
      if (!room) {
        console.log(`Unauthorized room settings update from ${socket.id}`);
        return;
      }
      
      // Update room settings
      room.settings = {
        ...room.settings,
        ...settings
      };
      
      await room.save();
      
      // Notify all participants of the settings change
      io.to(roomId).emit('room-settings-updated', { settings: room.settings });
      
    } catch (err) {
      console.error('Error updating room settings:', err);
    }
  });
});

// File upload endpoint for recordings
app.post('/api/recordings/upload', express.raw({ limit: '500mb', type: 'application/octet-stream' }), async (req, res) => {
  try {
    const { roomId, userId, fileName } = req.query;
    
    if (!roomId || !userId || !fileName) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    const filePath = path.join(uploadsDir, `${roomId}-${userId}-${fileName}`);
    
    // Save file to disk
    fs.writeFileSync(filePath, req.body);
    
    // Save recording metadata to database
    const recording = new Recording({
      roomId,
      userId,
      fileName,
      filePath
    });
    
    await recording.save();
    
    res.status(201).json({ message: 'Recording saved successfully' });
  } catch (error) {
    console.error('Error saving recording:', error);
    res.status(500).json({ error: 'Failed to save recording' });
  }
});

// API endpoint for chunked recording uploads
app.post('/api/recordings/chunk', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    
    if (!file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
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
    const {
      roomId,
      userId,
      userName,
      recordingId,
      chunkIndex,
      fileName,
      startTime,
      endTime,
      duration,
      size,
      mimeType
    } = req.body;
    
    if (!roomId || !userId || !recordingId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required parameters'
      });
    }
    
    // Look for an existing recording entry or create a new one
    let recording = await Recording.findOne({
      roomId,
      userId,
      _id: recordingId
    });
    
    const filePath = path.join(uploadsDir, roomId, fileName);
    
    // If no recording found, create a new one
    if (!recording) {
      recording = new Recording({
        _id: recordingId,
        roomId,
        userId,
        userName: userName || 'Anonymous',
        startedAt: new Date(startTime),
        mimeType: mimeType || 'video/webm',
        chunks: []
      });
    }
    
    // Add the new chunk
    recording.chunks.push({
      chunkIndex,
      startTime,
      endTime,
      fileName,
      filePath,
      fileSize: size,
      mimeType,
      uploaded: true,
      uploadedAt: new Date()
    });
    
    // Update recording metadata
    recording.totalSize = (recording.totalSize || 0) + size;
    recording.totalDuration = endTime - recording.startedAt.getTime();
    
    // Save the updated recording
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
      userId,
      totalDuration,
      totalSize,
      finishedAt
    } = req.body;
    
    if (!recordingId || !roomId || !userId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required parameters' 
      });
    }
    
    // Find the recording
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
    
    // Update recording completion details
    recording.finishedAt = new Date(finishedAt || Date.now());
    recording.isComplete = true;
    recording.totalDuration = totalDuration || recording.totalDuration;
    recording.totalSize = totalSize || recording.totalSize;
    
    // Save the updated recording
    await recording.save();
    
    // Import composition tools
    const { mergeChunks, composeRoom } = require('./utils/compose');
    
    // Trigger merging of chunks in the background
    // We don't await this because it can take a long time
    mergeChunks(roomId, recordingId)
      .then(async (mergedPath) => {
        console.log(`Finished merging chunks for ${recordingId}`);
        // Optionally trigger composition if all users in room have merged recordings
        // For simplicity, we just trigger composeRoom here which will grab whatever is merged so far
        // A robust system would wait until ALL active participants have completed their recordings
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
        startedAt: recording.startedAt,
        finishedAt: recording.finishedAt,
        totalDuration: recording.totalDuration,
        totalSize: recording.totalSize,
        chunkCount: recording.chunks.length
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
    
    // Check if room exists
    const room = await Room.findOne({ roomId });
    if (!room) {
      return res.status(404).json({ success: false, message: 'Room not found' });
    }
    
    const { composeRoom } = require('./utils/compose');
    
    // We can respond immediately and run composition in the background
    composeRoom(roomId)
      .then(composedPath => {
        console.log(`Composition finished for ${roomId}`);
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

// Add room validation endpoints
app.get('/api/room/validate/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!roomId) {
      return res.status(400).json({ valid: false, message: 'Room ID is required' });
    }
    
    // Check if room exists in database
    const room = await Room.findOne({ roomId });
    
    if (!room) {
      return res.json({ 
        valid: false, 
        message: 'This room does not exist or has expired' 
      });
    }
    
    // Check if room is active and not expired
    const isExpired = new Date(room.createdAt).getTime() + (24 * 60 * 60 * 1000) < Date.now();
    
    if (isExpired || !room.active) {
      return res.json({ 
        valid: false, 
        message: 'This room has expired' 
      });
    }
    
    // Room is valid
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

// API to get recordings for a specific room
app.get('/api/recordings/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    
    if (!roomId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Room ID is required' 
      });
    }
    
    // Find all recordings for this room
    const recordings = await Recording.find({ 
      roomId, 
      isComplete: true 
    }).sort({ startedAt: -1 });
    
    // Format the response
    const formattedRecordings = recordings.map(recording => ({
      id: recording._id,
      roomId: recording.roomId,
      userId: recording.userId,
      userName: recording.userName,
      startedAt: recording.startedAt,
      finishedAt: recording.finishedAt,
      duration: recording.totalDuration,
      size: recording.totalSize,
      chunkCount: recording.chunks.length
    }));
    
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

// API to get specific recording details with chunk information
app.get('/api/recordings/:roomId/:recordingId', async (req, res) => {
  try {
    const { roomId, recordingId } = req.params;
    
    if (!roomId || !recordingId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Room ID and Recording ID are required' 
      });
    }
    
    // Find the specific recording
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
    
    // Get synchronized recordings (others in the same room with overlapping time)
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
        startedAt: recording.startedAt,
        finishedAt: recording.finishedAt,
        totalDuration: recording.totalDuration,
        totalSize: recording.totalSize,
        chunks: recording.chunks.map(chunk => ({
          index: chunk.chunkIndex,
          startTime: chunk.startTime,
          endTime: chunk.endTime,
          fileName: chunk.fileName,
          size: chunk.fileSize
        })),
        syncedRecordings: syncedRecordings.map(rec => ({
          id: rec._id,
          userId: rec.userId,
          userName: rec.userName,
          startedAt: rec.startedAt,
          finishedAt: rec.finishedAt,
          totalDuration: rec.totalDuration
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

// Serve recording chunks for playback
app.get('/api/recordings/stream/:roomId/:fileName', (req, res) => {
  try {
    const { roomId, fileName } = req.params;
    const filePath = path.join(uploadsDir, roomId, fileName);
    
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Recording file not found'
      });
    }
    
    // Set proper headers for streaming
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    
    if (range) {
      // Handle range requests (partial content)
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
      // Send entire file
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

// API to get rooms with recordings
app.get('/api/rooms/with-recordings', async (req, res) => {
  try {
    // Find unique rooms with recordings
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

// Add child_process for executing ffmpeg commands
const { exec, spawn } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

// Create directory for merged recordings
const mergedUploadsDir = path.join(uploadsDir, 'merged');
if (!fs.existsSync(mergedUploadsDir)) {
  fs.mkdirSync(mergedUploadsDir, { recursive: true });
}

// API endpoint to extract and download just the MP3 audio
app.get('/api/recordings/download-audio/:recordingId', async (req, res) => {
  try {
    const { recordingId } = req.params;
    
    if (!recordingId) {
      return res.status(400).json({ success: false, message: 'Recording ID is required' });
    }
    
    const recording = await Recording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ success: false, message: 'Recording not found' });
    }
    
    // Require the merged video file to extract audio from
    const mergedFileName = `${recording.roomId}-${recording._id}-merged.webm`;
    const mergedFilePath = path.join(mergedUploadsDir, mergedFileName);
    
    if (!fs.existsSync(mergedFilePath)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Merged video file not found. Please preview or download the video first to trigger a merge.' 
      });
    }
    
    // Extract audio using our transcribe utility
    const audioPath = await extractAudio(mergedFilePath);
    
    // Send the MP3 file
    res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.mp3"`);
    res.setHeader('Content-Type', 'audio/mpeg');
    
    const fileStream = fs.createReadStream(audioPath);
    return fileStream.pipe(res);
  } catch (error) {
    console.error('Error extracting audio:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to extract audio',
      error: error.message
    });
  }
});

// API endpoint to merge and download a complete recording
app.get('/api/recordings/download/:recordingId', async (req, res) => {
  try {
    const { recordingId } = req.params;
    
    if (!recordingId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Recording ID is required' 
      });
    }
    
    // Find the recording
    const recording = await Recording.findById(recordingId);
    
    if (!recording) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found' 
      });
    }
    
    // Check if a merged file already exists
    const mergedFileName = `${recording.roomId}-${recording._id}-merged.webm`;
    const mergedFilePath = path.join(mergedUploadsDir, mergedFileName);
    
    // If merged file exists and is newer than the recording's last update, serve it
    if (fs.existsSync(mergedFilePath)) {
      const mergedFileStats = fs.statSync(mergedFilePath);
      const recordingLastModified = new Date(recording.updatedAt || recording.finishedAt);
      
      if (mergedFileStats.mtime > recordingLastModified) {
        console.log('Serving existing merged recording');
        
        // Set headers for download
        res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.webm"`);
        res.setHeader('Content-Type', 'video/webm');
        
        // Stream the file to the client
        const fileStream = fs.createReadStream(mergedFilePath);
        return fileStream.pipe(res);
      }
    }
    
    // If no merged file exists or it's outdated, merge the chunks
    console.log(`Merging ${recording.chunks.length} chunks for recording ${recordingId}`);
    
    // Check if chunks exist
    if (!recording.chunks || recording.chunks.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No chunks available for this recording' 
      });
    }
    
    // Create temporary file listing all chunks for ffmpeg
    const chunkListPath = path.join(uploadsDir, `${recordingId}-chunks.txt`);
    const chunkList = recording.chunks
      .sort((a, b) => a.chunkIndex - b.chunkIndex) // Ensure correct order
      .map(chunk => `file '${chunk.filePath}'`)
      .join('\n');
    
    fs.writeFileSync(chunkListPath, chunkList);
    
    // Execute ffmpeg command to merge chunks
    try {
      // Create the merge command
      const ffmpegCommand = `ffmpeg -f concat -safe 0 -i "${chunkListPath}" -c copy "${mergedFilePath}"`;
      
      console.log(`Executing: ${ffmpegCommand}`);
      await execPromise(ffmpegCommand);
      
      // Clean up the temporary file
      fs.unlinkSync(chunkListPath);
      
      // Set headers for download
      res.setHeader('Content-Disposition', `attachment; filename="${recording.userName || 'recording'}-${new Date(recording.startedAt).toISOString().slice(0, 10)}.webm"`);
      res.setHeader('Content-Type', 'video/webm');
      
      // Stream the merged file to the client
      const fileStream = fs.createReadStream(mergedFilePath);
      fileStream.pipe(res);
    } catch (error) {
      console.error('Error merging chunks with ffmpeg:', error);
      
      // Clean up temp file if it exists
      if (fs.existsSync(chunkListPath)) {
        fs.unlinkSync(chunkListPath);
      }
      
      return res.status(500).json({ 
        success: false, 
        message: 'Failed to merge recording chunks',
        error: error.message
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

// API endpoint to check merge status and get info about a downloadable recording
app.get('/api/recordings/download-info/:recordingId', async (req, res) => {
  try {
    const { recordingId } = req.params;
    
    if (!recordingId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Recording ID is required' 
      });
    }
    
    // Find the recording
    const recording = await Recording.findById(recordingId);
    
    if (!recording) {
      return res.status(404).json({ 
        success: false, 
        message: 'Recording not found' 
      });
    }
    
    // Check if a merged file already exists
    const mergedFileName = `${recording.roomId}-${recording._id}-merged.webm`;
    const mergedFilePath = path.join(mergedUploadsDir, mergedFileName);
    
    // Calculate total duration and file size
    const totalDuration = recording.totalDuration;
    const totalSize = recording.totalSize;
    
    // Check if merged file exists
    const mergedFileExists = fs.existsSync(mergedFilePath);
    let mergedFileSize = 0;
    
    if (mergedFileExists) {
      const stats = fs.statSync(mergedFilePath);
      mergedFileSize = stats.size;
    }
    
    res.status(200).json({
      success: true,
      recording: {
        id: recording._id,
        roomId: recording.roomId,
        userId: recording.userId,
        userName: recording.userName,
        startedAt: recording.startedAt,
        finishedAt: recording.finishedAt,
        totalDuration,
        totalSize,
        chunkCount: recording.chunks.length,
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

    // If transcript already exists, return it
    if (recording.transcript && recording.transcript.length > 0) {
      return res.status(200).json({
        success: true,
        transcript: recording.transcript
      });
    }

    // Ensure the merged file exists for audio extraction
    const mergedFileName = `${recording.roomId}-${recording._id}-merged.webm`;
    const mergedFilePath = path.join(mergedUploadsDir, mergedFileName);

    if (!fs.existsSync(mergedFilePath)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Merged video file not found. Please wait for the final video render before transcribing.' 
      });
    }

    // Extract audio
    const audioPath = await extractAudio(mergedFilePath);

    // Generate transcript
    const transcript = await generateTranscript(audioPath, recording.totalDuration);

    // Save transcript to database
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

    // If show notes already exist, return them
    if (recording.showNotes) {
      return res.status(200).json({
        success: true,
        showNotes: recording.showNotes
      });
    }

    // Ensure we have a transcript first
    if (!recording.transcript || recording.transcript.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No transcript available. Please generate the transcript before requesting show notes.' 
      });
    }

    // Generate show notes
    const showNotes = await generateShowNotes(recording.transcript);

    // Save show notes to database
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

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    server.listen(5000, () => {
      console.log('Server running on http://localhost:5000');
    });
  })
  .catch(err => console.error('MongoDB connection error:', err));
