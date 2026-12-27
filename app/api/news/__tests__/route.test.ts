/** @jest-environment node */

jest.mock("@/lib/news-aggregator", () => ({
  getBreakingNews: jest.fn(async () => []),
  getTopStories: jest.fn(async () => []),
  searchNews: jest.fn(async () => []),
  getNewsByCategory: jest.fn(async () => []),
}));
jest.mock("@/lib/rss-aggregator", () => ({
  getRSSSourceHealthSnapshot: jest.fn(() => []),
}));

import { getBreakingNews, getNewsByCategory, getTopStories, searchNews } from "@/lib/news-aggregator";
import { GET } from "../route";

const aggregators = [getBreakingNews, getTopStories, searchNews, getNewsByCategory];

async function get(params: Record<string, string>) {
  const response = await GET(new Request(`https://news.test/api/news?${new URLSearchParams(params)}`));
  return { status: response.status, body: await response.json() };
}

beforeEach(() => jest.clearAllMocks());

describe("GET /api/news parameters", () => {
  it("uses the defaults when page and limit are left out", async () => {
    const { status, body } = await get({ action: "search", q: "climate" });

    expect(status).toBe(200);
    expect(body.meta).toMatchObject({ page: 1, limit: 20 });
    expect(searchNews).toHaveBeenCalledWith("climate", expect.anything(), 1, 20, expect.anything());
  });

  it.each([
    ["1", "1", 1, 1],
    ["2", "35", 2, 35],
    ["1000", "50", 1000, 50],
  ])("accepts page=%s and limit=%s", async (page, limit, expectedPage, expectedLimit) => {
    const { status, body } = await get({ action: "category", category: "science", page, limit });

    expect(status).toBe(200);
    expect(body.meta).toMatchObject({ page: expectedPage, limit: expectedLimit });
    expect(getNewsByCategory).toHaveBeenCalledWith("science", expectedPage, expectedLimit, expect.anything());
  });

  const malformed = ["", " ", "0", "-1", "+2", " 2", "2abc", "abc", "1.5", "1e2", "0x10", "NaN", "Infinity", "٣", "9".repeat(20)];

  it.each([
    ...malformed.map((value) => ["page", value, 1000] as const),
    ["page", "1001", 1000] as const,
    ...malformed.map((value) => ["limit", value, 50] as const),
    ["limit", "51", 50] as const,
  ])("rejects %s=%j", async (name, value, max) => {
    const { status, body } = await get({ action: "search", q: "climate", [name]: value });

    expect(status).toBe(400);
    expect(body).toEqual({ success: false, error: `"${name}" must be a whole number from 1 to ${max}` });
    aggregators.forEach((aggregator) => expect(aggregator).not.toHaveBeenCalled());
  });

  it("searches for a query of 200 characters as it was sent", async () => {
    const query = "a".repeat(200);

    expect((await get({ action: "search", q: `  ${query}  ` })).status).toBe(200);
    expect(searchNews).toHaveBeenCalledWith(query, expect.anything(), 1, 20, expect.anything());
  });

  it("rejects a longer query instead of cutting it", async () => {
    const { status, body } = await get({ action: "search", q: "a".repeat(201) });

    expect(status).toBe(400);
    expect(body).toEqual({ success: false, error: '"q" must have at most 200 characters' });
    expect(searchNews).not.toHaveBeenCalled();
  });

  it("still names an unsupported action first", async () => {
    const { status, body } = await get({ action: "other", page: "abc" });

    expect(status).toBe(400);
    expect(body.error).toBe("Unsupported action");
  });
});
