import type { AuthPayload } from '../lib/auth.js';
import type { Ack } from './ack.js';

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
// A last `ack` parameter = the client may pass a callback and get an answer.
// It is optional: without it the server answers with events as before.
export interface ClientToServerEvents {
  'message:send': (
    payload: { room: string; text: string },
    ack?: Ack<{ id: string; sentAt: string }>,
  ) => void;
  typing: (payload: { room: string; isTyping: boolean }) => void; // fire-and-forget
  leave: () => void;
  'room:join': (payload: { room: string }, ack?: Ack<{ room: string; members: number }>) => void;
  'room:leave': (payload: { room: string }, ack?: Ack<{ room: string }>) => void;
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
