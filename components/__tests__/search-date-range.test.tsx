/** @jest-environment jsdom */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import SearchPage from "@/app/search/page";
import { searchNews } from "@/lib/news-aggregator";
import type { NewsArticle } from "@/types";

// Like Next.js, follow the URL when the page changes it or the reader goes back.
jest.mock("next/navigation", () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import("react")>("react");
  return {
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(
      (notify) => {
        window.addEventListener("popstate", notify);
        return () => window.removeEventListener("popstate", notify);
      },
      () => window.location.search,
    )),
  };
});
jest.mock("@/lib/news-aggregator", () => ({ searchNews: jest.fn() }));
jest.mock("@/components/news-grid", () => ({
  NewsGrid: ({ articles = [], hasMore, onLoadMore }: {
    articles?: Array<{ id: string; title: string }>; hasMore?: boolean; onLoadMore?: () => void;
  }) => (
    <div data-testid="news-grid">
      {hasMore && <button type="button" data-testid="load-more" onClick={onLoadMore}>Load more</button>}
      {articles.map((article) => (
        <article key={article.id}>{article.title}</article>
      ))}
    </div>
  ),
}));
jest.mock("@/components/skeletons", () => ({
  NewsCardSkeleton: () => null,
}));

const makeArticle = (id: string, title = `Story ${id}`, language = "en"): NewsArticle => ({
  id,
  title,
  description: "Controlled search result fixture",
  imageUrl: "",
  url: `https://example.com/${id}`,
  source: {
    id: "example",
    name: "Example",
    url: "https://example.com",
    category: "technology",
    language,
    country: "gb",
  },
  publishedAt: "2026-12-23T00:00:00.000Z",
  category: "technology",
  language,
  country: "gb",
});

let host: HTMLDivElement;
let root: Root;

for (const method of ["pushState", "replaceState"] as const) {
  const original = window.history[method].bind(window.history);
  window.history[method] = (...args) => {
    original(...args);
    window.dispatchEvent(new Event("popstate"));
  };
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  jest.mocked(searchNews).mockReset().mockResolvedValue([makeArticle("first")]);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
});

async function open(search: string) {
  window.history.replaceState({}, "", `/search?${search}`);
  await act(async () => root.render(<SearchPage />));
}

const field = (label: string) =>
  [...host.querySelectorAll("label")].find((item) => item.textContent === label)?.control as HTMLInputElement;
const grid = () => host.querySelector('[data-testid="news-grid"]')?.textContent;
const lastSearch = () => jest.mocked(searchNews).mock.calls.at(-1)!;

async function type(label: string, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(label), value);
    field(label).dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("searches from the start of the first day to the end of the last, from page 1", async () => {
  jest.mocked(searchNews).mockImplementation(async (_query, _filters, page) =>
    Array.from({ length: 20 }, (_, i) => makeArticle(`${page}-${i}`)));
  await open("q=climate&sort=relevance");
  await act(async () => (host.querySelector('form button[type="button"]') as HTMLButtonElement).click());
  await act(async () => (host.querySelector('[data-testid="load-more"]') as HTMLButtonElement).click());
  expect(lastSearch()[2]).toBe(2);

  await type("From date", "2026-12-20");
  await type("To date", "2026-12-22");

  const [query, filters, page] = lastSearch();
  expect([query, page]).toEqual(["climate", 1]);
  expect(filters).toMatchObject({
    from: new Date(2026, 11, 20).toISOString(),
    to: new Date(2026, 11, 22, 23, 59, 59, 999).toISOString(),
    sortBy: "relevance",
  });
  expect(window.location.search).toBe("?q=climate&sort=relevance&from=2026-12-20&to=2026-12-22");

  await act(async () => (host.querySelector('[data-testid="load-more"]') as HTMLButtonElement).click());
  expect(lastSearch()[1]).toMatchObject({ from: filters!.from, to: filters!.to });

  await type("From date", "");
  expect(lastSearch()[1]!.from).toBeUndefined();
  expect(window.location.search).toBe("?q=climate&sort=relevance&to=2026-12-22");
});

