/**
 * Background upload service for retrying failed uploads
 */

import * as IndexedDB from './indexedDBStorage';
import { uploadChunk, completeRecording } from './chunkUploader';

// Configure retry settings
const RETRY_DELAY = 5000; // 5 seconds between retries
const MAX_RETRIES = 5;    // Maximum number of retries per chunk
const MAX_CONCURRENT = 3; // Maximum concurrent uploads

// Track upload process state
let isUploading = false;
let uploadQueue = [];
let currentUploads = 0;
let isNetworkConnected = true;

/**
 * Check if we have an internet connection
 * @returns {boolean} - True if online
 */
const checkNetworkConnection = () => {
  return navigator && navigator.onLine;
};

/**
 * Initialize network status listeners
 */
export const initNetworkListeners = () => {
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleNetworkChange);
    window.addEventListener('offline', handleNetworkChange);
    isNetworkConnected = checkNetworkConnection();
  }
};

/**
 * Handle network status changes
 */
const handleNetworkChange = () => {
  const isOnline = checkNetworkConnection();
  console.log(`Network status changed: ${isOnline ? 'online' : 'offline'}`);
  
  if (isOnline && !isNetworkConnected) {
    // We just came back online, start processing uploads
    isNetworkConnected = true;
    startBackgroundUpload();
  } else {
    isNetworkConnected = isOnline;
  }
};

/**
 * Queue a chunk for retry
 * @param {Object} chunk - The chunk to retry
 */
export const queueChunkForRetry = async (chunk) => {
  try {
    // Update or store the chunk in IndexedDB
    const storedChunkId = await IndexedDB.storeChunk(chunk);
    
    // Add to in-memory queue for immediate retry if appropriate
    if (isNetworkConnected && !uploadQueue.some(c => c.id === chunk.id)) {
      uploadQueue.push({ ...chunk, id: storedChunkId });
      
      // Start upload process if not already running
      if (!isUploading) {
        startBackgroundUpload();
      }
    }
  } catch (error) {
    console.error('Failed to queue chunk for retry:', error);
  }
};

/**
 * Store recording metadata for incomplete recordings
 * @param {Object} metadata - Recording metadata
 */
export const storeRecordingForRetry = async (metadata) => {
  try {
    await IndexedDB.storeRecordingMetadata({
      ...metadata,
      status: 'incomplete'
    });
  } catch (error) {
    console.error('Failed to store recording metadata:', error);
  }
};

/**
 * Start the background upload process
 */
export const startBackgroundUpload = async () => {
  // Don't start if we're offline or already uploading
  if (!isNetworkConnected || isUploading) {
    return;
  }
  
  isUploading = true;
  
  try {
    // Get all pending chunks from IndexedDB if our queue is empty
    if (uploadQueue.length === 0) {
      const pendingChunks = await IndexedDB.getPendingChunks();
      uploadQueue = [...pendingChunks];
    }
    
    // Process the queue
    processUploadQueue();
  } catch (error) {
    console.error('Error starting background upload:', error);
    isUploading = false;
  }
};

/**
 * Process the upload queue
 */
const processUploadQueue = async () => {
  // Check if we have chunks to process and we're still online
  if (uploadQueue.length === 0 || !isNetworkConnected) {
    isUploading = false;
    currentUploads = 0;
    return;
  }
  
  // Process chunks up to our concurrent limit
  while (currentUploads < MAX_CONCURRENT && uploadQueue.length > 0) {
    const chunk = uploadQueue.shift();
    currentUploads++;
    
    // Upload in a non-blocking way
    uploadChunkWithRetry(chunk).finally(() => {
      currentUploads--;
      // Continue processing if more chunks available
      if (uploadQueue.length > 0 && isNetworkConnected) {
        processUploadQueue();
      } else if (currentUploads === 0) {
        // Check for any recordings that need to be completed
        completeIncompleteRecordings().finally(() => {
          isUploading = false;
        });
      }
    });
  }
};

/**
 * Upload a chunk with retry logic
 * @param {Object} chunk - The chunk to upload
 * @returns {Promise} - Resolves when upload is complete
 */
