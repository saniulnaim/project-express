import type { z } from 'zod';

import type { AppSocket } from './types.js';

// Event payloads come from the client, so TypeScript types are a promise,
// not a guarantee. Check at runtime with zod.
// Returns the parsed data, or undefined after telling the sender what was wrong.
export function validate<S extends z.ZodType>(
  socket: AppSocket,
  event: string,
  schema: S,
  payload: unknown,
): z.output<S> | undefined {
  const result = schema.safeParse(payload);

  if (!result.success) {
    // only the sender gets the error, not everyone else
    socket.emit('chat:error', {
      event,
      message: result.error.issues[0]?.message ?? 'Invalid payload',
    });
    return undefined;
  }

  return result.data;
}
