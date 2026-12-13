import type { Server as HttpServer } from 'node:http';
import { Server, type DefaultEventsMap } from 'socket.io';

import type { ClientToServerEvents, ServerToClientEvents } from './events.js';
import { registerChatHandlers } from './handlers/chat.handler.js';
import { registerConnectionHandlers } from './handlers/connection.handler.js';
import { registerRoomHandlers } from './handlers/room.handler.js';
import { socketAuth } from './middlewares/auth.js';
import type { AppServer, SocketData } from './types.js';

export function createSocketServer(httpServer: HttpServer): AppServer {
  const io: AppServer = new Server<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>(httpServer, {
    cors: {
      origin: '*',
    },
    pingInterval: 25_000, // server ping every 25s
    pingTimeout: 20_000, // if no pong in 20s, disconnect the client
  });

  io.use(socketAuth);

  io.on('connection', (socket) => {
    registerConnectionHandlers(io, socket);
    registerChatHandlers(io, socket);
    registerRoomHandlers(io, socket);
  });

  // Engine-level handshake failures (bad transport, CORS) never reach
  // 'connection', so log them here. Auth rejections are logged by socketAuth.
  io.engine.on('connection_error', (err: { code: number; message: string }) => {
    console.warn(`[socket] connection error ${err.code}: ${err.message}`);
  });

  return io;
}