const uploadChunkWithRetry = async (chunk) => {
  try {
    // Check if we should retry based on retry count
    if (chunk.retryCount >= MAX_RETRIES) {
      console.log(`Max retries reached for chunk ${chunk.id}, marking as failed`);
      await IndexedDB.updateChunk(chunk.id, { 
        status: 'failed', 
        lastAttempt: Date.now() 
      });
      return;
    }
    
    // Update retry count
    const updatedChunk = await IndexedDB.updateChunk(chunk.id, { 
      retryCount: (chunk.retryCount || 0) + 1,
      lastAttempt: Date.now()
    });
    
    // Attempt upload
    await uploadChunk(
      {
        ...updatedChunk,
        blob: new Blob([updatedChunk.data])
      },
      updatedChunk.roomId,
      updatedChunk.userId,
      updatedChunk.recordingId,
      updatedChunk.userName
    );
    
    // Mark as uploaded if successful
    await IndexedDB.updateChunk(chunk.id, { 
      status: 'uploaded',
      uploadedAt: Date.now() 
    });
    
    // Dispatch event to notify listeners
    dispatchUploadEvent('chunk-uploaded', {
      chunkId: chunk.id,
      recordingId: chunk.recordingId
    });
    
  } catch (error) {
    console.error(`Failed to upload chunk ${chunk.id}:`, error);
    
    // Update status to retry later
    await IndexedDB.updateChunk(chunk.id, { 
      status: 'pending',
      error: error.message,
      lastAttempt: Date.now()
    });
    
    // Requeue after delay if we haven't reached max retries
    if ((chunk.retryCount || 0) < MAX_RETRIES) {
      setTimeout(() => {
        if (isNetworkConnected) {
          uploadQueue.push(chunk);
          if (!isUploading) {
            startBackgroundUpload();
          }
        }
      }, RETRY_DELAY);
    } else {
      // Dispatch failure event
      dispatchUploadEvent('chunk-failed', {
        chunkId: chunk.id,
        recordingId: chunk.recordingId,
        error: error.message
      });
    }
  }
};

/**
 * Check for incomplete recordings and try to complete them
 */
const completeIncompleteRecordings = async () => {
  try {
    const incompleteRecordings = await IndexedDB.getIncompleteRecordings();
    
    for (const recording of incompleteRecordings) {
      // Check if all chunks are uploaded
      const pendingChunks = await IndexedDB.getPendingChunks(recording.id);
      
      if (pendingChunks.length === 0) {
        // Try to complete the recording
        try {
          await completeRecording(
            recording.id,
            recording.roomId,
            recording.userId,
            recording.totalDuration,
            recording.totalSize
          );
          
          // Update status to completed
          await IndexedDB.updateRecordingMetadata(recording.id, { 
            status: 'completed',
            completedAt: Date.now() 
          });
          
          // Dispatch event
          dispatchUploadEvent('recording-completed', { recordingId: recording.id });
          
        } catch (error) {
          console.error(`Failed to complete recording ${recording.id}:`, error);
          // Keep as incomplete to retry later
        }
      }
    }
  } catch (error) {
    console.error('Error completing recordings:', error);
  }
};

/**
 * Dispatch custom upload events
 * @param {string} type - Event type
 * @param {Object} detail - Event details
 */
const dispatchUploadEvent = (type, detail) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vartacast-upload', {
      detail: { type, ...detail }
    }));
  }
};

/**
 * Manually retry uploading a specific chunk
 * @param {string} chunkId - The ID of the chunk to retry
 */
export const retryChunk = async (chunkId) => {
  try {
    const chunk = await IndexedDB.updateChunk(chunkId, { retryCount: 0, status: 'pending' });
    uploadQueue.push(chunk);
    
    if (!isUploading && isNetworkConnected) {
      startBackgroundUpload();
    }
  } catch (error) {
    console.error(`Failed to retry chunk ${chunkId}:`, error);
  }
};

/**
 * Manually retry all failed chunks for a recording
 * @param {string} recordingId - The ID of the recording
 */
export const retryRecording = async (recordingId) => {
  try {
    const chunks = await IndexedDB.getPendingChunks(recordingId);
    
    // Reset retry counts and re-queue all chunks
    for (const chunk of chunks) {
      await IndexedDB.updateChunk(chunk.id, { retryCount: 0, status: 'pending' });
      uploadQueue.push(chunk);
    }
    
    if (!isUploading && isNetworkConnected && uploadQueue.length > 0) {
      startBackgroundUpload();
    }
  } catch (error) {
    console.error(`Failed to retry recording ${recordingId}:`, error);
  }
};

/**
 * Get statistics about pending uploads
 * @returns {Promise<Object>} - Upload statistics
 */
export const getUploadStats = async () => {
  try {
    const allChunks = await IndexedDB.getPendingChunks();
    const incompleteRecordings = await IndexedDB.getIncompleteRecordings();
    
    // Group chunks by recording
    const recordingChunks = {};
    allChunks.forEach(chunk => {
      if (!recordingChunks[chunk.recordingId]) {
        recordingChunks[chunk.recordingId] = [];
      }
      recordingChunks[chunk.recordingId].push(chunk);
    });
    
    return {
      pendingChunks: allChunks.length,
      incompleteRecordings: incompleteRecordings.length,
      isUploading,
      isOnline: isNetworkConnected,
      recordingStats: incompleteRecordings.map(rec => ({
        id: rec.id,
        roomId: rec.roomId,
        userName: rec.userName,
        timestamp: rec.timestamp,
        chunks: recordingChunks[rec.id] ? recordingChunks[rec.id].length : 0
      }))
    };
  } catch (error) {
    console.error('Failed to get upload stats:', error);
    return {
      pendingChunks: 0,
      incompleteRecordings: 0,
      isUploading: false,
      isOnline: isNetworkConnected,
      recordingStats: []
    };
  }
};

// Initialize network listeners when imported
if (typeof window !== 'undefined') {
  initNetworkListeners();
}
