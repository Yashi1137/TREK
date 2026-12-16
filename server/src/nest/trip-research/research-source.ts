import type { TripResearchItem, TripResearchRequest, TripResearchSource } from '@trek/shared';

/** One place travellers talk about a destination, behind an official API. */
export interface ResearchSource {
  readonly id: TripResearchSource;
  /** False when the instance has no key for it: the source is then skipped, not failed. */
  configured(): boolean;
  search(req: TripResearchRequest, signal: AbortSignal): Promise<TripResearchItem[]>;
}

export type FetchFn = typeof fetch;

/** How much of a description or post the assistant gets: enough for the places, not the whole essay. */
export const EXCERPT_CHARS = 700;

export function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > EXCERPT_CHARS ? `${flat.slice(0, EXCERPT_CHARS - 1)}…` : flat;
}

/** The search a traveller would type: the destination, then what they care about. */
export function researchQuery(req: TripResearchRequest, suffix: string): string {
  return [req.destination, ...req.interests, suffix].join(' ').trim();
}
