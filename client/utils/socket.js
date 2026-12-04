import {io} from 'socket.io-client';

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// Socket.io connection with reconnection options
const socket = io(SOCKET_URL, {
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  timeout: 20000,
  autoConnect: true
});

// Simplified logging with conditional debug mode
const DEBUG = process.env.NODE_ENV !== 'production';
const logEvent = (event, ...args) => {
  if (DEBUG) console.log(`Socket ${event}:`, ...args);
};

socket.on('connect', () => logEvent('connected', socket.id));
socket.on('disconnect', (reason) => logEvent('disconnected', reason));
socket.on('reconnect', (attemptNumber) => logEvent('reconnected', `after ${attemptNumber} attempts`));
socket.on('reconnect_attempt', (attemptNumber) => logEvent('reconnection attempt', attemptNumber));
socket.on('reconnect_error', (error) => logEvent('reconnection error', error.message));
socket.on('reconnect_failed', () => logEvent('reconnection failed'));

export default socket;