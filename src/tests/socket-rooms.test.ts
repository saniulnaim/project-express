import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';

import app from '../app';
import { signToken } from '../lib/auth.js';
import { createSocketServer } from '../socket/index.js';
import type { ClientToServerEvents, ServerToClientEvents } from '../socket/events.js';
import { MAX_ROOMS_PER_SOCKET, memberCount, roomKey } from '../socket/rooms.js';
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

async function newClient(userId: number): Promise<ClientSocket> {
  const token = signToken({ id: userId, role: 'CUSTOMER' });
  const client: ClientSocket = connect(url, { transports: ['websocket'], forceNew: true, auth: { token } });
  clients.push(client);
  await new Promise((resolve) => client.once('welcome', resolve));
  return client;
}

function next<E extends keyof ServerToClientEvents>(client: ClientSocket, event: E): Promise<Payload<E>> {
  return new Promise((resolve) => {
    client.once(event, ((payload: Payload<E>) => resolve(payload)) as never);
  });
}

async function join(client: ClientSocket, room: string): Promise<Payload<'room:joined'>> {
  const joined = next(client, 'room:joined');
  client.emit('room:join', { room });
  return joined;
}

// The server sees a disconnect a moment after the client does.
async function waitFor(check: () => boolean): Promise<void> {
  for (let i = 0; i < 50 && !check(); i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe('socket room management', () => {
  it('joins a room and reports how many members it has', async () => {
    const alice = await newClient(1);
    const bob = await newClient(2);

    expect(await join(alice, 'general')).toEqual({ room: 'general', members: 1 });
    expect(await join(bob, 'general')).toEqual({ room: 'general', members: 2 });
  });

  it('normalises the room name and stores it with a prefix', async () => {
    const alice = await newClient(1);

    expect((await join(alice, '  Team-A ')).room).toBe('team-a');
    expect(io.of('/').adapter.rooms.has(roomKey('team-a'))).toBe(true);
    expect(io.of('/').adapter.rooms.has('team-a')).toBe(false);
  });

  it('leaves a room', async () => {
    const alice = await newClient(1);
    await join(alice, 'general');

    const left = next(alice, 'room:left');
    alice.emit('room:leave', { room: 'general' });

    expect(await left).toEqual({ room: 'general' });
    expect(memberCount(io, 'general')).toBe(0);
  });

  it('rejects leaving a room you are not in', async () => {
    const alice = await newClient(1);

    const error = next(alice, 'chat:error');
    alice.emit('room:leave', { room: 'general' });

    expect(await error).toEqual({ event: 'room:leave', message: 'You are not in room "general"' });
  });

  it('rejects an invalid room name', async () => {
    const alice = await newClient(1);

    const error = next(alice, 'chat:error');
    alice.emit('room:join', { room: 'no spaces!' });

    expect((await error).event).toBe('room:join');
  });

  it(`limits a socket to ${MAX_ROOMS_PER_SOCKET} rooms`, async () => {
    const alice = await newClient(1);
    for (let i = 0; i < MAX_ROOMS_PER_SOCKET; i++) {
      await join(alice, `room-${i}`);
    }

    const error = next(alice, 'chat:error');
    alice.emit('room:join', { room: 'one-too-many' });

    expect((await error).message).toBe(`You can be in at most ${MAX_ROOMS_PER_SOCKET} rooms`);
    // Re-joining a room it is already in is still fine.
    expect((await join(alice, 'room-0')).room).toBe('room-0');
  });

  it('removes a disconnected socket from its rooms', async () => {
    const alice = await newClient(1);
    const bob = await newClient(2);
    await join(alice, 'general');
    await join(bob, 'general');

    alice.disconnect();
    await waitFor(() => memberCount(io, 'general') === 1);

    expect(memberCount(io, 'general')).toBe(1);
  });
});
