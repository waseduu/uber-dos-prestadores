import { io } from 'socket.io-client';

const URL = 'http://localhost:3001';
let socket = null;

export function connectSocket(token) {
  if (socket?.connected) return socket;

  socket = io(URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  socket.on('connect_error', (err) => {
    console.error('Socket connection error:', err.message);
  });

  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
