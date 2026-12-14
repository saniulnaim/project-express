// Manual Socket.IO client for trying the chat by hand.
// Run the server first (npm run dev), then in another terminal:
//
//   npx tsx scripts/chat-client.ts admin@example.com admin12345
//   npx tsx scripts/chat-client.ts bob@example.com customer12345   (seeded, like alice and carol)
//   npx tsx scripts/chat-client.ts new@example.com password123     (not in the seed: registered on first run)
//
// Commands:
//   /join <room>     join a room (uses the ack, prints the answer)
//   /leave <room>    leave a room
//   /typing          tell the room you are typing
//   /quit            ask the server to disconnect you ("leave" event)
//   anything else    sends a message to the last room you joined

import { createInterface } from 'node:readline';

import { io, type Socket } from 'socket.io-client';

import type { ClientToServerEvents, ServerToClientEvents } from '../src/socket/events.js';

const BASE = process.env.API_URL ?? 'http://localhost:3000';
const [email = '', password = ''] = process.argv.slice(2);

if (!email || !password) {
  console.log('usage: npx tsx scripts/chat-client.ts <email> <password>');
  process.exit(1);
}

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// Log in over HTTP to get a JWT; register the account if it does not exist yet.
async function getToken(): Promise<string> {
  let res = await post('/auth/login', { email, password });
  if (res.status === 401) {
    console.log(`login failed, registering ${email} ...`);
    res = await post('/auth/register', { email, password, name: email.split('@')[0] ?? email });
  }
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return ((await res.json()) as { token: string }).token;
}

const token = await getToken();
const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(BASE, { auth: { token } });
let room: string | undefined;

// Print every event the server sends, whatever it is.
socket.onAny((event, ...args) => console.log(`\n<- ${event}`, JSON.stringify(args[0] ?? null)));
socket.on('connect', () => console.log(`connected as ${email} (socket ${socket.id})`));
socket.on('connect_error', (err) => console.log('connect_error:', err.message, (err as { data?: unknown }).data));
socket.on('disconnect', (reason) => {
  console.log('disconnected:', reason);
  process.exit(0);
});

const rl = createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  const [cmd, arg] = line.trim().split(/\s+/, 2);
  try {
    if (cmd === '/join' && arg) {
      const res = await socket.timeout(5000).emitWithAck('room:join', { room: arg });
      console.log('ack:', res);
      if (res.ok) room = res.data.room;
    } else if (cmd === '/leave' && arg) {
      console.log('ack:', await socket.timeout(5000).emitWithAck('room:leave', { room: arg }));
    } else if (cmd === '/typing' && room) {
      socket.emit('typing', { room, isTyping: true });
    } else if (cmd === '/quit') {
      socket.emit('leave');
    } else if (line.trim()) {
      if (!room) return console.log('join a room first: /join general');
      console.log('ack:', await socket.timeout(5000).emitWithAck('message:send', { room, text: line }));
    }
  } catch (err) {
    console.log('error:', (err as Error).message); // e.g. ack timed out
  }
});
