import { AggregatedStory, NewsArticle, NewsFilters } from "@/types";
import { globalCache, generateCacheKey } from "./cache";
import { calculateSimilarity, comparePublishedAt, estimateReadTime, extractKeywords, generateId } from "./utils";
import { ALL_RSS_FEEDS, rssAggregator } from "./rss-aggregator";
import { isValidHttpUrl } from "./url-utils";
import { BREAKING_NEWS_MAX_AGE_MS, filterCurrentArticles, filterPlausibleArticles, LATEST_NEWS_MAX_AGE_MS } from "./freshness";

const CACHE_TTL = 5 * 60 * 1000;
const MAX_FEEDS = 60;
const MAX_PAGE_SIZE = 50;
const MAX_FETCH_WINDOW = 500;

export function normalizeArticleUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");

    const trackingParams = new Set([
      "fbclid",
      "gclid",
      "mc_cid",
      "mc_eid",
      "ref",
      "ref_src",
    ]);

    for (const key of [...parsed.searchParams.keys()]) {
      if (key.toLowerCase().startsWith("utm_") || trackingParams.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }

    parsed.searchParams.sort();
    parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return parsed.toString();
  } catch {
    return url.trim().toLowerCase();
  }
}

export function normalizeArticleTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function cleanArticles(articles: NewsArticle[]): NewsArticle[] {
  const candidates = articles
    .filter((article) => article.title?.trim() && isValidHttpUrl(article.url))
    .filter((article) => !article.id.startsWith("mock-"))
    .sort((a, b) => {
      const publishedDifference = comparePublishedAt(a.publishedAt, b.publishedAt);
      if (publishedDifference !== 0) return publishedDifference;

      const sourceDifference = a.source.id.localeCompare(b.source.id);
      if (sourceDifference !== 0) return sourceDifference;

      return normalizeArticleUrl(a.url).localeCompare(normalizeArticleUrl(b.url));
    });

  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const retained: NewsArticle[] = [];

  for (const article of candidates) {
    const urlKey = normalizeArticleUrl(article.url);
    const titleKey = normalizeArticleTitle(article.title);

    if (seenUrls.has(urlKey)) continue;

    const duplicateTitle = titleKey.length >= 20 && seenTitles.has(titleKey);
    if (duplicateTitle) continue;

    seenUrls.add(urlKey);
    if (titleKey.length >= 20) seenTitles.add(titleKey);
    retained.push(article);
  }

  return retained;
}

function paginate<T>(items: T[], page: number, limit: number): T[] {
  const start = Math.max(page - 1, 0) * limit;
  return items.slice(start, start + limit);
}

class NewsAggregator {
  async fetchRSSFeeds(category?: string, limit = 100, limitPerFeed = 5, signal?: AbortSignal): Promise<NewsArticle[]> {
    const cacheKey = generateCacheKey("live-rss", { category, limit, limitPerFeed });
    const cached = globalCache.get<NewsArticle[]>(cacheKey);
    if (cached) return cached;

    const articles = cleanArticles(
      await rssAggregator.fetchAllFeeds(category, limitPerFeed, MAX_FEEDS, signal),
    ).slice(0, limit);

    if (articles.length > 0) globalCache.set(cacheKey, articles, CACHE_TTL);
    return articles;
  }

  async fetchRSSByRegion(regionId: string, limit = 50, signal?: AbortSignal): Promise<NewsArticle[]> {
    return cleanArticles(await rssAggregator.fetchByRegion(regionId, limit, signal)).slice(0, limit);
  }

  async fetchRSSByCountry(countryCode: string, limit = 30, limitPerFeed = 5, signal?: AbortSignal): Promise<NewsArticle[]> {
    const cacheKey = `live-rss-country:${countryCode}:${limit}:${limitPerFeed}`;
    const cached = globalCache.get<NewsArticle[]>(cacheKey);
    if (cached) return cached;

    const feeds = ALL_RSS_FEEDS.filter((feed) => feed.source.country === countryCode).slice(0, 20);
    const results = await Promise.allSettled(feeds.map((feed) => rssAggregator.fetchFeed(feed, limitPerFeed, signal)));
    const articles = cleanArticles(
      results.flatMap((result) => (result.status === "fulfilled" ? result.value : [])),
    ).slice(0, limit);

    if (articles.length > 0) globalCache.set(cacheKey, articles, CACHE_TTL);
    return articles;
  }

