import { afterEach, expect, it, jest } from "@jest/globals";
import { RSSAggregator, getRSSSourceHealth, getRSSSourceHealthSnapshot } from "../rss-aggregator";
import type { NewsSource, RSSFeed } from "@/types";
import type Parser from "rss-parser";

const source = (id: string): NewsSource => ({
  id, name: "Source " + id, url: "https://" + id + ".example",
  category: "general", language: "en", country: "us",
});
const feed = (id: string): RSSFeed => ({
  url: "https://feeds.example/" + id + ".xml", category: "general", source: source(id),
});
const response = (status = 200) => ({
  ok: status >= 200 && status < 300, status, text: async () => "<rss />",
}) as Response;
const parserWith = (items: Parser.Item[] = [{ title: "A source story", link: "https://story.example/a" }]) =>
  ({ parseString: jest.fn().mockResolvedValue({ items }) }) as unknown as Parser;

afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

it("records successful source health", async () => {
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue(response());
  const aggregator = new RSSAggregator(parserWith());
  expect(await aggregator.fetchFeed(feed("healthy-source"))).toHaveLength(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(getRSSSourceHealth("healthy-source")).toMatchObject({ consecutiveFailures: 0, lastFailureCategory: null });
  expect(getRSSSourceHealthSnapshot()).toEqual(expect.arrayContaining([
    expect.objectContaining({ sourceId: "healthy-source", consecutiveFailures: 0 }),
  ]));
});

it("opens a circuit after three HTTP failures and retries after cooldown", async () => {
  jest.useFakeTimers();
  jest.spyOn(console, "warn").mockImplementation(() => {});
  const sourceFeed = feed("flaky-source");
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue(response(503));
  const aggregator = new RSSAggregator(parserWith([]));
  await aggregator.fetchFeed(sourceFeed);
  await aggregator.fetchFeed(sourceFeed);
  await aggregator.fetchFeed(sourceFeed);
  expect(getRSSSourceHealth("flaky-source")).toMatchObject({ consecutiveFailures: 3, lastFailureCategory: "http" });
  await aggregator.fetchFeed(sourceFeed);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  await jest.advanceTimersByTimeAsync(30_001);
  fetchMock.mockResolvedValue(response());
  await aggregator.fetchFeed(sourceFeed);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  expect(getRSSSourceHealth("flaky-source")?.consecutiveFailures).toBe(0);
});

it("coalesces same-feed requests and aborts only when the last subscriber leaves", async () => {
  const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation((_input, init) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }),
  );
  const aggregator = new RSSAggregator(parserWith());
  const one = new AbortController();
  const two = new AbortController();
  const requestFeed = feed("shared-source");
  const first = aggregator.fetchFeed(requestFeed, 10, one.signal);
  const second = aggregator.fetchFeed(requestFeed, 10, two.signal);
  await Promise.resolve();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  one.abort();
  expect((fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal).aborted).toBe(false);
  two.abort();
  await expect(Promise.all([first, second])).rejects.toMatchObject({ name: "AbortError" });
  expect((fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal).aborted).toBe(true);
});

it("returns regional articles from fulfilled feed requests", async () => {
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue(response());
  const aggregator = new RSSAggregator(parserWith());
  const articles = await aggregator.fetchByRegion("asia", 20);
  expect(fetchMock).toHaveBeenCalled();
  expect(articles.length).toBeGreaterThan(0);
  expect(articles[0].title).toBe("A source story");
});

it("does not cache an empty aggregate after every upstream feed fails", async () => {
  const fetchMock = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("upstream unavailable"));
  const aggregator = new RSSAggregator(parserWith([]));
  expect(await aggregator.fetchAllFeeds(undefined, 1, 1)).toEqual([]);
  expect(await aggregator.fetchAllFeeds(undefined, 1, 1)).toEqual([]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("limits upstream feed concurrency to eight", async () => {
  let active = 0;
  let peak = 0;
  jest.spyOn(globalThis, "fetch").mockImplementation(async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return response();
  });
  const parser = parserWith();
  (parser.parseString as jest.Mock).mockImplementation(async () => ({
    items: [{ title: "Unique " + Math.random(), link: "https://story.example/" + Math.random() }],
  }));
  await new RSSAggregator(parser).fetchAllFeeds(undefined, 1, 16);
  expect(peak).toBeGreaterThan(1);
  expect(peak).toBeLessThanOrEqual(8);
});

it("emits structured logs without exception messages or feed URLs", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("sensitive upstream body"));
  await new RSSAggregator(parserWith([])).fetchFeed(feed("safe-source"));
  const message = String(warn.mock.calls[0]?.[0]);
  const event = JSON.parse(message);
  expect(event).toMatchObject({ event: "rss_feed_fetch_failed", sourceId: "safe-source", failureCategory: "unknown", resultCount: 0 });
  expect(message).not.toContain("sensitive upstream body");
  expect(message).not.toContain("feeds.example");
});
