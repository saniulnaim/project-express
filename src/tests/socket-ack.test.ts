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

// Records events that should NOT arrive when an ack is used.
function spy(client: ClientSocket, event: keyof ServerToClientEvents): unknown[] {
  const calls: unknown[] = [];
  client.on(event, ((payload: unknown) => calls.push(payload)) as never);
  return calls;
}

const settle = () => new Promise((r) => setTimeout(r, 50));

describe('socket acknowledgements', () => {
  it('answers room:join through the callback instead of room:joined', async () => {
    const alice = await newClient(1);
    const joinedEvents = spy(alice, 'room:joined');

    const res = await alice.timeout(1000).emitWithAck('room:join', { room: 'General' });

    expect(res).toEqual({ ok: true, data: { room: 'general', members: 1 } });
    await settle();
    expect(joinedEvents).toHaveLength(0);
  });

  it('returns validation errors in the ack, not as chat:error', async () => {
    const alice = await newClient(1);
    const errors = spy(alice, 'chat:error');

    const res = await alice.timeout(1000).emitWithAck('room:join', { room: 'bad room!' });

    expect(res).toEqual({ ok: false, error: 'Room name must be 1-32 characters: a-z, 0-9 or -' });
    await settle();
    expect(errors).toHaveLength(0);
  });

  it('acks message:send with the same id the room receives', async () => {
    const alice = await newClient(1);
    const bob = await newClient(2);
    await alice.timeout(1000).emitWithAck('room:join', { room: 'general' });
    await bob.timeout(1000).emitWithAck('room:join', { room: 'general' });

    const received = new Promise<{ id: string }>((resolve) => bob.once('message:new', resolve));
    const res = await alice.timeout(1000).emitWithAck('message:send', { room: 'general', text: 'hi' });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.id).toBe((await received).id);
    expect(new Date(res.data.sentAt).toString()).not.toBe('Invalid Date');
  });

  it('rejects message:send to a room the sender is not in', async () => {
    const mallory = await newClient(3);

    const res = await mallory.timeout(1000).emitWithAck('message:send', { room: 'general', text: 'spam' });

    expect(res).toEqual({ ok: false, error: 'You are not in room "general"' });
  });

  it('acks room:leave, and errors when not a member', async () => {
    const alice = await newClient(1);
    await alice.timeout(1000).emitWithAck('room:join', { room: 'general' });

    expect(await alice.timeout(1000).emitWithAck('room:leave', { room: 'general' })).toEqual({
      ok: true,
      data: { room: 'general' },
    });
    expect(await alice.timeout(1000).emitWithAck('room:leave', { room: 'general' })).toEqual({
      ok: false,
      error: 'You are not in room "general"',
    });
  });

  it('ignores a last argument that is not a function', async () => {
    const alice = await newClient(1);
    const raw = alice as unknown as { emit: (...args: unknown[]) => void };

    const joined = new Promise((resolve) => alice.once('room:joined', resolve));
    raw.emit('room:join', { room: 'general' }, 'not-a-callback');

    // falls back to the event, and the server is still alive
    expect(await joined).toEqual({ room: 'general', members: 1 });
    expect(alice.connected).toBe(true);
  });

  it('times out on the client when the server never acks', async () => {
    const alice = await newClient(1);
    const loose = alice as unknown as Socket;
    await alice.timeout(1000).emitWithAck('room:join', { room: 'general' });

    // typing is fire-and-forget: the server never calls a callback
    await expect(
      loose.timeout(200).emitWithAck('typing', { room: 'general', isTyping: true }),
    ).rejects.toThrow('operation has timed out');
  });
});
