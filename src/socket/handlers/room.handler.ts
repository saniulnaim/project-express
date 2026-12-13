import { roomSchema } from '../../validations/room.validation.js';
import { chatRooms, MAX_ROOMS_PER_SOCKET, memberCount, roomKey } from '../rooms.js';
import type { AppServer, AppSocket } from '../types.js';
import { validate } from '../validate.js';

// socket.join(room)  -> this socket starts receiving everything sent to `room`
// socket.leave(room) -> it stops
// Default room:joined / room:left ourselves.
export function registerRoomHandlers(io: AppServer, socket: AppSocket): void {
  socket.on('room:join', (payload) => {
    const data = validate(socket, 'room:join', roomSchema, payload);
    if (!data) return;

    const { room } = data;
    const rooms = chatRooms(socket);

    // Joining twice is harmless (a Set), but don't count it against the limit.
    if (!rooms.includes(room) && rooms.length >= MAX_ROOMS_PER_SOCKET) {
      socket.emit('chat:error', {
        event: 'room:join',
        message: `You can be in at most ${MAX_ROOMS_PER_SOCKET} rooms`,
      });
      return;
    }

    socket.join(roomKey(room));
    console.log(`[socket] ${socket.id} user=${socket.data.user.id} joined ${room}`);

    socket.emit('room:joined', { room, members: memberCount(io, room) });
  });

  socket.on('room:leave', (payload) => {
    const data = validate(socket, 'room:leave', roomSchema, payload);
    if (!data) return;

    const { room } = data;

    if (!chatRooms(socket).includes(room)) {
      socket.emit('chat:error', { event: 'room:leave', message: `You are not in room "${room}"` });
      return;
    }

    socket.leave(roomKey(room));
    console.log(`[socket] ${socket.id} user=${socket.data.user.id} left ${room}`);

    socket.emit('room:left', { room });
  });
}
