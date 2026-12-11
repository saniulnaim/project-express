import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

import { registerConnectionHandlers } from './handlers/connection.handler.js';

// Socket.IO setup.
//
// Express itself does not own a network socket: app.listen() secretly calls
// http.createServer(app). Socket.IO needs that same http.Server so both can
// share one port:
//   - normal HTTP requests  -> Express (routes, middlewares)
//   - /socket.io/* requests -> Socket.IO (handshake, then WebSocket upgrade)
//
// So server.ts creates the http.Server explicitly and passes it here.
export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
    },
    pingInterval: 25_000, // server ping every 25s
    pingTimeout: 20_000, // if no pong in 20s, disconnect the client
  });

  io.on('connection', (socket) => {
    registerConnectionHandlers(io, socket);
  });

  // Handshake failures (bad transport, CORS, later: invalid JWT) never reach
  // 'connection', so log them here.
  io.engine.on('connection_error', (err: { code: number; message: string }) => {
    console.warn(`[socket] connection error ${err.code}: ${err.message}`);
  });

  return io;
}