it("reads the dates from a shared link and shows them", async () => {
  await open("q=climate&from=2026-12-20&to=2026-12-20");

  expect([field("From date").value, field("To date").value]).toEqual(["2026-12-20", "2026-12-20"]);
  expect(searchNews).toHaveBeenCalledTimes(1);
  expect(lastSearch()[1]).toMatchObject({
    from: new Date(2026, 11, 20).toISOString(),
    to: new Date(2026, 11, 20, 23, 59, 59, 999).toISOString(),
  });
});

it("goes back to the dates of the earlier entry", async () => {
  await open("q=climate&from=2026-12-20");
  await act(async () => window.history.pushState({}, "", "/search?q=climate&from=2026-12-21"));
  expect(field("From date").value).toBe("2026-12-21");

  await act(async () => {
    window.history.back();
    await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
  });

  expect(field("From date").value).toBe("2026-12-20");
  expect(lastSearch()[1]!.from).toBe(new Date(2026, 11, 20).toISOString());
});

it("waits for the whole year while a date is being typed", async () => {
  await open("q=climate&from=2026-12-20");

  for (const value of ["0002-12-22", "0020-12-22", "0202-12-22"]) {
    await type("To date", value);
    expect(field("To date").value).toBe(value);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  }
  expect(searchNews).toHaveBeenCalledTimes(1);

  await type("To date", "2026-12-22");
  expect(searchNews).toHaveBeenCalledTimes(2);
});

it("searches for the query in the URL, not for one that was not submitted", async () => {
  await open("q=climate");
  await act(async () => (host.querySelector('form button[type="button"]') as HTMLButtonElement).click());
  await act(async () => {
    const input = host.querySelector('input[type="text"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "sport");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  await type("From date", "2026-12-20");

  expect(lastSearch()[0]).toBe("climate");
});

it("ignores dates in a link that are not real", async () => {
  await open("q=climate&from=2026-02-30&to=yesterday");

  expect(searchNews).toHaveBeenCalledTimes(1);
  expect(lastSearch()[1]).not.toHaveProperty("from");
  expect(lastSearch()[1]).not.toHaveProperty("to");
  await act(async () => (host.querySelector('form button[type="button"]') as HTMLButtonElement).click());
  expect([field("From date").value, field("To date").value]).toEqual(["", ""]);
});

it("explains a reversed range and searches again once it is fixed", async () => {
  await open("q=climate&from=2026-12-22&to=2026-12-20");

  const message = host.querySelector('[role="alert"]')!;
  expect(message.textContent).toContain("must not be after");
  expect(field("From date").getAttribute("aria-invalid")).toBe("true");
  expect(field("To date").getAttribute("aria-describedby")).toBe(message.id);
  expect(host.querySelector('[data-testid="news-grid"]')).toBeNull();
  expect(searchNews).not.toHaveBeenCalled();

  await type("To date", "2026-12-23");
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(searchNews).toHaveBeenCalledTimes(1);
  expect(grid()).toContain("Story first");
});

it("does not mix ranges when the new search fails", async () => {
  await open("q=climate&from=2026-12-20");
  expect(grid()).toContain("Story first");
  jest.spyOn(console, "error").mockImplementationOnce(() => {});
  jest.mocked(searchNews).mockRejectedValueOnce(new Error("offline"));

  await type("From date", "2026-12-21");

  expect(host.querySelector('[role="alert"]')?.textContent).toContain("could not be completed");
  expect(grid()).toBe("");
});

it("drops the results of a search that a date change replaced", async () => {
  let finishOld: (articles: NewsArticle[]) => void = () => {};
  jest.mocked(searchNews)
    .mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }))
    .mockResolvedValue([makeArticle("new")]);
  await open("q=climate&from=2026-12-20");

  await type("From date", "2026-12-21");
  await act(async () => finishOld([makeArticle("old")]));

  expect(grid()).toContain("Story new");
  expect(grid()).not.toContain("Story old");
});
