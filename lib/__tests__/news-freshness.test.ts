import { describe, expect, it } from "@jest/globals";
import type { NewsArticle } from "@/types";
import {
  BREAKING_NEWS_MAX_AGE_MS,
  filterCurrentArticles,
  filterPlausibleArticles,
  LATEST_NEWS_MAX_AGE_MS,
  MAX_FUTURE_PUBLISHED_AT_SKEW_MS,
} from "../freshness";

const NOW = Date.parse("2026-12-31T00:00:00.000Z");
const article = (id: string, publishedAt: string) => ({ id, publishedAt }) as NewsArticle;

describe("news publication freshness policy", () => {
  it("uses a 48-hour default latest window and a 24-hour breaking window", () => {
    expect(LATEST_NEWS_MAX_AGE_MS).toBe(48 * 60 * 60 * 1000);
    expect(BREAKING_NEWS_MAX_AGE_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("includes the 48-hour boundary and rejects older, invalid, and future latest items", () => {
    const items = [
      article("inside", new Date(NOW - LATEST_NEWS_MAX_AGE_MS).toISOString()),
      article("older", new Date(NOW - LATEST_NEWS_MAX_AGE_MS - 1).toISOString()),
      article("future", new Date(NOW + MAX_FUTURE_PUBLISHED_AT_SKEW_MS + 1).toISOString()),
      article("invalid", "yesterday-ish"),
      article("missing", ""),
      article("small-clock-skew", new Date(NOW + MAX_FUTURE_PUBLISHED_AT_SKEW_MS).toISOString()),
    ];
    expect(filterCurrentArticles(items, LATEST_NEWS_MAX_AGE_MS, NOW).map((item) => item.id)).toEqual(["inside", "small-clock-skew"]);
  });

  it("uses a stricter 24-hour window for breaking items", () => {
    const items = [
      article("breaking", new Date(NOW - 23 * 60 * 60 * 1000).toISOString()),
      article("older", new Date(NOW - 25 * 60 * 60 * 1000).toISOString()),
    ];
    expect(filterCurrentArticles(items, BREAKING_NEWS_MAX_AGE_MS, NOW).map((item) => item.id)).toEqual(["breaking"]);
  });

  it("allows valid historical dates to be retained while rejecting malformed or implausible future dates", () => {
    const items = [
      article("historical", "2020-01-01T00:00:00.000Z"),
      article("invalid", "not a date"),
      article("future", new Date(NOW + MAX_FUTURE_PUBLISHED_AT_SKEW_MS + 1).toISOString()),
      article("clock-skew", new Date(NOW + MAX_FUTURE_PUBLISHED_AT_SKEW_MS).toISOString()),
    ];
    expect(filterPlausibleArticles(items, NOW).map((item) => item.id)).toEqual(["historical", "clock-skew"]);
  });
});
