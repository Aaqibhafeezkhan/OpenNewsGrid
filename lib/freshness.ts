import type { NewsArticle } from "@/types";

export const LATEST_NEWS_MAX_AGE_MS = 48 * 60 * 60 * 1000;
export const BREAKING_NEWS_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Small tolerance for publisher/server clock drift; larger future dates are rejected. */
export const MAX_FUTURE_PUBLISHED_AT_SKEW_MS = 5 * 60 * 1000;

export function hasPlausiblePublishedAt(value: unknown, now = Date.now()): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp <= now + MAX_FUTURE_PUBLISHED_AT_SKEW_MS;
}

/** Remove invalid dates and dates implausibly far ahead, but retain valid historical articles. */
export function filterPlausibleArticles<T extends Pick<NewsArticle, "publishedAt">>(
  articles: readonly T[],
  now = Date.now(),
): T[] {
  return articles.filter((article) => hasPlausiblePublishedAt(article.publishedAt, now));
}

/** Select current articles only; callers opt into historical results by using a date range. */
export function filterCurrentArticles<T extends Pick<NewsArticle, "publishedAt">>(
  articles: readonly T[],
  maxAgeMs: number,
  now = Date.now(),
): T[] {
  return filterPlausibleArticles(articles, now).filter((article) => {
    const age = now - Date.parse(article.publishedAt);
    return age >= -MAX_FUTURE_PUBLISHED_AT_SKEW_MS && age <= maxAgeMs;
  });
}
