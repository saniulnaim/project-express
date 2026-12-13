import { randomUUID } from 'node:crypto';

import { sendMessageSchema, typingSchema } from '../../validations/chat.validation.js';
import type { ChatMessage } from '../events.js';
import { requireMember, roomKey } from '../rooms.js';
import type { AppServer, AppSocket } from '../types.js';
import { validate } from '../validate.js';

// Listening = socket.on(event, handler)  -> runs when THIS client emits `event`
// Emitting  = depends on who should receive it:
//   socket.emit(...)            -> only this client
//   socket.broadcast.emit(...)  -> everyone EXCEPT this client
//   io.emit(...)                -> everyone, this client included
//
// Broadcasting to a room = the same two, narrowed with .to(room):
//   io.to(room).emit(...)       -> everyone in the room, this client included
//   socket.to(room).emit(...)   -> everyone in the room EXCEPT this client
export function registerChatHandlers(io: AppServer, socket: AppSocket): void {
  const { user } = socket.data;

  // A message goes to the room it was sent to, sender included,
  // so the sender gets the server's id and timestamp too.
  socket.on('message:send', (payload) => {
    const data = validate(socket, 'message:send', sendMessageSchema, payload);
    if (!data) return;

    // Only members may post; otherwise anyone could write into any room.
    if (!requireMember(socket, 'message:send', data.room)) return;

    const message: ChatMessage = {
      id: randomUUID(),
      room: data.room,
      text: data.text,
      userId: user.id,
      sentAt: new Date().toISOString(),
    };

    io.to(roomKey(data.room)).emit('message:new', message);
  });

  // "X is typing..." -> the other members of that room only.
  socket.on('typing', (payload) => {
    const data = validate(socket, 'typing', typingSchema, payload);
    if (!data) return;

    if (!requireMember(socket, 'typing', data.room)) return;

    socket.to(roomKey(data.room)).emit('typing', {
      room: data.room,
      userId: user.id,
      isTyping: data.isTyping,
    });
  });
}
