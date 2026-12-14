import { TOO_MANY_ATTEMPTS, tooManyAttemptsBody } from '../../../src/nest/common/too-many-attempts';

import type { Request } from 'express';
import { describe, expect, it, vi } from 'vitest';

describe('tooManyAttemptsBody', () => {
  it('TOOMANY-001: keeps the legacy error text and adds the wait, as body field and Retry-After header', () => {
    const setHeader = vi.fn();
    const req = { res: { setHeader } } as unknown as Request;

    expect(tooManyAttemptsBody(req, 720)).toEqual({ error: TOO_MANY_ATTEMPTS, retry_after_seconds: 720 });
    expect(TOO_MANY_ATTEMPTS).toBe('Too many attempts. Please try again later.');
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '720');
  });

  it('TOOMANY-002: still answers the body when the request carries no response object', () => {
    expect(tooManyAttemptsBody({} as Request, 5)).toEqual({ error: TOO_MANY_ATTEMPTS, retry_after_seconds: 5 });
  });
});
