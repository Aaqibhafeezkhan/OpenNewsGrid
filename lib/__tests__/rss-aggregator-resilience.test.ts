import { jest, beforeEach, afterEach, expect, it } from "@jest/globals";
import Parser from "rss-parser";
import { globalCache } from "@/lib/cache";
import { RSSAggregator } from "@/lib/rss-aggregator";
import type { RSSFeed } from "@/types";

jest.mock("rss-parser", () => jest.fn().mockImplementation(() => ({
  parseString: jest.fn(),
})));
jest.mock("@/lib/cache", () => ({
  globalCache: { get: jest.fn(), set: jest.fn() },
  generateCacheKey: jest.fn(() => "test-cache-key"),
}));

const parser = (Parser as unknown as jest.Mock).mock.results[0].value as {
  parseString: jest.Mock;
};
const cache = globalCache as unknown as { get: jest.Mock; set: jest.Mock };
const feed: RSSFeed = {
  url: "https://example.com/feed.xml",
  category: "general",
  source: {
    id: "example",
    name: "Example Feed",
    url: "https://example.com",
    category: "general",
    language: "en",
    country: "us",
  },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let aggregator: RSSAggregator;
let fetchMock: jest.Mock;
const originalFetch = global.fetch;

beforeEach(() => {
  aggregator = new RSSAggregator();
  cache.get.mockReturnValue(undefined);
  cache.set.mockClear();
  parser.parseString.mockResolvedValue({ items: [] });
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

it("normalizes item dates and leaves unusable ones empty", async () => {
  fetchMock.mockImplementation(async () => ({ ok: true, text: async () => "<rss/>" }));
  parser.parseString.mockImplementation(async () => ({
    items: [
      { title: "Offset", link: "https://example.com/1", pubDate: "Sun, 30 Aug 2026 10:00:00 +0200" },
      { title: "Malformed", link: "https://example.com/2", pubDate: "soon" },
      { title: "Missing", link: "https://example.com/3" },
    ],
  }));

  const articles = await aggregator.fetchFeed(feed, 5);

  expect(articles.map(({ publishedAt }) => publishedAt)).toEqual(["2026-08-30T08:00:00.000Z", "", ""]);
});

it("coalesces concurrent requests for the same feed", async () => {
  const response = deferred<Response>();
  fetchMock.mockReturnValue(response.promise);

  const first = aggregator.fetchFeed(feed);
  const second = aggregator.fetchFeed(feed);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  response.resolve({
    ok: true,
    text: async () => "<rss></rss>",
  } as Response);
  await expect(Promise.all([first, second])).resolves.toEqual([[], []]);
  expect(parser.parseString).toHaveBeenCalledTimes(1);
});

it("opens a short-lived circuit after repeated source failures", async () => {
  const warning = jest.spyOn(console, "warn").mockImplementation(() => {});
  fetchMock.mockRejectedValue(new TypeError("network unavailable"));

  await aggregator.fetchFeed(feed);
  await aggregator.fetchFeed(feed);
  await aggregator.fetchFeed(feed);
  await aggregator.fetchFeed(feed);

  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(warning).toHaveBeenCalledTimes(3);
  expect(warning.mock.calls[0][0]).toContain('"event":"rss_feed_fetch_failed"');
});

it("aborts a request when its caller disconnects", async () => {
  fetchMock.mockImplementation((_url: string, options: RequestInit) =>
    new Promise((_, reject) => {
      options.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }),
  );
  const controller = new AbortController();
  const request = aggregator.fetchFeed(feed, 10, controller.signal);
  await Promise.resolve();
  controller.abort();

  await expect(request).resolves.toEqual([]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});


it("normalizes publisher metadata through the shared article contract and rejects non-article links", async () => {
  fetchMock.mockImplementation(async () => ({ ok: true, text: async () => "<rss/>" }));
  parser.parseString.mockImplementation(async () => ({
    items: [
      { title: "Missing article link" },
      {
        title: "Normalized story",
        link: "https://example.com/story",
        description: "A publisher summary.",
        "dc:creator": "Newsroom",
        "dc:date": "Sun, 30 Aug 2026 10:00:00 +0200",
        category: [{ _: "World" }, { $: { term: "Diplomacy" } }],
        enclosure: { url: "https://example.com/story.jpg", type: "image/jpeg" },
      },
    ],
  }));

  const articles = await aggregator.fetchFeed(feed, 5);

  expect(articles).toHaveLength(1);
  expect(articles[0]).toMatchObject({
    title: "Normalized story",
    url: "https://example.com/story",
    description: "A publisher summary.",
    author: "Newsroom",
    publishedAt: "2026-08-30T08:00:00.000Z",
    imageUrl: "https://example.com/story.jpg",
    tags: ["World", "Diplomacy"],
  });
});
