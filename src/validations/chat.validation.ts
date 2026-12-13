import { z } from 'zod';

import { roomNameSchema } from './room.validation.js';

export const MESSAGE_MAX_LENGTH = 1000;

// Every chat event says which room it is for.
export const sendMessageSchema = z.strictObject({
  room: roomNameSchema,
  text: z.string().trim().min(1, 'Message cannot be empty').max(MESSAGE_MAX_LENGTH),
});

export const typingSchema = z.strictObject({
  room: roomNameSchema,
  isTyping: z.boolean(),
});
