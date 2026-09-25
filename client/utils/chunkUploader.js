/**
 * Utility for handling chunked recording uploads
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

/**
 * Upload a recording chunk to the server
 * 
 * @param {Object} chunk - The chunk information object
 * @param {string} roomId - The room ID
 * @param {string} userId - The user ID
 * @param {string} recordingId - The recording ID
 * @param {string} userName - The user name
 * @returns {Promise} - Promise resolving to the server response
 */
export async function uploadChunk(chunk, roomId, userId, recordingId, userName) {
  console.log(`Uploading chunk ${chunk.chunkIndex} to server:`, {
    roomId,
    userId,
    recordingId,
    chunkSize: chunk.blob.size
  });
  
  try {
    // Check network connectivity first
    if (!navigator.onLine) {
      throw new Error('No internet connection');
    }
    
    // Create form data
    const formData = new FormData();
    formData.append('roomId', roomId); // Add roomId to formData first for multer
    formData.append('file', chunk.blob, chunk.fileName);
    
    // Start the upload with timeout handling
    const uploadPromise = fetch(`${API_URL}/api/recordings/chunk`, {
      method: 'POST',
      body: formData
    });
    
    // Create a timeout promise
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Upload timeout')), 30000); // 30 second timeout
    });
    
    // Race the upload against the timeout
    const response = await Promise.race([uploadPromise, timeoutPromise]);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('Upload failed:', errorText);
      throw new Error(`Upload failed with status: ${response.status}`);
    }
    
    // Get the response data
    const data = await response.json();
    console.log('Chunk upload response:', data);
    
    // Now register the chunk metadata with the server
    console.log('Registering chunk metadata');
    const metadataResponse = await fetch(`${API_URL}/api/recordings/metadata`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        roomId,
        userId,
        userName,
        recordingId,
        chunkIndex: chunk.chunkIndex,
        fileName: chunk.fileName,
        startTime: chunk.startTime,
        endTime: chunk.endTime,
        duration: chunk.duration,
        size: chunk.size,
        mimeType: chunk.mimeType
      })
    });
    
    if (!metadataResponse.ok) {
      const errorText = await metadataResponse.text();
      console.error('Metadata registration failed:', errorText);
      throw new Error(`Metadata registration failed with status: ${metadataResponse.status}`);
    }
    
    const metadataResult = await metadataResponse.json();
    console.log('Metadata registration successful:', metadataResult);
    return metadataResult;
  } catch (error) {
    console.error('Error uploading chunk:', error);
    throw error;
  }
}

/**
 * Complete a recording by notifying the server that all chunks are uploaded
 * 
 * @param {string} recordingId - The recording ID
 * @param {string} roomId - The room ID
 * @param {string} userId - The user ID
 * @param {number} totalDuration - The total recording duration in ms
 * @param {number} totalSize - The total recording size in bytes
 * @returns {Promise} - Promise resolving to the server response
 */
export async function completeRecording(recordingId, roomId, userId, totalDuration, totalSize) {
  try {
    // Check network connectivity first
    if (!navigator.onLine) {
      throw new Error('No internet connection');
    }
    
    const response = await fetch(`${API_URL}/api/recordings/complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        recordingId,
        roomId,
        userId,
        totalDuration,
        totalSize,
        finishedAt: Date.now()
      })
    });
    
    if (!response.ok) {
      throw new Error(`Complete recording failed with status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error completing recording:', error);
    throw error;
  }
}
