/**
 * Utility for managing IndexedDB storage for failed uploads
 */

const DB_NAME = 'VartaCastStorage';
const DB_VERSION = 1;
const CHUNKS_STORE = 'recordingChunks';
const METADATA_STORE = 'recordingMetadata';

/**
 * Initialize the IndexedDB database
 * @returns {Promise<IDBDatabase>} - The opened database
 */
export const initDB = () => {
  return new Promise((resolve, reject) => {
    // Check if IndexedDB is supported
    if (!window.indexedDB) {
      console.error("Your browser doesn't support IndexedDB");
      reject("IndexedDB not supported");
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      console.error("Database error:", event.target.error);
      reject(event.target.error);
    };

    request.onsuccess = (event) => {
      const db = event.target.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Create object store for recording chunks
      if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
        const chunksStore = db.createObjectStore(CHUNKS_STORE, { keyPath: 'id' });
        chunksStore.createIndex('recordingId', 'recordingId', { unique: false });
        chunksStore.createIndex('status', 'status', { unique: false });
        chunksStore.createIndex('retryCount', 'retryCount', { unique: false });
        chunksStore.createIndex('timestamp', 'timestamp', { unique: false });
      }

      // Create object store for recording metadata
      if (!db.objectStoreNames.contains(METADATA_STORE)) {
        const metadataStore = db.createObjectStore(METADATA_STORE, { keyPath: 'id' });
        metadataStore.createIndex('roomId', 'roomId', { unique: false });
        metadataStore.createIndex('status', 'status', { unique: false });
      }
    };
  });
};

/**
 * Store a recording chunk in IndexedDB
 * @param {Object} chunk - The chunk to store
 * @returns {Promise<string>} - The ID of the stored chunk
 */
