// TRIPRES-001 to -011: the trip research sources, the service that merges them, and the MCP tool.
import { RedditSource } from '../../../../src/nest/trip-research/reddit.source';
import { excerpt, EXCERPT_CHARS, type ResearchSource } from '../../../../src/nest/trip-research/research-source';
import { TripResearchMcp } from '../../../../src/nest/trip-research/trip-research.mcp';
import { TripResearchService } from '../../../../src/nest/trip-research/trip-research.service';
import { YoutubeSource } from '../../../../src/nest/trip-research/youtube.source';
import type { TripResearchItem, TripResearchRequest } from '@trek/shared';

import { describe, expect, it, vi } from 'vitest';

const REQ: TripResearchRequest = { destination: 'Pondicherry', interests: ['food', 'beaches'], limit: 5 };
const signal = new AbortController().signal;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function item(source: TripResearchItem['source'], popularity: number): TripResearchItem {
  return {
    source,
    title: `${source} ${popularity}`,
    excerpt: '',
    url: 'https://example.com/',
    author: null,
    publishedAt: null,
    popularity,
  };
}

function fakeSource(
  id: TripResearchItem['source'],
  configured: boolean,
  run: () => Promise<TripResearchItem[]>,
): ResearchSource {
  return { id, configured: () => configured, search: run };
}

describe('YoutubeSource', () => {
  it('TRIPRES-001: searches, then reads descriptions and views, and links each video', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [{ id: { videoId: 'abc' } }, { id: {} }] }))
      .mockResolvedValueOnce(
        json({
          items: [
            {
              id: 'abc',
              snippet: {
                title: '4 days in Pondicherry',
                description: 'Visit  Promenade\nBeach',
                channelTitle: 'Nomad',
                publishedAt: '2026-01-02T00:00:00Z',
              },
              statistics: { viewCount: '120000' },
            },
          ],
        }),
      );
    const items = await new YoutubeSource('KEY', fetchFn as unknown as typeof fetch).search(REQ, signal);

    const searchUrl = new URL(String(fetchFn.mock.calls[0][0]));
    expect(searchUrl.searchParams.get('q')).toBe('Pondicherry food beaches travel guide things to do');
    expect(searchUrl.searchParams.get('maxResults')).toBe('5');
    expect(new URL(String(fetchFn.mock.calls[1][0])).searchParams.get('id')).toBe('abc');
    expect(items).toEqual([
      {
        source: 'youtube',
        title: '4 days in Pondicherry',
        excerpt: 'Visit Promenade Beach',
        url: 'https://www.youtube.com/watch?v=abc',
        author: 'Nomad',
        publishedAt: '2026-01-02T00:00:00Z',
        popularity: 120000,
      },
    ]);
  });

  it('TRIPRES-002: no key means not configured; an error status throws', async () => {
    expect(new YoutubeSource(undefined).configured()).toBe(false);
    const fetchFn = vi.fn().mockResolvedValue(json({}, 403));
    await expect(new YoutubeSource('KEY', fetchFn as unknown as typeof fetch).search(REQ, signal)).rejects.toThrow(
      '403',
    );
  });

  it('TRIPRES-003: a search with no videos makes no second call', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ items: [] }));
    expect(await new YoutubeSource('KEY', fetchFn as unknown as typeof fetch).search(REQ, signal)).toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('RedditSource', () => {
  const post = (over: Record<string, unknown> = {}) => ({
    data: {
      title: 'Pondy tips',
      selftext: 'Try Cafe des Arts',
      permalink: '/r/travel/x/',
      author: 'u1',
      created_utc: 1_700_000_000,
      score: 42,
      ...over,
    },
  });

  it('TRIPRES-004: signs in with client credentials, searches and drops adult posts', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(json({ access_token: 'T', expires_in: 3600 }))
      .mockResolvedValueOnce(json({ data: { children: [post(), post({ over_18: true }), { data: {} }] } }));
    const items = await new RedditSource('id', 'secret', fetchFn as unknown as typeof fetch).search(REQ, signal);

    const [tokenUrl, tokenInit] = fetchFn.mock.calls[0];
    expect(tokenUrl).toBe('https://www.reddit.com/api/v1/access_token');
    expect(tokenInit.headers.Authorization).toBe(`Basic ${Buffer.from('id:secret').toString('base64')}`);
    expect(fetchFn.mock.calls[1][1].headers.Authorization).toBe('Bearer T');
    expect(items).toEqual([
      {
        source: 'reddit',
        title: 'Pondy tips',
        excerpt: 'Try Cafe des Arts',
        url: 'https://www.reddit.com/r/travel/x/',
        author: 'u1',
        publishedAt: new Date(1_700_000_000_000).toISOString(),
        popularity: 42,
      },
    ]);
  });

  it('TRIPRES-005: keeps the token until a minute before it expires', async () => {
    let now = 0;
    const fetchFn = vi.fn(async (url: string) =>
      url.includes('access_token') ? json({ access_token: 'T', expires_in: 120 }) : json({ data: { children: [] } }),
    );
    const source = new RedditSource('id', 'secret', fetchFn as unknown as typeof fetch, () => now);
    await source.search(REQ, signal);
    now = 59_000;
    await source.search(REQ, signal);
    expect(fetchFn.mock.calls.filter(([u]) => String(u).includes('access_token'))).toHaveLength(1);
    now = 61_000;
    await source.search(REQ, signal);
    expect(fetchFn.mock.calls.filter(([u]) => String(u).includes('access_token'))).toHaveLength(2);
  });

  it('TRIPRES-006: needs both id and secret, and fails when sign-in is refused', async () => {
    expect(new RedditSource('id', undefined).configured()).toBe(false);
    const fetchFn = vi.fn().mockResolvedValue(json({}, 401));
    await expect(new RedditSource('id', 's', fetchFn as unknown as typeof fetch).search(REQ, signal)).rejects.toThrow(
      '401',
    );
  });
});

