import type { RSSFeed } from "@/types";

/** A configured feed, optionally marked as not exportable. */
export interface OpmlFeed extends RSSFeed {
  enabled?: boolean;
}

export const OPML_TITLE = "OpenNewsGrid News Sources";
export const OPML_FILENAME = "opennewsgrid-sources.opml";

// Characters XML 1.0 does not allow in text or attributes.
const XML_FORBIDDEN_CHARACTERS =
  /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

/** Escape a value for XML text or a double-quoted attribute and drop forbidden characters. */
export function escapeXml(value: string): string {
  return value
    .replace(XML_FORBIDDEN_CHARACTERS, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** The trimmed URL when it is an absolute HTTP(S) URL, otherwise undefined. */
function httpUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const candidate = value.trim();
  // The URL parser would silently encode spaces; a URL with whitespace is
  // treated as a broken catalog entry instead.
  if (!candidate || /[\s\u0000-\u001F\u007F]/.test(candidate)) return undefined;
  try {
    const url = new URL(candidate);
    if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname) {
      return candidate;
    }
  } catch {
    // A relative or malformed URL cannot be opened by a feed reader.
  }
  return undefined;
}

/**
 * The feeds an OPML reader can use: enabled, titled and with a valid HTTP(S)
 * feed URL. The first feed wins when two entries share a feed URL.
 */
export function selectOpmlFeeds(feeds: readonly OpmlFeed[]): OpmlFeed[] {
  const seen = new Set<string>();
  const selected: OpmlFeed[] = [];
  for (const feed of feeds) {
    if (!feed || feed.enabled === false) continue;
    const source = feed.source;
    const title = typeof source?.name === "string" ? source.name.trim() : "";
    const xmlUrl = httpUrl(feed.url);
    if (!title || !xmlUrl) continue;
    const key = xmlUrl.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(feed);
  }
  return selected;
}

/** A complete OPML 2.0 document for the exportable feeds, one outline per feed. */
export function buildSourcesOpml(feeds: readonly OpmlFeed[], title: string = OPML_TITLE): string {
  const outlines = selectOpmlFeeds(feeds).map((feed) => {
    const text = escapeXml(feed.source.name.trim());
    const xmlUrl = escapeXml(httpUrl(feed.url) as string);
    const htmlUrl = httpUrl(feed.source.url);
    const htmlAttribute = htmlUrl ? ` htmlUrl="${escapeXml(htmlUrl)}"` : "";
    return `    <outline text="${text}" title="${text}" type="rss" xmlUrl="${xmlUrl}"${htmlAttribute} />`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    "  <head>",
    `    <title>${escapeXml(title)}</title>`,
    "  </head>",
    "  <body>",
    ...outlines,
    "  </body>",
    "</opml>",
    "",
  ].join("\n");
}
