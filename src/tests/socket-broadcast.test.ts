import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';

import app from '../app';
import { signToken } from '../lib/auth.js';
import { createSocketServer } from '../socket/index.js';
import type { ClientToServerEvents, ServerToClientEvents } from '../socket/events.js';
import type { AppServer } from '../socket/types.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type Payload<E extends keyof ServerToClientEvents> = Parameters<ServerToClientEvents[E]>[0];

let httpServer: HttpServer;
let io: AppServer;
let url: string;
const clients: ClientSocket[] = [];

beforeAll(async () => {
  httpServer = createServer(app);
  io = createSocketServer(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(() => {
  for (const client of clients.splice(0)) client.disconnect();
});

afterAll(async () => {
  await new Promise<void>((resolve) => io.close(() => resolve()));
});

// A connected client that has joined the given rooms.
async function newClient(userId: number, rooms: string[]): Promise<ClientSocket> {
  const token = signToken({ id: userId, role: 'CUSTOMER' });
  const client: ClientSocket = connect(url, { transports: ['websocket'], forceNew: true, auth: { token } });
  clients.push(client);
  await next(client, 'welcome');
  for (const room of rooms) {
    const joined = next(client, 'room:joined');
    client.emit('room:join', { room });
    await joined;
  }
  return client;
}

function next<E extends keyof ServerToClientEvents>(client: ClientSocket, event: E): Promise<Payload<E>> {
  return new Promise((resolve) => {
    client.once(event, ((payload: Payload<E>) => resolve(payload)) as never);
  });
}

// Resolves true if `event` arrives within `ms`, false otherwise.
function arrives(client: ClientSocket, event: keyof ServerToClientEvents, ms = 150): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    client.once(event, () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

describe('broadcasting to a room', () => {
  it('io.to(room): a message reaches every member, sender included, and nobody else', async () => {
    const alice = await newClient(1, ['general']);
    const bob = await newClient(2, ['general']);
    const carol = await newClient(3, ['random']);

    const toAlice = next(alice, 'message:new');
    const toBob = next(bob, 'message:new');
    const toCarol = arrives(carol, 'message:new');
    alice.emit('message:send', { room: 'general', text: 'hi team' });

    const message = await toBob;
    expect(message).toMatchObject({ room: 'general', text: 'hi team', userId: 1 });
    expect(await toAlice).toEqual(message);
    expect(await toCarol).toBe(false);
  });

  it('socket.to(room): typing reaches the other members only', async () => {
    const alice = await newClient(1, ['general']);
    const bob = await newClient(2, ['general']);
    const carol = await newClient(3, ['random']);

    const toBob = next(bob, 'typing');
    const echoedToAlice = arrives(alice, 'typing');
    const toCarol = arrives(carol, 'typing');
    alice.emit('typing', { room: 'general', isTyping: true });

    expect(await toBob).toEqual({ room: 'general', userId: 1, isTyping: true });
    expect(await echoedToAlice).toBe(false);
    expect(await toCarol).toBe(false);
  });

  it('rejects sending to a room you have not joined', async () => {
    const mallory = await newClient(9, []);
    const bob = await newClient(2, ['general']);

    const error = next(mallory, 'chat:error');
    const toBob = arrives(bob, 'message:new');
    mallory.emit('message:send', { room: 'general', text: 'sneaky' });

    expect(await error).toEqual({ event: 'message:send', message: 'You are not in room "general"' });
    expect(await toBob).toBe(false);
  });

  it('rejects typing in a room you have not joined', async () => {
    const mallory = await newClient(9, []);

    const error = next(mallory, 'chat:error');
    mallory.emit('typing', { room: 'general', isTyping: true });

    expect((await error).event).toBe('typing');
  });

  it('stops delivering to a socket after it leaves the room', async () => {
    const alice = await newClient(1, ['general']);
    const bob = await newClient(2, ['general']);

    const left = next(bob, 'room:left');
    bob.emit('room:leave', { room: 'general' });
    await left;

    const toBob = arrives(bob, 'message:new');
    const toAlice = next(alice, 'message:new');
    alice.emit('message:send', { room: 'general', text: 'still there?' });

    await toAlice;
    expect(await toBob).toBe(false);
  });

  it('a socket in two rooms gets both, told apart by message.room', async () => {
    const alice = await newClient(1, ['general', 'random']);
    const bob = await newClient(2, ['general']);
    const carol = await newClient(3, ['random']);

    const received: string[] = [];
    alice.on('message:new', (m) => received.push(`${m.room}:${m.text}`));

    const bobDone = next(bob, 'message:new');
    const carolDone = next(carol, 'message:new');
    bob.emit('message:send', { room: 'general', text: 'from bob' });
    carol.emit('message:send', { room: 'random', text: 'from carol' });
    await Promise.all([bobDone, carolDone]);
    await new Promise((r) => setTimeout(r, 50));

    expect(received.sort()).toEqual(['general:from bob', 'random:from carol']);
  });
});
