/** @jest-environment jsdom */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import SearchPage from "@/app/search/page";
import { searchNews } from "@/lib/news-aggregator";
import type { NewsArticle } from "@/types";

jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("q=climate"),
}));
jest.mock("@/lib/news-aggregator", () => ({ searchNews: jest.fn() }));
jest.mock("@/components/news-grid", () => ({
  NewsGrid: ({ articles = [] }: { articles?: Array<{ id: string; title: string }> }) => (
    <div data-testid="news-grid">
      {articles.map((article) => (
        <article key={article.id}>{article.title}</article>
      ))}
    </div>
  ),
}));
jest.mock("@/components/skeletons", () => ({
  NewsCardSkeleton: () => null,
}));

const makeArticle = (id: string, title: string, language: string): NewsArticle => ({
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

const englishArticle = makeArticle("english", "English technology story", "en");
const spanishArticle = makeArticle("spanish", "Spanish technology story", "es");
const frenchArticle = makeArticle("french", "French technology story", "fr");

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  root = createRoot(host);
  jest.mocked(searchNews).mockReset().mockImplementation(async (_query, filters) => {
    if (filters?.language === "es") return [spanishArticle];
    if (filters?.language === "fr") return [frenchArticle];
    return [englishArticle];
  });
});

afterEach(() => {
  act(() => root.unmount());
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
});

async function changeSelect(select: HTMLSelectElement, value: string) {
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

it("shows, updates, and independently removes the active language filter", async () => {
  await act(async () => root.render(<SearchPage />));

  const filterToggle = host.querySelector(
    'form button[type="button"]',
  ) as HTMLButtonElement;
  await act(async () => filterToggle.click());

  const selects = Array.from(host.querySelectorAll("select"));
  const category = selects[0];
  const country = selects[1];
  const language = selects[2];

  await changeSelect(category, "technology");
  await changeSelect(country, "gb");
  await changeSelect(language, "es");

  expect(host.querySelector('[aria-label="Remove language filter"]')?.parentElement?.textContent)
    .toContain("Spanish");
  expect(
    host.querySelector('[aria-label="Remove category filter"]')?.parentElement?.textContent,
  ).toContain("Technology");
  expect(
    host.querySelector('[aria-label="Remove country filter"]')?.parentElement?.textContent,
  ).toContain("United Kingdom");

  let lastCall = jest.mocked(searchNews).mock.calls[
    jest.mocked(searchNews).mock.calls.length - 1
  ];
  expect(lastCall[0]).toBe("climate");
  expect(lastCall[1]).toMatchObject({
    category: "technology",
    country: "gb",
    language: "es",
  });
  expect(host.querySelector('[data-testid="news-grid"]')?.textContent)
    .toContain("Spanish technology story");

  await changeSelect(language, "fr");
  expect(
    host.querySelector('[aria-label="Remove language filter"]')?.parentElement?.textContent,
  ).toBe("French");
  expect(host.querySelector('[data-testid="news-grid"]')?.textContent)
    .toContain("French technology story");
  expect(host.querySelector('[data-testid="news-grid"]')?.textContent)
    .not.toContain("Spanish technology story");

  const removeLanguage = host.querySelector(
    '[aria-label="Remove language filter"]',
  ) as HTMLButtonElement;
  await act(async () => removeLanguage.click());

  expect(language.value).toBe("");
  expect(host.querySelector('[aria-label="Remove language filter"]')).toBeNull();
  expect(
    host.querySelector('[aria-label="Remove category filter"]')?.parentElement?.textContent,
  ).toContain("Technology");
  expect(
    host.querySelector('[aria-label="Remove country filter"]')?.parentElement?.textContent,
  ).toContain("United Kingdom");

  lastCall = jest.mocked(searchNews).mock.calls[
    jest.mocked(searchNews).mock.calls.length - 1
  ];
  expect(lastCall[0]).toBe("climate");
  expect(lastCall[1]).toMatchObject({
    category: "technology",
    country: "gb",
  });
  expect(lastCall[1].language).toBeUndefined();
  expect(lastCall[2]).toBe(1);
  expect(host.querySelector('[data-testid="news-grid"]')?.textContent)
    .toContain("English technology story");
  expect(host.querySelector('[data-testid="news-grid"]')?.textContent)
    .not.toContain("French technology story");
});
