import { tripResearchRequestSchema, tripResearchResultSchema } from './trip-research.schema';

import { describe, expect, it } from 'vitest';

describe('tripResearchRequestSchema', () => {
  it('fills the defaults and trims the destination', () => {
    expect(tripResearchRequestSchema.parse({ destination: '  Pondicherry ' })).toEqual({
      destination: 'Pondicherry',
      interests: [],
      limit: 12,
    });
  });

  it('refuses a blank destination, too many interests and a limit out of range', () => {
    expect(tripResearchRequestSchema.safeParse({ destination: ' ' }).success).toBe(false);
    expect(tripResearchRequestSchema.safeParse({ destination: 'Goa', interests: Array(9).fill('x') }).success).toBe(
      false,
    );
    expect(tripResearchRequestSchema.safeParse({ destination: 'Goa', limit: 26 }).success).toBe(false);
  });
});

describe('tripResearchResultSchema', () => {
  it('takes items with their link and the sources used and skipped', () => {
    expect(
      tripResearchResultSchema.safeParse({
        destination: 'Goa',
        items: [
          {
            source: 'reddit',
            title: 't',
            excerpt: 'e',
            url: 'https://www.reddit.com/r/x',
            author: null,
            publishedAt: null,
            popularity: 3,
          },
        ],
        used: ['reddit'],
        skipped: [{ source: 'youtube', reason: 'not_configured' }],
      }).success,
    ).toBe(true);
  });
});
