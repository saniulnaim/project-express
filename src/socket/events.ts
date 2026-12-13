import type { AuthPayload } from '../lib/auth.js';

// The contract between client and server: every event name and its payload.
// Socket.IO uses these maps to type socket.on(...) and socket.emit(...),
// so a typo in an event name or a wrong payload is a compile error.


export interface ChatMessage {
  id: string;
  room: string;
  text: string;
  userId: number;
  sentAt: string; // ISO date
}

export interface Welcome {
  socketId: string;
  user: AuthPayload;
  online: number;
  connectedAt: string;
}

// Events the CLIENT emits and the SERVER listens to (socket.on on the server).
export interface ClientToServerEvents {
  'message:send': (payload: { room: string; text: string }) => void;
  typing: (payload: { room: string; isTyping: boolean }) => void;
  leave: () => void;
  'room:join': (payload: { room: string }) => void;
  'room:leave': (payload: { room: string }) => void;
}

// Events the SERVER emits and the CLIENT listens to.
export interface ServerToClientEvents {
  welcome: (payload: Welcome) => void;
  'auth:expired': () => void;
  'message:new': (message: ChatMessage) => void;
  typing: (payload: { room: string; userId: number; isTyping: boolean }) => void;
  'chat:error': (payload: { event: string; message: string }) => void;
  'room:joined': (payload: { room: string; members: number }) => void;
  'room:left': (payload: { room: string }) => void;
}