export const storeChunk = async (chunk) => {
  const db = await initDB();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([CHUNKS_STORE], 'readwrite');
    const store = transaction.objectStore(CHUNKS_STORE);
    
    // Add upload status information to chunk
    const storedChunk = {
      ...chunk,
      status: 'pending',
      retryCount: 0,
      timestamp: Date.now(),
      id: chunk.id || `chunk-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
    };
    
    const request = store.put(storedChunk);
    
    request.onsuccess = () => {
      resolve(storedChunk.id);
    };
    
    request.onerror = (event) => {
      console.error("Error storing chunk:", event.target.error);
      reject(event.target.error);
    };
    
    transaction.oncomplete = () => {
      db.close();
    };
  });
};

/**
 * Store recording metadata in IndexedDB
 * @param {Object} metadata - The recording metadata
 * @returns {Promise<string>} - The ID of the stored metadata
 */
export const storeRecordingMetadata = async (metadata) => {
  const db = await initDB();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([METADATA_STORE], 'readwrite');
    const store = transaction.objectStore(METADATA_STORE);
    
    // Ensure we have an ID
    const storedMetadata = {
      ...metadata,
      status: metadata.status || 'incomplete',
      timestamp: Date.now(),
      id: metadata.id || metadata.recordingId || `recording-${Date.now()}`
    };
    
    const request = store.put(storedMetadata);
    
    request.onsuccess = () => {
      resolve(storedMetadata.id);
    };
    
    request.onerror = (event) => {
      console.error("Error storing metadata:", event.target.error);
      reject(event.target.error);
    };
    
    transaction.oncomplete = () => {
      db.close();
    };
  });
};

/**
 * Update a chunk's status in IndexedDB
 * @param {string} chunkId - The ID of the chunk to update
 * @param {Object} updates - The properties to update
 * @returns {Promise<Object>} - The updated chunk
 */
export const updateChunk = async (chunkId, updates) => {
  const db = await initDB();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([CHUNKS_STORE], 'readwrite');
    const store = transaction.objectStore(CHUNKS_STORE);
    
    const getRequest = store.get(chunkId);
    
    getRequest.onsuccess = () => {
      const chunk = getRequest.result;
      if (!chunk) {
        reject(new Error(`Chunk ${chunkId} not found`));
        return;
      }
      
      const updatedChunk = { ...chunk, ...updates };
      const updateRequest = store.put(updatedChunk);
      
      updateRequest.onsuccess = () => {
        resolve(updatedChunk);
      };
      
      updateRequest.onerror = (event) => {
        console.error("Error updating chunk:", event.target.error);
        reject(event.target.error);
      };
    };
    
    getRequest.onerror = (event) => {
      console.error("Error retrieving chunk:", event.target.error);
      reject(event.target.error);
    };
    
    transaction.oncomplete = () => {
      db.close();
    };
  });
};

/**
 * Update recording metadata in IndexedDB
 * @param {string} recordingId - The ID of the recording to update
 * @param {Object} updates - The properties to update
 * @returns {Promise<Object>} - The updated metadata
 */
export const updateRecordingMetadata = async (recordingId, updates) => {
  const db = await initDB();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([METADATA_STORE], 'readwrite');
    const store = transaction.objectStore(METADATA_STORE);
    
    const getRequest = store.get(recordingId);
    
    getRequest.onsuccess = () => {
      const metadata = getRequest.result;
      if (!metadata) {
        reject(new Error(`Recording metadata ${recordingId} not found`));
        return;
      }
      
      const updatedMetadata = { ...metadata, ...updates };
      const updateRequest = store.put(updatedMetadata);
      
      updateRequest.onsuccess = () => {
        resolve(updatedMetadata);
      };
      
      updateRequest.onerror = (event) => {
        console.error("Error updating metadata:", event.target.error);
        reject(event.target.error);
      };
    };
    
    getRequest.onerror = (event) => {
      console.error("Error retrieving metadata:", event.target.error);
      reject(event.target.error);
    };
    
    transaction.oncomplete = () => {
      db.close();
    };
  });
};

/**
 * Get all pending chunks for a specific recording
 * @param {string} recordingId - The ID of the recording
 * @returns {Promise<Array>} - Array of pending chunks
 */
export const getPendingChunks = async (recordingId = null) => {
  const db = await initDB();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([CHUNKS_STORE], 'readonly');
    const store = transaction.objectStore(CHUNKS_STORE);
    
    let request;
    if (recordingId) {
      const index = store.index('recordingId');
      request = index.getAll(IDBKeyRange.only(recordingId));
    } else {
      request = store.getAll();
    }
    
    request.onsuccess = () => {
      // Filter for pending chunks
      const chunks = request.result.filter(chunk => chunk.status === 'pending');
      resolve(chunks);
    };
    
    request.onerror = (event) => {
      console.error("Error getting chunks:", event.target.error);
      reject(event.target.error);
    };
    
    transaction.oncomplete = () => {
      db.close();
    };
  });
};

/**
 * Get all incomplete recordings
 * @returns {Promise<Array>} - Array of incomplete recording metadata
 */
export const getIncompleteRecordings = async () => {
  const db = await initDB();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([METADATA_STORE], 'readonly');
    const store = transaction.objectStore(METADATA_STORE);
    const index = store.index('status');
    
    const request = index.getAll(IDBKeyRange.only('incomplete'));
    
    request.onsuccess = () => {
      resolve(request.result);
    };
    
    request.onerror = (event) => {
      console.error("Error getting incomplete recordings:", event.target.error);
      reject(event.target.error);
    };
    
    transaction.oncomplete = () => {
      db.close();
    };
  });
};

/**
 * Delete a chunk from IndexedDB
 * @param {string} chunkId - The ID of the chunk to delete
 * @returns {Promise<void>}
 */
export const deleteChunk = async (chunkId) => {
  const db = await initDB();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([CHUNKS_STORE], 'readwrite');
    const store = transaction.objectStore(CHUNKS_STORE);
    
    const request = store.delete(chunkId);
    
    request.onsuccess = () => {
      resolve();
    };
    
    request.onerror = (event) => {
      console.error("Error deleting chunk:", event.target.error);
      reject(event.target.error);
    };
    
    transaction.oncomplete = () => {
      db.close();
    };
  });
};

/**
 * Delete a recording and all its chunks from IndexedDB
 * @param {string} recordingId - The ID of the recording to delete
 * @returns {Promise<void>}
 */
export const deleteRecording = async (recordingId) => {
  const db = await initDB();
  
  return new Promise(async (resolve, reject) => {
    try {
      // First get all chunks for this recording
      const chunks = await getPendingChunks(recordingId);
      
      const transaction = db.transaction([CHUNKS_STORE, METADATA_STORE], 'readwrite');
      const chunksStore = transaction.objectStore(CHUNKS_STORE);
      const metadataStore = transaction.objectStore(METADATA_STORE);
      
      // Delete the metadata
      metadataStore.delete(recordingId);
      
      // Delete all chunks
      for (const chunk of chunks) {
        chunksStore.delete(chunk.id);
      }
      
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      
      transaction.onerror = (event) => {
        console.error("Error deleting recording:", event.target.error);
        reject(event.target.error);
      };
    } catch (error) {
      console.error("Error in deleteRecording:", error);
      reject(error);
    }
  });
};
