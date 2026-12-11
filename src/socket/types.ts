import type { DefaultEventsMap, Server, Socket } from 'socket.io';

import type { AuthPayload } from '../lib/auth.js';

// What we keep on socket.data for each connection.
// Filled by the auth middleware, read by every handler.
export interface SocketData {
  user: AuthPayload;
  tokenExpiresAt: number; // ms timestamp from the JWT's exp claim
}

// Server/Socket with socket.data typed. The three DefaultEventsMap slots
// (client->server, server->client, server<->server events) stay untyped for now.
export type AppServer = Server<DefaultEventsMap, DefaultEventsMap, DefaultEventsMap, SocketData>;
export type AppSocket = Socket<DefaultEventsMap, DefaultEventsMap, DefaultEventsMap, SocketData>;
