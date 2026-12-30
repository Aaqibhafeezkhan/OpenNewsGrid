import type { NewsArticle, NewsSource } from "@/types";
import { parseArticleUrl } from "./url-utils";
import { extractKeywords, generateId, normalizePublishedAt } from "./utils";

type ArticleRecord = Record<string, unknown>;

export interface ArticleContractOptions {
  id?: string;
  category?: string;
  fallbackImageUrl?: string;
}

function record(value: unknown): ArticleRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as ArticleRecord
    : null;
}

function textValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (Array.isArray(value)) {
    for (const candidate of value) {
      const text = textValue(candidate);
      if (text) return text;
    }
    return "";
  }
  const object = record(value);
  if (!object) return "";
  for (const key of ["_", "#text", "value", "name", "term", "label"]) {
    const text = textValue(object[key]);
    if (text) return text;
  }
  return "";
}

function urlValue(value: unknown): string | null {
  const direct = parseArticleUrl(textValue(value));
  if (direct) return direct;
  if (Array.isArray(value)) {
    for (const candidate of value) {
      const parsed = urlValue(candidate);
      if (parsed) return parsed;
    }
    return null;
  }
  const object = record(value);
  if (!object) return null;
  const attributes = record(object["$"]);
  for (const candidate of [object.href, object.url, object.src, attributes?.href, attributes?.url]) {
    const parsed = parseArticleUrl(textValue(candidate));
    if (parsed) return parsed;
  }
  return null;
}

function alternateLink(item: ArticleRecord): string | null {
  const links = item.links;
  if (!Array.isArray(links)) return urlValue(links);
  const alternate = links.filter((entry) => {
    const rel = textValue(record(entry)?.rel).toLowerCase();
    return !rel || rel === "alternate";
  });
  return alternate.length ? urlValue(alternate) : null;
}

function collectTags(...values: unknown[]): string[] {
  const tags = new Set<string>();
  const add = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    const object = record(value);
    const attributes = record(object?.["$"]);
    const candidate = object
      ? textValue(attributes?.term) || textValue(attributes?.label)
        || textValue(object.term) || textValue(object.name)
        || textValue(object._) || textValue(object["#text"])
      : textValue(value);
    const tag = candidate.replace(/\s+/g, " ").trim();
    if (tag) tags.add(tag);
  };
  values.forEach(add);
  return [...tags].slice(0, 20);
}

function stripMarkup(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function imageFromContent(content: string): string | null {
  const match = /<img\b[^>]*?\b(?:src|data-src)\s*=\s*["']([^"']+)["']/i.exec(content);
  return match ? parseArticleUrl(match[1]) : null;
}

function mediaUrl(value: unknown): string | null {
  if (Array.isArray(value)) {
    for (const candidate of value) {
      const parsed = mediaUrl(candidate);
      if (parsed) return parsed;
    }
    return null;
  }
  const object = record(value);
  if (!object) return urlValue(value);
  const attributes = record(object["$"]);
  return urlValue(object.url)
    || urlValue(object.href)
    || urlValue(attributes?.url)
    || urlValue(attributes?.href)
    || mediaUrl(object["media:content"])
    || mediaUrl(object["media:thumbnail"]);
}

export function normalizeNewsArticle(
  input: unknown,
  source: NewsSource,
  options: ArticleContractOptions = {},
): NewsArticle | null {
  const item = record(input);
  if (!item) return null;

  const title = textValue(item.title);
  const url = urlValue(item.link) || urlValue(item.url) || alternateLink(item);
  if (!title || !url) return null;

  const content = textValue(item["content:encoded"])
    || textValue(item.content)
    || textValue(item.content_html)
    || undefined;
  const rawSummary = textValue(item.contentSnippet)
    || textValue(item.summary)
    || textValue(item.description)
    || textValue(item.subtitle)
    || (content ? content : "");
  const description = stripMarkup(rawSummary).slice(0, 1200);
  const author = textValue(item.creator)
    || textValue(item["dc:creator"])
    || textValue(item.author)
    || textValue(item["dc:author"])
    || textValue(item["managingEditor"])
    || undefined;
  const publishedAt = normalizePublishedAt(
    textValue(item.isoDate),
    textValue(item.pubDate),
    textValue(item.published),
    textValue(item["dc:date"]),
    textValue(item.updated),
    textValue(item.date),
  );

  const enclosure = record(item.enclosure);
  const enclosureType = textValue(enclosure?.type).toLowerCase();
  const imageUrl = mediaUrl(item["media:content"])
    || mediaUrl(item["media:thumbnail"])
    || mediaUrl(item["media:group"])
    || (enclosureType.startsWith("image/") ? mediaUrl(item.enclosure) : null)
    || (content ? imageFromContent(content) : null)
    || parseArticleUrl(options.fallbackImageUrl || "")
    || "";

  const tags = collectTags(
    item.category,
    item.categories,
    item["dc:subject"],
    item.subject,
    item.keywords,
  );
  const keywords = [...new Set([
    ...extractKeywords(title + " " + description),
    ...tags,
  ])].slice(0, 20);
  const category = options.category && options.category !== "general"
    ? options.category
    : source.category;

  return {
    id: options.id || "article-" + source.id + "-" + generateId(),
    title,
    description,
    ...(content ? { content } : {}),
    url,
    imageUrl,
    source: { ...source },
    ...(author ? { author } : {}),
    publishedAt,
    category,
    language: source.language,
    country: source.country,
    keywords,
    tags,
  };
}
