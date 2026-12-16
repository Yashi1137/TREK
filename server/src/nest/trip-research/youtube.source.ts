import { excerpt, researchQuery, type FetchFn, type ResearchSource } from './research-source';
import type { TripResearchItem, TripResearchRequest } from '@trek/shared';

const API = 'https://www.googleapis.com/youtube/v3';

interface SearchResponse {
  items?: { id?: { videoId?: string } }[];
}
interface VideosResponse {
  items?: {
    id: string;
    snippet?: { title?: string; description?: string; channelTitle?: string; publishedAt?: string };
    statistics?: { viewCount?: string };
  }[];
}

/**
 * Travel videos through the YouTube Data API v3: a search for the destination,
 * then one videos call for the full descriptions and view counts (search
 * results carry neither). Two requests, 101 quota units, per research.
 */
export class YoutubeSource implements ResearchSource {
  readonly id = 'youtube' as const;

  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  configured(): boolean {
    return !!this.apiKey;
  }

  async search(req: TripResearchRequest, signal: AbortSignal): Promise<TripResearchItem[]> {
    const key = this.apiKey ?? '';
    const search = new URLSearchParams({
      part: 'id',
      type: 'video',
      order: 'relevance',
      maxResults: String(req.limit),
      q: researchQuery(req, 'travel guide things to do'),
      key,
    });
    const found = await this.getJson<SearchResponse>(`${API}/search?${search}`, signal);
    const ids = (found.items ?? []).map((i) => i.id?.videoId).filter((id): id is string => !!id);
    if (ids.length === 0) return [];

    const details = new URLSearchParams({ part: 'snippet,statistics', id: ids.join(','), key });
    const videos = await this.getJson<VideosResponse>(`${API}/videos?${details}`, signal);
    return (videos.items ?? []).map((v) => ({
      source: 'youtube' as const,
      title: v.snippet?.title ?? '',
      excerpt: excerpt(v.snippet?.description ?? ''),
      url: `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`,
      author: v.snippet?.channelTitle ?? null,
      publishedAt: v.snippet?.publishedAt ?? null,
      popularity: Math.max(0, Number.parseInt(v.statistics?.viewCount ?? '0', 10) || 0),
    }));
  }

  private async getJson<T>(url: string, signal: AbortSignal): Promise<T> {
    const res = await this.fetchFn(url, { signal });
    if (!res.ok) throw new Error(`YouTube answered ${res.status}`);
    return (await res.json()) as T;
  }
}
