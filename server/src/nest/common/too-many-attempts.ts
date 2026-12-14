import type { Request } from 'express';

/** The refusal text every per-IP limited auth route has always answered with. */
export const TOO_MANY_ATTEMPTS = 'Too many attempts. Please try again later.';

/**
 * The body of a rate-limit refusal, which tells the client when to try again
 * (`retry_after_seconds`) beside the unchanged error text, and sets the same
 * wait as the standard `Retry-After` header. The caller answers 429 with it.
 */
export function tooManyAttemptsBody(
  req: Request,
  retryAfterSeconds: number,
): { error: string; retry_after_seconds: number } {
  req.res?.setHeader('Retry-After', String(retryAfterSeconds));
  return { error: TOO_MANY_ATTEMPTS, retry_after_seconds: retryAfterSeconds };
}