  async fetchAllSources(filters: NewsFilters = {}, page = 1, pageSize = 20, signal?: AbortSignal): Promise<NewsArticle[]> {
    const pageNumber = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    const boundedPageSize = Number.isFinite(pageSize)
      ? Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSize)))
      : 20;
    const requestedWindow = pageNumber * boundedPageSize;
    if (requestedWindow > MAX_FETCH_WINDOW) return [];

    // A date range searches the full bounded window, so request enough items per feed to fill it.
    const hasDateRange = Boolean(filters.from || filters.to);
    const fetchWindow = hasDateRange ? MAX_FETCH_WINDOW : requestedWindow;
    const matchingFeedCount = filters.country
      ? Math.min(20, ALL_RSS_FEEDS.filter((feed) => feed.source.country === filters.country).length)
      : Math.min(
          MAX_FEEDS,
          (filters.category && filters.category !== "general"
            ? ALL_RSS_FEEDS.filter((feed) => feed.source.category === filters.category)
            : ALL_RSS_FEEDS).length,
        );
    const limitPerFeed = hasDateRange
      ? Math.ceil(fetchWindow / Math.max(1, matchingFeedCount))
      : 5;
    let articles: NewsArticle[];

    if (filters.country) {
      articles = await this.fetchRSSByCountry(filters.country, fetchWindow, limitPerFeed, signal);
    } else if (filters.category) {
      articles = await this.fetchRSSFeeds(filters.category, fetchWindow, limitPerFeed, signal);
    } else {
      articles = await this.fetchRSSFeeds(undefined, fetchWindow, limitPerFeed, signal);
    }

    // Invalid or implausibly future publication dates are never presented as news.
    // A deliberate date-range request may still retrieve older, otherwise valid stories.
    articles = filterPlausibleArticles(articles);
    
    if (filters.language) {
      articles = articles.filter((article) => article.language === filters.language);
    }

    if (filters.source) {
      const source = filters.source.toLowerCase();
      articles = articles.filter((article) => article.source.id.toLowerCase() === source || article.source.name.toLowerCase().includes(source));
    }

    if (filters.from) {
      const from = new Date(filters.from).getTime();
      articles = articles.filter((article) => new Date(article.publishedAt).getTime() >= from);
    }

    if (filters.to) {
      const to = new Date(filters.to).getTime();
      articles = articles.filter((article) => new Date(article.publishedAt).getTime() <= to);
    }

    if (filters.query) {
      const query = filters.query.toLowerCase().trim();
      articles = articles.filter((article) => `${article.title} ${article.description}`.toLowerCase().includes(query));
    }

    if (!hasDateRange) {
      articles = filterCurrentArticles(articles, LATEST_NEWS_MAX_AGE_MS);
    }

    if (filters.sortBy === "relevance" && filters.query) {
      const queryTerms = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
      articles = articles.sort((a, b) => {
        const score = (article: NewsArticle) => queryTerms.reduce(
          (total, term) => total
            + (article.title.toLowerCase().includes(term) ? 2 : 0)
            + (article.description.toLowerCase().includes(term) ? 1 : 0),
          0,
        );
        const scoreDifference = score(b) - score(a);
        if (scoreDifference !== 0) return scoreDifference;

        const dateDifference = comparePublishedAt(a.publishedAt, b.publishedAt);
        if (dateDifference !== 0) return dateDifference;

        const sourceDifference = a.source.id.localeCompare(b.source.id);
        if (sourceDifference !== 0) return sourceDifference;

        return normalizeArticleUrl(a.url).localeCompare(normalizeArticleUrl(b.url));
      });
    }

    return paginate(cleanArticles(articles), pageNumber, boundedPageSize);
  }

  async getBreakingNews(limit = 10, signal?: AbortSignal): Promise<NewsArticle[]> {
    const cacheKey = `live-breaking:${limit}`;
    const cached = globalCache.get<NewsArticle[]>(cacheKey);
    if (cached) return cached;

    const articles = filterCurrentArticles(
      cleanArticles(await this.fetchRSSFeeds(undefined, Math.max(limit * 4, 30), 5, signal)),
      BREAKING_NEWS_MAX_AGE_MS,
    ).slice(0, limit);

    if (articles.length > 0) globalCache.set(cacheKey, articles, 60 * 1000);
    return articles;
  }

  async getTopStories(category?: string, limit = 20, signal?: AbortSignal): Promise<AggregatedStory[]> {
    const cacheKey = generateCacheKey("live-top-stories", { category, limit });
    const cached = globalCache.get<AggregatedStory[]>(cacheKey);
    if (cached) return cached;

    const articles = await this.fetchAllSources({ category, sortBy: "publishedAt" }, 1, Math.max(limit * 3, 30), signal);
    const stories = this.aggregateStories(articles).slice(0, limit);
    if (stories.length > 0) globalCache.set(cacheKey, stories, CACHE_TTL);
    return stories;
  }

  async getNewsByCategory(category: string, page = 1, limit = 20, signal?: AbortSignal): Promise<NewsArticle[]> {
    return this.fetchAllSources({ category, sortBy: "publishedAt" }, page, limit, signal);
  }

  async getNewsByCountry(countryCode: string, page = 1, limit = 30): Promise<NewsArticle[]> {
    const articles = filterCurrentArticles(
      await this.fetchRSSByCountry(countryCode, Math.max(page * limit, limit)),
      LATEST_NEWS_MAX_AGE_MS,
    );
    return paginate(articles, page, limit);
  }

  async getNewsByRegion(regionId: string, page = 1, limit = 50): Promise<NewsArticle[]> {
    const articles = filterCurrentArticles(
      await this.fetchRSSByRegion(regionId, Math.max(page * limit, limit)),
      LATEST_NEWS_MAX_AGE_MS,
    );
    return paginate(articles, page, limit);
  }

  private aggregateStories(articles: NewsArticle[]): AggregatedStory[] {
    const stories: AggregatedStory[] = [];

    for (const article of cleanArticles(articles)) {
      const match = stories.find((story) => {
        const titleSimilarity = calculateSimilarity(article.title, story.headline);
        const overlap = article.keywords?.filter((keyword) => story.keywords.includes(keyword)).length || 0;
        return titleSimilarity > 0.6 || overlap >= 2;
      });

      if (match) {
        if (!match.relatedArticles.some((item) => item.url === article.url)) match.relatedArticles.push(article);
        if (!match.sources.some((source) => source.id === article.source.id)) match.sources.push(article.source);
        if (!match.countries.includes(article.country)) match.countries.push(article.country);
        if (!match.languages.includes(article.language)) match.languages.push(article.language);
        continue;
      }

      const keywords = article.keywords || extractKeywords(`${article.title} ${article.description}`);
      stories.push({
        id: generateId(),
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
        keywords,
        readTime: estimateReadTime(article.description),
      });
    }

    return stories.sort((a, b) => comparePublishedAt(a.publishedAt, b.publishedAt));
  }
}

export const newsAggregator = new NewsAggregator();

export async function getBreakingNews(limit = 10, signal?: AbortSignal) {
  return newsAggregator.getBreakingNews(limit, signal);
}

export async function getTopStories(category?: string, limit = 20, signal?: AbortSignal) {
  return newsAggregator.getTopStories(category, limit, signal);
}

export async function searchNews(query: string, filters: NewsFilters = {}, page = 1, limit = 20, signal?: AbortSignal) {
  return newsAggregator.fetchAllSources({ ...filters, query }, page, limit, signal);
}

export async function getNewsByCategory(category: string, page = 1, limit = 20, signal?: AbortSignal) {
  return newsAggregator.getNewsByCategory(category, page, limit, signal);
}

export async function getNewsByCountry(countryCode: string, page = 1, limit = 30) {
  return newsAggregator.getNewsByCountry(countryCode, page, limit);
}

export async function getNewsByRegion(regionId: string, page = 1, limit = 50) {
  return newsAggregator.getNewsByRegion(regionId, page, limit);
}
