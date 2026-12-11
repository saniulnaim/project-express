import type { DefaultEventsMap, Server, Socket } from 'socket.io';

import type { AuthPayload } from '../lib/auth.js';
import type { ClientToServerEvents, ServerToClientEvents } from './events.js';

// What we keep on socket.data for each connection.
// Filled by the auth middleware, read by every handler.
export interface SocketData {
  user: AuthPayload;
  tokenExpiresAt: number; // ms timestamp from the JWT's exp claim
}

export type AppServer = Server<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
