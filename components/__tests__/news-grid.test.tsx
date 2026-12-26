/** @jest-environment jsdom */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import SearchPage from "@/app/search/page";
import { searchNews } from "@/lib/news-aggregator";
import { NewsGrid } from "../news-grid";
import { SkipLink } from "../skip-link";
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
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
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
  expect(document.activeElement).toBe(button);
  expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/try again/i);

  await act(async () => button.click());
  expect(load).toHaveBeenCalledTimes(2);
  expect(button.disabled).toBe(false);
  expect(host.querySelector('[role="alert"]')).toBeNull();
  const status = host.querySelector('[role="status"]')!;
  expect(status.textContent).toBe("More results loaded.");
  expect(document.activeElement).toBe(status);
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

it("moves keyboard focus from the skip link to its target region", async () => {
  await act(async () => root.render(
    <>
      <SkipLink href="#results">Skip to results</SkipLink>
      <section id="results" tabIndex={-1} aria-label="Results" />
    </>,
  ));
  const link = host.querySelector("a")!;
  expect(link.getAttribute("href")).toBe("#results");
  expect(link.tabIndex).toBe(0);
  link.focus();
  expect(document.activeElement).toBe(link);
  await act(async () => link.click());
  expect(document.activeElement).toBe(host.querySelector("#results"));
});

it("announces loading, a single result and empty results politely", async () => {
  await act(async () => root.render(<NewsGrid articles={[]} isLoading announceResults />));
  let status = host.querySelector('[role="status"]')!;
  expect(status.getAttribute("aria-live")).toBe("polite");
  expect(status.getAttribute("aria-atomic")).toBe("true");
  expect(status.textContent).toBe("Loading results.");
  expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();

  await act(async () => root.render(<NewsGrid articles={[article]} announceResults />));
  status = host.querySelector('[role="status"]')!;
  expect(status.textContent).toBe("1 result available.");

  await act(async () => root.render(<NewsGrid articles={[]} announceResults />));
  status = host.querySelector('[role="status"]')!;
  expect(status.textContent).toBe("No results available.");
});

it("announces the new total and focuses the status after load more", async () => {
  const load = jest.fn<() => Promise<number>>().mockResolvedValueOnce(1).mockResolvedValueOnce(0);
  await act(async () => root.render(
    <NewsGrid articles={[article]} hasMore onLoadMore={load} announceResults />,
  ));
  const button = host.querySelector("button")!;
  button.focus();
  await act(async () => button.click());
  let status = host.querySelector('[role="status"]')!;
  expect(status.textContent).toBe("More results loaded. 2 results available.");
  expect(document.activeElement).toBe(status);

  await act(async () => root.render(
    <NewsGrid articles={[article, { ...article, id: "second" }]} hasMore onLoadMore={load} announceResults />,
  ));
  await act(async () => host.querySelector("button")!.click());
  status = host.querySelector('[role="status"]')!;
  expect(status.textContent).toBe("No additional results loaded. 2 results available.");
  expect(document.activeElement).toBe(status);
});

it("lets a keyboard reader skip to search results and hears the count", async () => {
  jest.mocked(searchNews).mockResolvedValueOnce([article]);
  await act(async () => root.render(<SearchPage />));
  const link = Array.from(host.querySelectorAll("a"))
    .find((candidate) => candidate.textContent === "Skip to search results")!;
  expect(link.getAttribute("href")).toBe("#search-results");
  link.focus();
  await act(async () => link.click());
  const region = host.querySelector("#search-results")!;
  expect(region.getAttribute("aria-label")).toBe("Search results");
  expect(region.getAttribute("tabindex")).toBe("-1");
  expect(document.activeElement).toBe(region);
  expect(host.querySelector('[role="status"]')?.textContent).toBe("1 result available.");
});

it("shows an alert and an empty announcement when search fails", async () => {
  const error = new Error("network unavailable");
  jest.mocked(searchNews).mockRejectedValueOnce(error);
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    await act(async () => root.render(<SearchPage />));
    expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/could not be completed/i);
    expect(host.querySelector('[role="status"]')?.textContent).toBe("No results available.");
  } finally {
    log.mockRestore();
  }
});

it("aborts an in-flight search request when the search page unmounts", async () => {
  let receivedSignal: AbortSignal | undefined;
  jest.mocked(searchNews).mockImplementation((_query, _filters, _page, _limit, signal) => {
    receivedSignal = signal;
    return new Promise<NewsArticle[]>(() => {});
  });

  await act(async () => root.render(<SearchPage />));
  expect(receivedSignal).toBeInstanceOf(AbortSignal);
  expect(receivedSignal?.aborted).toBe(false);

  await act(async () => root.render(null));
  expect(receivedSignal?.aborted).toBe(true);
});
