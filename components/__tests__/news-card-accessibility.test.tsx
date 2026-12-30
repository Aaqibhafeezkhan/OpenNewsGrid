import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NewsCard } from "../news-card";
import { getArticleHref } from "@/lib/url-utils";
import type { NewsArticle } from "@/types";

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

it("gives each story a named link with a visible keyboard-focus indicator", () => {
  const markup = renderToStaticMarkup(<NewsCard article={article} />);
  expect(markup).toContain('aria-label="Read article: ' + article.title + '"');
  expect(markup).toContain('href="' + getArticleHref(article) + '"');
  expect(markup).toContain("focus-visible:ring-2");
  expect(markup).toContain("focus-visible:outline-none");
  expect(markup).toContain('aria-label="Mark as read: ' + article.title + '"');
  expect(markup).toContain('aria-pressed="false"');
  expect(markup).toContain("<h3");
});
