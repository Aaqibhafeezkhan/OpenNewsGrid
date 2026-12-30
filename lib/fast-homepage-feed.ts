import { AggregatedStory, NewsArticle, RSSFeed } from "@/types";
import { GLOBAL_RSS_FEEDS, rssAggregator } from "./rss-aggregator";
import { comparePublishedAt, estimateReadTime } from "./utils";
import { globalCache, generateCacheKey } from "./cache";
import { filterCurrentArticles, LATEST_NEWS_MAX_AGE_MS } from "./freshness";

const HOMEPAGE_FEED_COUNT = 24;
const HOMEPAGE_CACHE_TTL = 5 * 60 * 1000;
function isValidUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim() || value.trim() === "#") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function selectHomepageFeeds(): RSSFeed[] {
  const feeds = GLOBAL_RSS_FEEDS.filter((feed) => isValidUrl(feed.url));
  const selected = new Map<string, RSSFeed>();
  const categories = ["general", "world", "technology", "business", "politics"];

  for (const category of categories) {
    for (const feed of feeds.filter((item) => item.category === category)) {
      if (selected.size >= HOMEPAGE_FEED_COUNT) break;
      selected.set(feed.source.id, feed);
    }
    if (selected.size >= HOMEPAGE_FEED_COUNT) break;
  }

  if (selected.size < HOMEPAGE_FEED_COUNT) {
    const step = Math.max(1, Math.floor(feeds.length / HOMEPAGE_FEED_COUNT));
    for (let index = 0; index < feeds.length && selected.size < HOMEPAGE_FEED_COUNT; index += step) {
      selected.set(feeds[index].source.id, feeds[index]);
    }
  }

  return [...selected.values()].slice(0, HOMEPAGE_FEED_COUNT);
}

function toStory(article: NewsArticle): AggregatedStory {
  return {
    id: article.id,
    headline: article.title,
    summary: article.description,
    imageUrl: article.imageUrl,
    sources: [article.source],
    primaryArticle: article,
    relatedArticles: [],
    category: article.category,
    countries: [article.country],
    languages: [article.language],
    publishedAt: article.publishedAt,
    keywords: article.keywords || [],
    readTime: estimateReadTime(article.content || article.description),
  };
}

export async function getFastHomepageStories(limit = 39): Promise<AggregatedStory[]> {
  const cacheKey = generateCacheKey("homepage-stories", { limit });
  const cached = globalCache.get<AggregatedStory[]>(cacheKey);
  if (cached) return cached;

  const feeds = selectHomepageFeeds();
  const results = await Promise.all(feeds.map((feed) => rssAggregator.fetchFeed(feed, 5)));
  const articles = filterCurrentArticles(results.flat(), LATEST_NEWS_MAX_AGE_MS)
    .sort((a, b) => comparePublishedAt(a.publishedAt, b.publishedAt));
  const stories = articles.slice(0, limit).map(toStory);
  if (stories.length > 0) globalCache.set(cacheKey, stories, HOMEPAGE_CACHE_TTL);
  return stories;
}
