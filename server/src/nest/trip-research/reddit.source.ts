import { excerpt, researchQuery, type FetchFn, type ResearchSource } from './research-source';
import type { TripResearchItem, TripResearchRequest } from '@trek/shared';

const TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';
const API = 'https://oauth.reddit.com';
/** Reddit asks every API client to name itself; a generic name, nothing about the install. */
const USER_AGENT = 'server:trek-trip-research:v1';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
}
interface SearchResponse {
  data?: {
    children?: {
      data?: {
        title?: string;
        selftext?: string;
        permalink?: string;
        author?: string;
        created_utc?: number;
        score?: number;
        over_18?: boolean;
      };
    }[];
  };
}

/**
 * Travel threads through Reddit's official API, as an app with client
 * credentials (read-only, no user account). The token is kept until shortly
 * before Reddit says it expires.
 */
export class RedditSource implements ResearchSource {
  readonly id = 'reddit' as const;
  private token: { value: string; until: number } | null = null;

  constructor(
    private readonly clientId: string | undefined,
    private readonly clientSecret: string | undefined,
    private readonly fetchFn: FetchFn = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  configured(): boolean {
    return !!this.clientId && !!this.clientSecret;
  }

  async search(req: TripResearchRequest, signal: AbortSignal): Promise<TripResearchItem[]> {
    const token = await this.accessToken(signal);
    const params = new URLSearchParams({
      q: researchQuery(req, 'recommendations'),
      sort: 'relevance',
      t: 'all',
      type: 'link',
      limit: String(req.limit),
      raw_json: '1',
    });
    const res = await this.fetchFn(`${API}/search?${params}`, {
      signal,
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': USER_AGENT },
    });
    if (!res.ok) throw new Error(`Reddit answered ${res.status}`);
    const body = (await res.json()) as SearchResponse;
    return (body.data?.children ?? [])
      .map((c) => c.data)
      .filter((p): p is NonNullable<typeof p> => !!p && !!p.permalink && !p.over_18)
      .map((p) => ({
        source: 'reddit' as const,
        title: p.title ?? '',
        excerpt: excerpt(p.selftext ?? ''),
        url: `https://www.reddit.com${p.permalink}`,
        author: p.author ?? null,
        publishedAt: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : null,
        popularity: Math.max(0, Math.trunc(p.score ?? 0)),
      }));
  }

  private async accessToken(signal: AbortSignal): Promise<string> {
    if (this.token && this.token.until > this.now()) return this.token.value;
    const basic = Buffer.from(`${this.clientId ?? ''}:${this.clientSecret ?? ''}`).toString('base64');
    const res = await this.fetchFn(TOKEN_URL, {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) throw new Error(`Reddit sign-in answered ${res.status}`);
    const body = (await res.json()) as TokenResponse;
    if (!body.access_token) throw new Error('Reddit sign-in gave no token');
    // A minute's margin so a token never expires in the middle of a search.
    const lifetimeMs = Math.max(0, (body.expires_in ?? 3600) - 60) * 1000;
    this.token = { value: body.access_token, until: this.now() + lifetimeMs };
    return body.access_token;
  }
}
