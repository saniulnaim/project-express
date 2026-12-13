import type { AppSocket } from './types.js';

// Acknowledgement = the server answers ONE specific emit, like an HTTP response.
// Client: socket.emit('room:join', { room }, (res) => { ... })
// Server: socket.on('room:join', (payload, ack) => ack({ ok: true, data }))
// The callback runs on the client, with the arguments the server passed.

export type AckResponse<T> = { ok: true; data: T } | { ok: false; error: string };
export type Ack<T> = (response: AckResponse<T>) => void;

// Types are a promise, not a guarantee: a client can send anything as the
// last argument (emit('room:join', { room }, 'x')). Only a real function is an ack.
export function asAck<T>(ack: unknown): Ack<T> | undefined {
  return typeof ack === 'function' ? (ack as Ack<T>) : undefined;
}

// Report a failure to the sender only: through the ack if they gave one,
// otherwise as a chat:error event (clients that don't use acks).
export function fail(
  socket: AppSocket,
  event: string,
  error: string,
  ack?: Ack<never>,
): void {
  if (ack) ack({ ok: false, error });
  else socket.emit('chat:error', { event, message: error });
}
