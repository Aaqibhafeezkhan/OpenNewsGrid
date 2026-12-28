import { cleanArticles } from "../news-aggregator";
import { comparePublishedAt, formatDate, formatTimeAgo, normalizePublishedAt } from "../utils";

const article = (id: string, publishedAt: unknown) => ({
  id,
  title: `Story ${id}`,
  description: "Description",
  url: `https://example.com/${id}`,
  imageUrl: "",
  source: { id: "source", name: "Source", url: "https://example.com", category: "general", language: "en", country: "us" },
  publishedAt: publishedAt as string,
  category: "general",
  language: "en",
  country: "us",
});

describe("normalizePublishedAt", () => {
  it("converts offset-bearing and RFC 822 dates to UTC", () => {
    expect(normalizePublishedAt("2026-08-30T10:00:00+02:00")).toBe("2026-08-30T08:00:00.000Z");
    expect(normalizePublishedAt("Sun, 30 Aug 2026 10:00:00 -0500")).toBe("2026-08-30T15:00:00.000Z");
  });

  it("returns an empty value for missing and malformed dates", () => {
    for (const value of [undefined, null, "", "yesterday-ish", "2026-13-45"]) {
      expect(normalizePublishedAt(value)).toBe("");
    }
  });

  it("uses the first valid candidate", () => {
    expect(normalizePublishedAt(undefined, "not a date", "2026-08-30T08:00:00Z")).toBe("2026-08-30T08:00:00.000Z");
  });
});

describe("article ordering", () => {
  it("keeps valid articles newest first and undated ones last, whatever the input order", () => {
    const articles = [
      article("undated-b", "not a date"),
      article("old", "2026-08-30T08:00:00Z"),
      article("undated-a", undefined),
      article("offset", "2026-08-30T12:00:00+02:00"),
      article("new", "2026-08-30T11:00:00Z"),
      article("future", "2999-01-01T00:00:00Z"),
      article("undated-c", null),
    ];
    const expected = ["future", "new", "offset", "old", "undated-a", "undated-b", "undated-c"];

    for (let shift = 0; shift < articles.length; shift += 1) {
      const rotated = [...articles.slice(shift), ...articles.slice(0, shift)];
      expect(cleanArticles(rotated).map(({ id }) => id)).toEqual(expected);
    }
  });

  it("treats two undated values as equal", () => {
    expect(comparePublishedAt("", "not a date")).toBe(0);
  });
});

describe("date labels", () => {
  it("shows a fallback for missing and malformed dates", () => {
    for (const value of ["", "not a date", undefined as unknown as string, new Date(NaN)]) {
      expect(formatTimeAgo(value)).toBe("Date unavailable");
      expect(formatDate(value)).toBe("Date unavailable");
    }
  });

  it("still formats valid and future dates", () => {
    expect(formatTimeAgo(new Date(Date.now() - 2 * 3600 * 1000).toISOString())).toBe("2h ago");
    expect(formatTimeAgo(new Date(Date.now() + 3600 * 1000))).toBe("Just now");
  });
});
