import { afterEach, expect, it, jest } from "@jest/globals";
import { getFastHomepageStories } from "../fast-homepage-feed";
import { rssAggregator } from "../rss-aggregator";
import { globalCache } from "../cache";

jest.mock("../rss-aggregator", () => ({
  GLOBAL_RSS_FEEDS: [{
    url: "https://example.com/feed.xml",
    category: "general",
    source: {
      id: "example",
      name: "Example News",
      url: "https://example.com",
      category: "general",
      language: "en",
      country: "us",
    },
  }],
  rssAggregator: { fetchFeed: jest.fn() },
}));
jest.mock("../cache", () => ({
  globalCache: { get: jest.fn(), set: jest.fn() },
  generateCacheKey: jest.fn(() => "homepage-test-cache"),
}));

const fetchFeed = rssAggregator.fetchFeed as jest.Mock;
const cache = globalCache as unknown as { get: jest.Mock; set: jest.Mock };

afterEach(() => jest.clearAllMocks());

it("uses the shared RSS aggregator for homepage feed fetching", async () => {
  const article = {
    id: "article-1",
    title: "A fresh homepage story",
    description: "An article.",
    url: "https://example.com/story",
    imageUrl: "",
    source: {
      id: "example",
      name: "Example News",
      url: "https://example.com",
      category: "general",
      language: "en",
      country: "us",
    },
    publishedAt: "2026-12-30T00:00:00.000Z",
    category: "general",
    language: "en",
    country: "us",
  };
  fetchFeed.mockResolvedValue([article]);
  cache.get.mockReturnValue(undefined);

  const stories = await getFastHomepageStories(10);

  expect(fetchFeed).toHaveBeenCalledTimes(1);
  expect(fetchFeed).toHaveBeenCalledWith(expect.objectContaining({ url: "https://example.com/feed.xml" }), 5);
  expect(stories).toHaveLength(1);
  expect(stories[0]).toMatchObject({
    id: "article-1",
    headline: "A fresh homepage story",
    primaryArticle: article,
  });
  expect(cache.set).toHaveBeenCalledTimes(1);
});

it("does not cache an empty homepage after upstream feed failures", async () => {
  fetchFeed.mockResolvedValue([]);
  cache.get.mockReturnValue(undefined);

  await expect(getFastHomepageStories(10)).resolves.toEqual([]);
  expect(fetchFeed).toHaveBeenCalledTimes(1);
  expect(cache.set).not.toHaveBeenCalled();
});

it("excludes stale, invalid, and implausibly future items from the homepage latest feed", async () => {
  const now = Date.now();
  const article = (id: string, publishedAt: string) => ({
    id,
    title: `Story ${id}`,
    description: "An article.",
    url: `https://example.com/${id}`,
    imageUrl: "",
    source: {
      id: "example",
      name: "Example News",
      url: "https://example.com",
      category: "general",
      language: "en",
      country: "us",
    },
    publishedAt,
    category: "general",
    language: "en",
    country: "us",
  });
  fetchFeed.mockResolvedValue([
    article("fresh", new Date(now - 2 * 60 * 60 * 1000).toISOString()),
    article("stale", new Date(now - 50 * 60 * 60 * 1000).toISOString()),
    article("future", new Date(now + 60 * 60 * 1000).toISOString()),
    article("invalid", "not-a-date"),
  ]);
  cache.get.mockReturnValue(undefined);

  const stories = await getFastHomepageStories(10);

  expect(stories.map((story) => story.id)).toEqual(["fresh"]);
  expect(cache.set).toHaveBeenCalledTimes(1);
});
