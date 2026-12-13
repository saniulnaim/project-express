import { roomSchema } from '../../validations/room.validation.js';
import { asAck, fail } from '../ack.js';
import { chatRooms, MAX_ROOMS_PER_SOCKET, memberCount, requireMember, roomKey } from '../rooms.js';
import type { AppServer, AppSocket } from '../types.js';
import { validate } from '../validate.js';

// socket.join(room)  -> this socket starts receiving everything sent to `room`
// socket.leave(room) -> it stops
// Default room:joined / room:left ourselves.
// With an ack the answer goes to the callback instead of those events.
export function registerRoomHandlers(io: AppServer, socket: AppSocket): void {
  socket.on('room:join', (payload, callback) => {
    const ack = asAck<{ room: string; members: number }>(callback);

    const data = validate(socket, 'room:join', roomSchema, payload, ack);
    if (!data) return;

    const { room } = data;
    const rooms = chatRooms(socket);

    // Joining twice is harmless (a Set), but don't count it against the limit.
    if (!rooms.includes(room) && rooms.length >= MAX_ROOMS_PER_SOCKET) {
      fail(socket, 'room:join', `You can be in at most ${MAX_ROOMS_PER_SOCKET} rooms`, ack);
      return;
    }

    socket.join(roomKey(room));
    console.log(`[socket] ${socket.id} user=${socket.data.user.id} joined ${room}`);

    const joined = { room, members: memberCount(io, room) };
    if (ack) ack({ ok: true, data: joined });
    else socket.emit('room:joined', joined);
  });

  socket.on('room:leave', (payload, callback) => {
    const ack = asAck<{ room: string }>(callback);

    const data = validate(socket, 'room:leave', roomSchema, payload, ack);
    if (!data) return;

    const { room } = data;

    if (!requireMember(socket, 'room:leave', room, ack)) return;

    socket.leave(roomKey(room));
    console.log(`[socket] ${socket.id} user=${socket.data.user.id} left ${room}`);

    if (ack) ack({ ok: true, data: { room } });
    else socket.emit('room:left', { room });
  });
}
