/** @jest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NewsCard } from "../news-card";
import { getArticleHref } from "@/lib/url-utils";
import type { AggregatedStory, NewsArticle } from "@/types";

const article: NewsArticle = {
  id: "keyboard-story",
  title: "A headline that can be found and opened by keyboard users",
  description: "An accessible news story description.",
  imageUrl: "",
  url: "https://example.com/story",
  publishedAt: "2026-12-01T12:00:00.000Z",
  source: { id: "example", name: "Example News", url: "https://example.com", category: "general", language: "en", country: "us" },
  category: "general",
  language: "en",
  country: "us",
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

const render = (element: React.ReactElement) => {
  act(() => root.render(element));
  return host;
};

it("gives each story a named link with a visible keyboard-focus indicator", () => {
  const host = render(<NewsCard article={article} />);
  const link = host.querySelector("a")!;
  expect(link.getAttribute("aria-label")).toBe("Read article: " + article.title);
  expect(link.getAttribute("href")).toBe(getArticleHref(article));
  expect(link.className).toContain("focus-visible:ring-2");
  expect(link.className).toContain("focus-visible:outline-none");
  expect(host.querySelector("h3")?.textContent).toBe(article.title);
});

const withSource = (url: string, name = "Example News") => ({ ...article, source: { ...article.source, name, url } });

describe.each(["default", "featured", "horizontal", "compact"] as const)("the %s card", (variant) => {
  it("has a story link and then a separate publisher link", () => {
    const host = render(<NewsCard article={article} variant={variant} />);
    const [story, publisher, ...others] = [...host.querySelectorAll("a")];

    expect(others).toEqual([]);
    expect(host.querySelector("a a")).toBeNull();
    expect(story.getAttribute("aria-label")).toBe("Read article: " + article.title);
    expect(story.getAttribute("href")).toBe(getArticleHref(article));
    expect(story.hasAttribute("target")).toBe(false);

    expect(publisher.getAttribute("href")).toBe("https://example.com");
    expect(publisher.getAttribute("aria-label")).toBe("Visit Example News (opens in a new tab)");
    expect(publisher.textContent).toBe("Example News");
    expect(publisher.getAttribute("target")).toBe("_blank");
    expect(publisher.getAttribute("rel")?.split(" ")).toEqual(["noopener", "noreferrer"]);
    // The story link covers the card and the publisher link lies above it.
    expect(story.className).toContain("absolute inset-0 z-10");
    expect(publisher.className).toContain("relative z-20");
    // Neither of them can be skipped with the keyboard.
    expect(host.querySelector("[tabindex]")).toBeNull();
  });

  it.each(["", "#", "/news", "example.com", "javascript:alert(1)", "data:text/html,x"])(
    "shows the publisher without a link for the address %p",
    (url) => {
      const host = render(<NewsCard article={withSource(url)} variant={variant} />);
      expect([...host.querySelectorAll("a")].map((a) => a.getAttribute("aria-label"))).toEqual(["Read article: " + article.title]);
      expect(host.textContent).toContain("Example News");
    },
  );

  it("does not link a number of sources to one of them", () => {
    const story: AggregatedStory = {
      id: "story", headline: article.title, summary: article.description, imageUrl: "",
      sources: [article.source, { ...article.source, id: "other", name: "Other News" }],
      primaryArticle: article, relatedArticles: [], category: "general", countries: ["us"], languages: ["en"],
      publishedAt: article.publishedAt, keywords: [], readTime: 1,
    };
    const host = render(<NewsCard story={story} variant={variant} />);
    expect(host.querySelectorAll("a")).toHaveLength(1);
    expect(host.textContent).toContain("2 sources");
  });
});
