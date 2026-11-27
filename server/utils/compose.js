const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const Recording = require('../models/Recording');
const Room = require('../models/Room');

const uploadsDir = path.join(__dirname, '..', 'uploads');

/**
 * Concatenates individual chunks of a single recording into one file
 * @param {string} roomId
 * @param {string} recordingId
 * @returns {Promise<string>} Path to the merged file
 */
async function mergeChunks(roomId, recordingId) {
  try {
    const recording = await Recording.findOne({ _id: recordingId, roomId });
    
    if (!recording) throw new Error('Recording not found');
    if (!recording.chunks || recording.chunks.length === 0) {
      throw new Error('No chunks found for recording');
    }

    // Sort chunks by index
    const sortedChunks = recording.chunks.sort((a, b) => a.chunkIndex - b.chunkIndex);
    
    const roomDir = path.join(uploadsDir, roomId);
    if (!fs.existsSync(roomDir)) {
      fs.mkdirSync(roomDir, { recursive: true });
    }
    const concatFilePath = path.join(roomDir, `${recordingId}_concat.txt`);
    const outputFilePath = path.join(roomDir, `${recordingId}_merged.webm`);
    
    // Create concat file for FFmpeg
    let concatList = '';
    for (const chunk of sortedChunks) {
      // ffmpeg expects relative paths or safe absolute paths
      // Using relative paths to the roomDir
      concatList += `file '${chunk.fileName}'\n`;
    }
    
    fs.writeFileSync(concatFilePath, concatList);

    return new Promise((resolve, reject) => {
      console.log(`Starting merge for recording ${recordingId}...`);
      
      ffmpeg()
        .input(concatFilePath)
        .inputOptions(['-f', 'concat', '-safe', '0'])
        .outputOptions(['-c', 'copy'])
        .save(outputFilePath)
        .on('end', async () => {
          console.log(`Successfully merged recording ${recordingId}`);
          // Update DB
          recording.mergedFilePath = outputFilePath;
          recording.isMerged = true;
          await recording.save();
          resolve(outputFilePath);
        })
        .on('error', async (err) => {
          console.error(`Error merging with ffmpeg for ${recordingId}:`, err);
          console.log(`Falling back to binary concatenation for ${recordingId}...`);
          
          try {
            // Fallback: binary concatenation of webm chunks
            const writeStream = fs.createWriteStream(outputFilePath);
            
            for (const chunk of sortedChunks) {
              const chunkPath = path.join(roomDir, chunk.fileName);
              if (fs.existsSync(chunkPath)) {
                const data = fs.readFileSync(chunkPath);
                writeStream.write(data);
              }
            }
            
            writeStream.end();
            
            // Wait for stream to finish
            await new Promise((res, rej) => {
              writeStream.on('finish', res);
              writeStream.on('error', rej);
            });
            
            console.log(`Successfully merged recording ${recordingId} via fallback`);
            recording.mergedFilePath = outputFilePath;
            recording.isMerged = true;
            await recording.save();
            resolve(outputFilePath);
          } catch (fallbackErr) {
            console.error(`Fallback merge failed for ${recordingId}:`, fallbackErr);
            reject(fallbackErr);
          }
        });
    });
  } catch (error) {
    console.error('Merge error:', error);
    throw error;
  }
}

/**
 * Composes multiple user recordings from a room into a single side-by-side video
 * @param {string} roomId
 * @returns {Promise<string>} Path to the composed file
 */
async function composeRoom(roomId) {
  try {
    const recordings = await Recording.find({ roomId, isMerged: true });
    
    if (recordings.length === 0) {
      throw new Error('No merged recordings found in this room to compose');
    }

    const roomDir = path.join(uploadsDir, roomId);
    if (!fs.existsSync(roomDir)) {
      fs.mkdirSync(roomDir, { recursive: true });
    }
    const outputFilePath = path.join(roomDir, `composed_${roomId}_${Date.now()}.mp4`);
    
    const command = ffmpeg();
    
    // Add all merged inputs
    recordings.forEach(rec => {
      command.input(rec.mergedFilePath);
    });

    let complexFilter = [];
    
    if (recordings.length === 1) {
      // Just one recording, just convert to MP4
      complexFilter = null;
    } else if (recordings.length === 2) {
      // Side-by-side (assuming 1920x1080 each, scale to 960x1080 and stack horizontally)
      complexFilter = [
        '[0:v]scale=960:1080:force_original_aspect_ratio=decrease,pad=960:1080:(ow-iw)/2:(oh-ih)/2[v0]',
        '[1:v]scale=960:1080:force_original_aspect_ratio=decrease,pad=960:1080:(ow-iw)/2:(oh-ih)/2[v1]',
        '[v0][v1]hstack=inputs=2[v]',
        '[0:a][1:a]amix=inputs=2:duration=longest[a]'
      ];
    } else {
      // 3 or 4 users: 2x2 grid
      complexFilter = [
        // Scale each to 960x540
        '[0:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2[v0]',
        ...(recordings.length > 1 ? ['[1:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2[v1]'] : []),
        ...(recordings.length > 2 ? ['[2:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2[v2]'] : []),
        ...(recordings.length > 3 ? ['[3:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2[v3]'] : []),
        
        // Stack top row
        (recordings.length >= 2 ? '[v0][v1]hstack=inputs=2[top]' : '[v0]pad=1920:540[top]'),
        
        // Stack bottom row
        (recordings.length === 3 ? '[v2]pad=1920:540:(ow-iw)/2:0[bottom]' : 
         recordings.length >= 4 ? '[v2][v3]hstack=inputs=2[bottom]' : null),
         
        // Stack top and bottom vertically
        (recordings.length > 2 ? '[top][bottom]vstack=inputs=2[v]' : '[top]pad=1920:1080:0:(oh-ih)/2[v]'),
        
        // Mix all audio
        `[0:a]${recordings.length > 1 ? '[1:a]' : ''}${recordings.length > 2 ? '[2:a]' : ''}${recordings.length > 3 ? '[3:a]' : ''}amix=inputs=${recordings.length}:duration=longest[a]`
      ].filter(Boolean); // Remove nulls
    }

    return new Promise((resolve, reject) => {
      console.log(`Starting composition for room ${roomId}...`);
      
      if (complexFilter && complexFilter.length > 0) {
        command.complexFilter(complexFilter, ['v', 'a']);
      }
      
      command
        .outputOptions(['-c:v', 'libx264', '-c:a', 'aac', '-preset', 'fast', '-crf', '22'])
        .save(outputFilePath)
        .on('end', async () => {
          console.log(`Successfully composed room ${roomId}`);
          
          // Save room composition record (Optional: Update Room model if needed)
          await Room.updateOne(
            { roomId },
            { $set: { composedVideoPath: outputFilePath, isComposed: true } }
          );
          
          resolve(outputFilePath);
        })
        .on('error', (err) => {
          console.error(`Error composing room ${roomId}:`, err);
          reject(err);
        });
    });

  } catch (error) {
    console.error('Composition error:', error);
    throw error;
  }
}

module.exports = {
  mergeChunks,
  composeRoom
};
