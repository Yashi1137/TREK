import { z } from 'zod';

/**
 * Trip research contract: what travellers recommend for a destination, gathered
 * from official sources (YouTube Data API, Reddit API) and kept with its links,
 * so every suggestion the assistant makes can be traced to where it came from.
 */

export const TRIP_RESEARCH_SOURCES = ['youtube', 'reddit'] as const;
export const tripResearchSourceSchema = z.enum(TRIP_RESEARCH_SOURCES);
export type TripResearchSource = z.infer<typeof tripResearchSourceSchema>;

export const tripResearchRequestSchema = z.object({
  destination: z.string().trim().min(2).max(120),
  interests: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  limit: z.number().int().min(1).max(25).default(12),
});
export type TripResearchRequest = z.infer<typeof tripResearchRequestSchema>;

export const tripResearchItemSchema = z.object({
  source: tripResearchSourceSchema,
  title: z.string(),
  /** The part a traveller wrote about the place: a video description, a post's text. */
  excerpt: z.string(),
  url: z.string().url(),
  author: z.string().nullable(),
  publishedAt: z.string().nullable(),
  /** Views on YouTube, upvotes on Reddit: how many people found it worth their time. */
  popularity: z.number().int().nonnegative(),
});
export type TripResearchItem = z.infer<typeof tripResearchItemSchema>;

export const tripResearchResultSchema = z.object({
  destination: z.string(),
  items: z.array(tripResearchItemSchema),
  /** Sources that answered, and those skipped for want of a key or because they failed. */
  used: z.array(tripResearchSourceSchema),
  skipped: z.array(z.object({ source: tripResearchSourceSchema, reason: z.enum(['not_configured', 'failed']) })),
});
export type TripResearchResult = z.infer<typeof tripResearchResultSchema>;
