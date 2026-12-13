import { z } from 'zod';

// Room names: "general", "team-a", "room-42".
// Lowercased so "General" and "general" are the same room.
export const roomNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{1,32}$/, 'Room name must be 1-32 characters: a-z, 0-9 or -');

export const roomSchema = z.strictObject({
  room: roomNameSchema,
});
