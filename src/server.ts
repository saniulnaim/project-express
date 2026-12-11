
import { createServer } from 'node:http';

import app from './app';
import { createSocketServer } from './socket/index.js';

const port = Number(process.env.PORT) || 3000;

// One http.Server shared by Express (HTTP) and Socket.IO (WebSocket).
const httpServer = createServer(app);
const io = createSocketServer(httpServer);

httpServer.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
  console.log(`Socket.IO listening on ws://localhost:${port}/socket.io/`);
});

// To shutdown
function shutdown(signal: string): void {
  console.log(`${signal} received, closing server...`);
  io.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
  // Safety net if something still hangs.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
