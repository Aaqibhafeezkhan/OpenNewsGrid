/** @jest-environment jsdom */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import SearchPage from "@/app/search/page";
import { searchNews } from "@/lib/news-aggregator";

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
  NewsGrid: ({ onLoadMore }: { onLoadMore: () => void }) => <button id="more" onClick={onLoadMore} />,
}));
jest.mock("@/components/skeletons", () => ({ NewsCardSkeleton: () => null }));

for (const method of ["pushState", "replaceState"] as const) {
  const original = window.history[method].bind(window.history);
  window.history[method] = (...args) => {
    original(...args);
    window.dispatchEvent(new Event("popstate"));
  };
}

const SHARED = "?q=climate&sort=relevance&category=technology&country=gb&language=es&from=2026-12-01&to=2026-12-24";
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  root = createRoot(host);
  jest.mocked(searchNews).mockReset().mockResolvedValue([{ id: "story" } as never]);
});

afterEach(() => {
  act(() => root.unmount());
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
});

const open = async (search: string, page = <SearchPage />) => {
  window.history.replaceState({}, "", `/search${search}`);
  await act(async () => root.render(page));
};
const selects = () => Array.from(host.querySelectorAll("select")).map((select) => select.value);
const change = (index: number, value: string) =>
  act(async () => {
    const select = host.querySelectorAll("select")[index];
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
const calls = () => jest.mocked(searchNews).mock.calls;

it("restores the filters of a shared link, shows them and searches once", async () => {
  await open(SHARED);

  expect(selects()).toEqual(["technology", "gb", "es", "relevance"]);
  expect(calls()).toHaveLength(1);
  expect(calls()[0].slice(0, 3)).toEqual([
    "climate",
    expect.objectContaining({ category: "technology", country: "gb", language: "es", sortBy: "relevance" }),
    1,
  ]);
  expect(calls()[0][1]).toHaveProperty("from");
});

it("puts a changed filter in the URL, keeps the others and searches once from page 1", async () => {
  await open(SHARED);
  await act(async () => (host.querySelector("#more") as HTMLButtonElement).click());
  expect(calls()[1][2]).toBe(2);

  await change(2, "fr");
  expect(window.location.search).toBe(SHARED.replace("language=es", "language=fr"));
  expect(calls()).toHaveLength(3);
  expect(calls()[2][1]).toMatchObject({ category: "technology", country: "gb", language: "fr" });
  expect(calls()[2][2]).toBe(1);

  await change(0, "");
  expect(window.location.search).toBe(SHARED.replace("language=es", "language=fr").replace("&category=technology", ""));
  expect(calls()[3][1]!.category).toBeUndefined();
});

it("goes back to the earlier filters and sort order", async () => {
  await open("?q=climate&sort=latest&category=technology");
  await change(0, "sports");
  await change(3, "relevance");
  expect(calls()).toHaveLength(3);

  for (const [category, sort] of [["sports", "latest"], ["technology", "latest"]]) {
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    });
    expect([selects()[0], selects()[3]]).toEqual([category, sort]);
    expect(calls().at(-1)![1]).toMatchObject({ category, sortBy: "publishedAt" });
  }
});

it("shows the results when React runs effects twice in development", async () => {
  await open(SHARED, <StrictMode><SearchPage /></StrictMode>);
  expect(host.querySelector("h2")?.textContent).toContain('1 results for "climate"');
});
