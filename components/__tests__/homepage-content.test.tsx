import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HomepageContent } from "../homepage-content";
import type { AggregatedStory } from "@/types";

const story: AggregatedStory = {
  id: "home-story",
  headline: "Homepage story",
  summary: "A story summary.",
  imageUrl: "",
  sources: [{
    id: "example",
    name: "Example News",
    url: "https://example.com",
    category: "general",
    language: "en",
    country: "us",
  }],
  primaryArticle: {
    id: "home-story",
    title: "Homepage story",
    description: "A story summary.",
    url: "https://example.com/story",
    imageUrl: "",
    source: {
      id: "example",
      name: "Example News",
      url: "https://example.com",
      category: "general",
      language: "en",
      country: "us",
    },
    publishedAt: "2026-12-30T00:00:00.000Z",
    category: "general",
    language: "en",
    country: "us",
  },
  relatedArticles: [],
  category: "general",
  countries: ["us"],
  languages: ["en"],
  publishedAt: "2026-12-30T00:00:00.000Z",
  keywords: ["world"],
  readTime: 2,
};

it("offers the persisted hide-read preference on the homepage", () => {
  const markup = renderToStaticMarkup(<HomepageContent stories={[story]} />);
  expect(markup).toContain('aria-label="Hide stories');
  expect(markup).toContain("Hide stories I've read");
  expect(markup).toContain("Latest Headlines");
});
