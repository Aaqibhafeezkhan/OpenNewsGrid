import { parseStringPromise } from "xml2js";
import { ALL_RSS_FEEDS } from "../rss-aggregator";
import { OPML_TITLE, buildSourcesOpml, escapeXml, selectOpmlFeeds, type OpmlFeed } from "../opml";

function makeFeed(
  id: string,
  name: string,
  feedUrl: string,
  homepage: string,
  extra: Partial<OpmlFeed> = {},
): OpmlFeed {
  return {
    url: feedUrl,
    category: "general",
    source: { id, name, url: homepage, category: "general", language: "en", country: "us" },
    ...extra,
  };
}

async function outlinesOf(xml: string) {
  const document = await parseStringPromise(xml);
  const opml = document.opml;
  return {
    version: opml.$?.version,
    headTitle: opml.head?.[0]?.title?.[0],
    outlines: (opml.body?.[0]?.outline ?? []) as { $: Record<string, string> }[],
  };
}

describe("OPML source export", () => {
  it("builds a parseable OPML 2.0 document with one RSS outline per enabled feed", async () => {
    const xml = buildSourcesOpml([
      makeFeed("a", "Alpha News", "https://alpha.example/rss", "https://alpha.example"),
      makeFeed("b", "Beta News", "https://beta.example/feed.xml", "https://beta.example/home"),
    ]);

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    const { version, headTitle, outlines } = await outlinesOf(xml);
    expect(version).toBe("2.0");
    expect(headTitle).toBe(OPML_TITLE);
    expect(outlines.map((outline) => outline.$)).toEqual([
      {
        text: "Alpha News",
        title: "Alpha News",
        type: "rss",
        xmlUrl: "https://alpha.example/rss",
        htmlUrl: "https://alpha.example",
      },
      {
        text: "Beta News",
        title: "Beta News",
        type: "rss",
        xmlUrl: "https://beta.example/feed.xml",
        htmlUrl: "https://beta.example/home",
      },
    ]);
  });

  it("omits the homepage when it is missing or not an HTTP(S) URL", async () => {
    const xml = buildSourcesOpml([
      makeFeed("a", "No Homepage", "https://alpha.example/rss", ""),
      makeFeed("b", "Bad Homepage", "https://beta.example/rss", "not a url"),
      makeFeed("c", "Script Homepage", "https://gamma.example/rss", "javascript:alert(1)"),
    ]);

    const { outlines } = await outlinesOf(xml);
    expect(outlines).toHaveLength(3);
    for (const outline of outlines) {
      expect(outline.$.htmlUrl).toBeUndefined();
      expect(outline.$.type).toBe("rss");
      expect(outline.$.xmlUrl).toMatch(/^https:\/\//);
    }
  });

  it("escapes Unicode titles, ampersands and markup so the parsed values match the catalog", async () => {
    const title = "東京 & Café <News> \"Live\" 'Now'";
    const feedUrl = "https://example.com/rss?lang=ja&format=full&x=1";
    const xml = buildSourcesOpml([
      makeFeed("jp", title, feedUrl, "https://example.com/home?a=1&b=2"),
    ]);

    expect(xml).not.toContain("<News>");
    expect(xml).not.toContain('title="東京 & Café');
    const { outlines } = await outlinesOf(xml);
    expect(outlines).toHaveLength(1);
    expect(outlines[0].$).toMatchObject({
      text: title,
      title,
      type: "rss",
      xmlUrl: feedUrl,
      htmlUrl: "https://example.com/home?a=1&b=2",
    });
  });

  it("drops characters XML 1.0 forbids but keeps tabs and newlines", () => {
    expect(escapeXml("Clean\u0000\u0008\u000B\u001F title")).toBe("Clean title");
    expect(escapeXml("tab\there\nnew line")).toBe("tab\there\nnew line");
    expect(escapeXml("a & b < c > d \"e\" 'f'")).toBe("a &amp; b &lt; c &gt; d &quot;e&quot; &apos;f&apos;");
    expect(escapeXml("lone \uD800 surrogate")).toBe("lone  surrogate");
  });

  it("omits disabled, invalid and duplicate feeds", async () => {
    const feeds: OpmlFeed[] = [
      makeFeed("ok", "Valid", "https://valid.example/rss", "https://valid.example"),
      makeFeed("off", "Disabled", "https://disabled.example/rss", "https://disabled.example", { enabled: false }),
      makeFeed("ftp", "FTP Feed", "ftp://ftp.example/rss", "https://ftp.example"),
      makeFeed("space", "Spaced URL", "https://www.vancouver sun.com/rss", "https://www.vancouversun.com"),
      makeFeed("relative", "Relative URL", "/rss.xml", "https://relative.example"),
      makeFeed("empty", "Empty URL", "   ", "https://empty.example"),
      makeFeed("noname", "   ", "https://noname.example/rss", "https://noname.example"),
      makeFeed("dup", "Duplicate", "HTTPS://VALID.EXAMPLE/rss", "https://duplicate.example"),
    ];

    expect(selectOpmlFeeds(feeds).map((feed) => feed.source.id)).toEqual(["ok"]);
    const { outlines } = await outlinesOf(buildSourcesOpml(feeds));
    expect(outlines).toHaveLength(1);
    expect(outlines[0].$).toMatchObject({ text: "Valid", xmlUrl: "https://valid.example/rss" });
  });

  it("exports the configured catalog with only valid, unique HTTP(S) feed URLs", async () => {
    const { outlines } = await outlinesOf(buildSourcesOpml(ALL_RSS_FEEDS));
    const invalidUrls = [
      "https://www.vancouver sun.com/rss",
      "https://www.committee toprotectjournalists.org/rss",
    ];

    // Only the entries with invalid feed URLs are left out of the configured catalog.
    expect(outlines).toHaveLength(ALL_RSS_FEEDS.length - invalidUrls.length);
    const xmlUrls = outlines.map((outline) => outline.$.xmlUrl);
    expect(new Set(xmlUrls.map((url) => url.toLowerCase())).size).toBe(xmlUrls.length);
    for (const outline of outlines) {
      const { text, title, type, xmlUrl, htmlUrl } = outline.$;
      expect(type).toBe("rss");
      expect(text).toBe(title);
      expect(title.length).toBeGreaterThan(0);
      expect(new URL(xmlUrl).protocol).toMatch(/^https?:$/);
      if (htmlUrl) expect(new URL(htmlUrl).protocol).toMatch(/^https?:$/);
    }
    for (const invalid of invalidUrls) {
      expect(xmlUrls).not.toContain(invalid);
    }
  });
});
