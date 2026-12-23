/** @jest-environment jsdom */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import SearchPage from "@/app/search/page";
import { searchNews } from "@/lib/news-aggregator";
import { NewsGrid } from "../news-grid";
import type { NewsArticle } from "@/types";

jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("q=climate"),
}));
jest.mock("@/lib/news-aggregator", () => ({ searchNews: jest.fn() }));
jest.mock("../news-card", () => ({
  NewsCard: ({ story }: { story: { headline: string } }) => <article>{story.headline}</article>,
}));

const article: NewsArticle = {
  id: "story", title: "Existing headline", description: "", imageUrl: "",
  url: "https://example.com/story", publishedAt: "2026-01-01",
  source: { id: "example", name: "Example", url: "https://example.com",
    category: "world", language: "en", country: "gb" },
  category: "world", language: "en", country: "gb",
};
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
});

it("keeps existing news and lets the reader retry after a failed load", async () => {
  let reject!: (error: Error) => void;
  const pending = new Promise<void>((_, fail) => { reject = fail; });
  const load = jest.fn<() => Promise<void>>()
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(undefined);

  await act(async () => root.render(<NewsGrid articles={[article]} hasMore onLoadMore={load} />));
  const button = host.querySelector("button")!;
  await act(async () => button.click());
  expect(button.disabled).toBe(true);
  expect(button.textContent).toContain("Loading");

  await act(async () => { reject(new Error("network unavailable")); });
  expect(host.querySelector("article")?.textContent).toBe(article.title);
  expect(button.disabled).toBe(false);
  expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/try again/i);

  await act(async () => button.click());
  expect(load).toHaveBeenCalledTimes(2);
  expect(button.disabled).toBe(false);
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

it("retries the same search page and appends it only once", async () => {
  const firstPage = Array.from({ length: 20 }, (_, i) => ({ ...article, id: String(i) }));
  const nextArticle = { ...article, id: "next", title: "Next page headline" };
  let reject!: (error: Error) => void;
  const pending = new Promise<NewsArticle[]>((_, fail) => { reject = fail; });
  const search = jest.mocked(searchNews)
    .mockResolvedValueOnce(firstPage)
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce([nextArticle]);
  const error = new Error("network unavailable");
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    await act(async () => root.render(<SearchPage />));
    const button = Array.from(host.querySelectorAll("button"))
      .find((candidate) => candidate.textContent === "Load More News")!;
    await act(async () => button.click());
    expect(host.querySelectorAll("article")).toHaveLength(20);
    expect(button.disabled).toBe(true);

    await act(async () => { reject(error); });
    expect(log).toHaveBeenCalledWith("Search error:", error);
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(button.disabled).toBe(false);

    await act(async () => button.click());
    expect(search.mock.calls.map(([, , page]) => page)).toEqual([1, 2, 2]);
    expect(host.querySelectorAll("article")).toHaveLength(21);
    expect(host.textContent).toContain(nextArticle.title);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  } finally {
    log.mockRestore();
  }
});