describe('TripResearchService', () => {
  it('TRIPRES-007: merges sources by popularity and reports skipped and failed ones', async () => {
    const service = TripResearchService.withSources([
      fakeSource('youtube', true, async () => [item('youtube', 10), item('youtube', 500)]),
      fakeSource('reddit', true, async () => {
        throw new Error('down');
      }),
    ]);
    const result = await service.research(REQ);
    expect(result.items.map((i) => i.popularity)).toEqual([500, 10]);
    expect(result.used).toEqual(['youtube']);
    expect(result.skipped).toEqual([{ source: 'reddit', reason: 'failed' }]);
  });

  it('TRIPRES-008: with no keys it answers empty, every source skipped, nothing called', async () => {
    const run = vi.fn();
    const service = TripResearchService.withSources([
      fakeSource('youtube', false, run),
      fakeSource('reddit', false, run),
    ]);
    expect(service.anyConfigured()).toBe(false);
    expect(await service.research(REQ)).toEqual({
      destination: 'Pondicherry',
      items: [],
      used: [],
      skipped: [
        { source: 'youtube', reason: 'not_configured' },
        { source: 'reddit', reason: 'not_configured' },
      ],
    });
    expect(run).not.toHaveBeenCalled();
  });
});

describe('TripResearchService ranking', () => {
  it('TRIPRES-011: takes the sources in turns, each by its own popularity', async () => {
    const service = TripResearchService.withSources([
      fakeSource('youtube', true, async () => [item('youtube', 9000), item('youtube', 90000), item('youtube', 50)]),
      fakeSource('reddit', true, async () => [item('reddit', 7), item('reddit', 300)]),
    ]);
    const { items } = await service.research(REQ);
    expect(items.map((i) => `${i.source}:${i.popularity}`)).toEqual([
      'youtube:90000',
      'reddit:300',
      'youtube:9000',
      'reddit:7',
      'youtube:50',
    ]);
  });
});

describe('research helpers and tool', () => {
  it('TRIPRES-009: an excerpt flattens whitespace and is cut to its limit', () => {
    expect(excerpt(' a \n b ')).toBe('a b');
    const long = excerpt('x'.repeat(EXCERPT_CHARS + 50));
    expect(long).toHaveLength(EXCERPT_CHARS);
    expect(long.endsWith('…')).toBe(true);
  });

  it('TRIPRES-010: research_destination validates its input and answers the result as JSON', async () => {
    const service = TripResearchService.withSources([fakeSource('youtube', true, async () => [item('youtube', 1)])]);
    const tool = new TripResearchMcp(service);
    const res = await tool.researchDestination({ destination: 'Pondicherry' } as TripResearchRequest, {} as never);
    const body = JSON.parse(res.content[0].text);
    expect(body.used).toEqual(['youtube']);
    expect(body.items).toHaveLength(1);
    await expect(tool.researchDestination({ destination: 'x' } as TripResearchRequest, {} as never)).rejects.toThrow();
  });
});
