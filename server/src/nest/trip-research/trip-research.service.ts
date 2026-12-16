import { readEnv } from '../../app-config';
import { RedditSource } from './reddit.source';
import type { ResearchSource } from './research-source';
import { YoutubeSource } from './youtube.source';
import { Injectable, Logger } from '@nestjs/common';
import type { TripResearchItem, TripResearchRequest, TripResearchResult } from '@trek/shared';

/** One slow source must not hold the whole answer back. */
const RESEARCH_TIMEOUT_MS = 12_000;

/**
 * Asks every configured source at once and merges what comes back: each
 * source ranked by its own popularity, then taken in turns, since YouTube views
 * and Reddit upvotes are not on one scale. A source without a key is skipped and one that fails is
 * reported, so research answers with whatever is available rather than not at all.
 */
@Injectable()
export class TripResearchService {
  private readonly logger = new Logger(TripResearchService.name);
  private readonly sources: readonly ResearchSource[];

  constructor() {
    const maps = readEnv().maps;
    this.sources = [
      new YoutubeSource(maps.youtubeApiKey),
      new RedditSource(maps.redditClientId, maps.redditClientSecret),
    ];
  }

  /** Swaps the sources, for tests. */
  static withSources(sources: readonly ResearchSource[]): TripResearchService {
    const service = Object.create(TripResearchService.prototype) as TripResearchService;
    Object.assign(service, { sources, logger: new Logger(TripResearchService.name) });
    return service;
  }

  anyConfigured(): boolean {
    return this.sources.some((s) => s.configured());
  }

  async research(req: TripResearchRequest): Promise<TripResearchResult> {
    const result: TripResearchResult = { destination: req.destination, items: [], used: [], skipped: [] };
    const signal = AbortSignal.timeout(RESEARCH_TIMEOUT_MS);
    const ready = this.sources.filter((s) => {
      if (!s.configured()) result.skipped.push({ source: s.id, reason: 'not_configured' });
      return s.configured();
    });
    const answers = await Promise.allSettled(ready.map((s) => s.search(req, signal)));
    const lists: TripResearchItem[][] = [];
    answers.forEach((answer, i) => {
      const source = ready[i];
      if (answer.status === 'fulfilled') {
        result.used.push(source.id);
        lists.push([...answer.value].sort((a, b) => b.popularity - a.popularity));
      } else {
        this.logger.warn(`Trip research: ${source.id} failed: ${String(answer.reason)}`);
        result.skipped.push({ source: source.id, reason: 'failed' });
      }
    });
    for (let rank = 0; lists.some((list) => rank < list.length); rank++) {
      for (const list of lists) if (rank < list.length) result.items.push(list[rank]);
    }
    return result;
  }
}
