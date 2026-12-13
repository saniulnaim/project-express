import { type Ack, fail } from './ack.js';
import type { AppServer, AppSocket } from './types.js';

const PREFIX = 'room:';

export const MAX_ROOMS_PER_SOCKET = 10;

// "general" -> "room:general" (the name Socket.IO actually uses)
export function roomKey(name: string): string {
  return PREFIX + name;
}

// Chat rooms this socket is in, as the client knows them ("general").
export function chatRooms(socket: AppSocket): string[] {
  return [...socket.rooms]
    .filter((room) => room.startsWith(PREFIX))
    .map((room) => room.slice(PREFIX.length));
}

// How many sockets are in a chat room right now.
export function memberCount(io: AppServer, name: string): number {
  return io.of('/').adapter.rooms.get(roomKey(name))?.size ?? 0;
}

// True if the socket is in the room. Otherwise tells only the sender
// and returns false, so the handler can stop.
export function requireMember(
  socket: AppSocket,
  event: string,
  name: string,
  ack?: Ack<never>,
): boolean {
  if (chatRooms(socket).includes(name)) return true;

  fail(socket, event, `You are not in room "${name}"`, ack);
  return false;
}
