import { normalizeNewsArticle } from "../article-contract";
import type { NewsSource } from "@/types";

const source: NewsSource = {
  id: "example",
  name: "Example News",
  url: "https://example.com",
  category: "general",
  language: "en",
  country: "us",
};

describe("normalizeNewsArticle", () => {
  it("requires a usable title and a valid article URL", () => {
    expect(normalizeNewsArticle({ title: "Missing URL" }, source)).toBeNull();
    expect(normalizeNewsArticle({ link: "https://example.com/story" }, source)).toBeNull();
    expect(normalizeNewsArticle({ title: "Unsafe URL", link: "javascript:alert(1)" }, source)).toBeNull();
    expect(normalizeNewsArticle({ title: "   ", link: "https://example.com/story" }, source)).toBeNull();
    expect(normalizeNewsArticle({ title: "Only self link", links: [{ rel: "self", href: "https://example.com/feed.xml" }] }, source)).toBeNull();
  });

  it("normalizes Atom links and publisher metadata variants into the shared article shape", () => {
    const article = normalizeNewsArticle({
      title: "  A story  ",
      links: [
        { rel: "self", href: "https://example.com/feed/1" },
        { rel: "alternate", href: "https://example.com/story/1?utm_source=rss" },
      ],
      description: "<p>News from <strong>today</strong>.</p>",
      "content:encoded": "<article><p>Full <em>story</em>.</p></article>",
      "dc:creator": { name: "Reporter One" },
      "dc:date": "Sun, 30 Aug 2026 10:00:00 +0200",
      category: [{ _: "World" }, { $: { term: "Politics" } }],
      "dc:subject": "Diplomacy",
      enclosure: { url: "https://example.com/image.jpg", type: "image/jpeg" },
    }, source, { category: "world", id: "stable-1" });

    expect(article).toMatchObject({
      id: "stable-1",
      title: "A story",
      description: "News from today.",
      content: "<article><p>Full <em>story</em>.</p></article>",
      url: "https://example.com/story/1?utm_source=rss",
      imageUrl: "https://example.com/image.jpg",
      author: "Reporter One",
      publishedAt: "2026-08-30T08:00:00.000Z",
      category: "world",
      language: "en",
      country: "us",
      tags: ["World", "Politics", "Diplomacy"],
    });
    expect(article?.keywords).toEqual(expect.arrayContaining(["World", "Politics", "Diplomacy"]));
  });

  it("supports alternate dates, author fields and Atom-style link text", () => {
    const article = normalizeNewsArticle({
      title: "Updated article",
      link: { _: "https://example.com/story/2" },
      subtitle: "Summary from the publisher",
      updated: "2026-08-31T12:00:00Z",
      author: { name: "Second Reporter" },
      categories: ["Science", "Space"],
    }, source);

    expect(article).toMatchObject({
      description: "Summary from the publisher",
      url: "https://example.com/story/2",
      author: "Second Reporter",
      publishedAt: "2026-08-31T12:00:00.000Z",
      tags: ["Science", "Space"],
    });
  });

  it("reads images from media groups and image enclosures", () => {
    const article = normalizeNewsArticle({
      title: "A media group story",
      link: "https://example.com/story/3",
      "media:group": {
        "media:content": [{ $: { url: "https://example.com/group-image.jpg" } }],
      },
    }, source);
    expect(article?.imageUrl).toBe("https://example.com/group-image.jpg");

    const enclosure = normalizeNewsArticle({
      title: "An enclosure story",
      link: "https://example.com/story/4",
      enclosure: { url: "https://example.com/enclosure.jpg", type: "image/jpeg" },
    }, source);
    expect(enclosure?.imageUrl).toBe("https://example.com/enclosure.jpg");
  });

  it("uses a text preview and safe fallback images without inventing an article URL", () => {
    const article = normalizeNewsArticle({
      title: "Content only",
      link: "https://example.com/story/5",
      content: "<p>Useful <b>story</b> content &amp; more.</p><script>ignore()</script>",
      "media:thumbnail": { $: { url: "javascript:alert(1)" } },
    }, source, { fallbackImageUrl: "https://images.example/fallback.jpg" });

    expect(article?.description).toBe("Useful story content & more.");
    expect(article?.imageUrl).toBe("https://images.example/fallback.jpg");
  });

  it("rejects non-records and invalid image links without rejecting a valid article", () => {
    expect(normalizeNewsArticle(null, source)).toBeNull();
    const article = normalizeNewsArticle({
      title: "Valid article",
      link: "https://example.com/story/6",
      "media:thumbnail": { $: { url: "data:image/png;base64,AAAA" } },
    }, source);
    expect(article?.url).toBe("https://example.com/story/6");
    expect(article?.imageUrl).toBe("");
  });
});
