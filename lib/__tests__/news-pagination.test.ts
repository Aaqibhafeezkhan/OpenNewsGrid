jest.mock("../rss-aggregator", () => ({
  ALL_RSS_FEEDS: [],
  rssAggregator: {
    fetchAllFeeds: jest.fn(),
    fetchFeed: jest.fn(),
    fetchByRegion: jest.fn(),
  },
}));

import { globalCache } from "../cache";
import { ALL_RSS_FEEDS, rssAggregator } from "../rss-aggregator";
import { newsAggregator } from "../news-aggregator";
import { NewsArticle } from "@/types";

const makeArticle = (
  index: number,
  overrides: Partial<NewsArticle> = {},
): NewsArticle => ({
  id: `article-${index}`,
  title: `Article headline ${index}`,
  description: "General reporting",
  url: `https://example.com/story-${index}`,
  imageUrl: "https://example.com/image.jpg",
  source: {
    id: `source-${String(index).padStart(3, "0")}`,
    name: `Source ${index}`,
    url: "https://example.com",
    category: "general",
    language: "en",
    country: "us",
  },
  publishedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 500 - index)).toISOString(),
  category: "general",
  language: "en",
  country: "us",
  ...overrides,
});

const makeFeed = (index: number, country = "us") => ({
  url: `https://feed-${index}.example/rss`,
  category: "general",
  source: {
    id: `feed-${index}`,
    name: `Feed ${index}`,
    url: `https://feed-${index}.example`,
    category: "general",
    language: "en",
    country,
  },
});

describe("news search pagination", () => {
  beforeEach(() => {
    globalCache.clear();
    ALL_RSS_FEEDS.splice(0, ALL_RSS_FEEDS.length);
    jest.clearAllMocks();
  });

  it("fetches and returns articles from later pages rather than an initial three-page-size window", async () => {
    const articles = Array.from({ length: 100 }, (_, index) => makeArticle(index + 1));
    jest.mocked(rssAggregator.fetchAllFeeds).mockResolvedValue(articles);

    const results = await newsAggregator.fetchAllSources({}, 4, 20);

    expect(rssAggregator.fetchAllFeeds).toHaveBeenCalledWith(undefined, 5, 60);
    expect(results).toHaveLength(20);
    expect(results[0].id).toBe("article-61");
    expect(results[19].id).toBe("article-80");
  });

  it("returns an empty page without an unbounded upstream fetch", async () => {
    const results = await newsAggregator.fetchAllSources({}, 26, 20);

    expect(results).toEqual([]);
    expect(rssAggregator.fetchAllFeeds).not.toHaveBeenCalled();
  });

  it("bounds page size before calculating the fetch window", async () => {
    const articles = Array.from({ length: 100 }, (_, index) => makeArticle(index + 1));
    jest.mocked(rssAggregator.fetchAllFeeds).mockResolvedValue(articles);

    const results = await newsAggregator.fetchAllSources({}, 1, 500);

    expect(rssAggregator.fetchAllFeeds).toHaveBeenCalledWith(undefined, 5, 60);
    expect(results).toHaveLength(50);
  });

  it("requests enough items per feed to fill a date-filtered general search window", async () => {
    ALL_RSS_FEEDS.push(...Array.from({ length: 60 }, (_, index) => makeFeed(index + 1)));
    const articles = Array.from({ length: 500 }, (_, index) => makeArticle(index + 1));
    jest.mocked(rssAggregator.fetchAllFeeds).mockResolvedValue(articles);

    const results = await newsAggregator.fetchAllSources({
      from: "2025-01-01T00:00:00.000Z",
      to: "2027-01-01T00:00:00.000Z",
    });

    expect(rssAggregator.fetchAllFeeds).toHaveBeenCalledWith(undefined, 9, 60);
    expect(results).toHaveLength(20);
  });

  it("requests enough items per feed to fill a country-filtered date search window", async () => {
    ALL_RSS_FEEDS.push(...Array.from({ length: 20 }, (_, index) => makeFeed(index + 1)));
    let articleIndex = 1;
    jest.mocked(rssAggregator.fetchFeed).mockImplementation(async (feed, limit = 5) =>
      Array.from({ length: limit }, () => makeArticle(articleIndex++, {
        source: feed.source,
        country: feed.source.country,
        publishedAt: "2026-01-01T12:00:00.000Z",
      })),
    );

    const results = await newsAggregator.fetchAllSources({
      country: "us",
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-02T00:00:00.000Z",
    });

    expect(rssAggregator.fetchFeed).toHaveBeenCalledTimes(20);
    expect(rssAggregator.fetchFeed.mock.calls.every(([, limit]) => limit === 25)).toBe(true);
    expect(results).toHaveLength(20);
  });

  it("finds a date range beyond the newest articles", async () => {
    const articles = Array.from({ length: 100 }, (_, index) => makeArticle(index + 1));
    jest.mocked(rssAggregator.fetchAllFeeds).mockResolvedValue(articles);
    const range = { from: articles[69].publishedAt, to: articles[59].publishedAt };

    const results = await newsAggregator.fetchAllSources(range, 1, 10);
    const rest = await newsAggregator.fetchAllSources(range, 2, 10);

    expect(results.map((article) => article.id)).toEqual(
      Array.from({ length: 10 }, (_, index) => `article-${index + 60}`),
    );
    expect(rest.map((article) => article.id)).toEqual(["article-70"]);
  });

  it("breaks equal relevance scores deterministically by date and source", async () => {
    const sharedDate = "2026-01-01T00:00:00.000Z";
    const articles = [
      makeArticle(1, {
        title: "Climate update from source B",
        description: "Climate briefing",
        publishedAt: sharedDate,
        source: { id: "source-b", name: "Source B", url: "https://b.example", category: "general", language: "en", country: "us" },
      }),
      makeArticle(2, {
        title: "Climate update from source A",
        description: "Climate briefing",
        publishedAt: sharedDate,
        source: { id: "source-a", name: "Source A", url: "https://a.example", category: "general", language: "en", country: "us" },
      }),
    ];
    jest.mocked(rssAggregator.fetchAllFeeds).mockResolvedValue(articles);

    const results = await newsAggregator.fetchAllSources({ query: "climate", sortBy: "relevance" }, 1, 10);

    expect(results.map((article) => article.source.id)).toEqual(["source-a", "source-b"]);
  });
});
