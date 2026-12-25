import { ALL_RSS_FEEDS, GLOBAL_RSS_FEEDS } from "../rss-aggregator";

const ASIA_COUNTRIES = new Set([
  "jp", "cn", "in", "kr", "id", "th", "vn", "ph", "my", "sg", "bd", "pk",
  "lk", "np", "mm", "mn", "tw", "hk", "kh", "la", "bt", "mv", "af",
]);

describe("RSS source catalog", () => {
  it("keeps source IDs unique", () => {
    const ids = GLOBAL_RSS_FEEDS.map((feed) => feed.source.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("registers Joho no Todai with the expected English technology metadata", () => {
    const feed = GLOBAL_RSS_FEEDS.find(
      (candidate) => candidate.source.id === "joho-no-todai",
    );

    expect(feed).toBeDefined();
    expect(feed).toMatchObject({
      url: "https://joho-todai.com/en/rss/",
      category: "technology",
      source: {
        id: "joho-no-todai",
        name: "Joho no Todai",
        url: "https://joho-todai.com/en/",
        category: "technology",
        language: "en",
        country: "jp",
      },
    });
  });

  it("keeps Joho no Todai inside the first 20 Asia-region feed candidates", () => {
    const feed = GLOBAL_RSS_FEEDS.find(
      (candidate) => candidate.source.id === "joho-no-todai",
    );
    if (!feed) throw new Error("Joho no Todai feed is missing");

    const asiaCandidates = ALL_RSS_FEEDS.filter((candidate) =>
      ASIA_COUNTRIES.has(candidate.source.country),
    );
    expect(asiaCandidates.slice(0, 20)).toContain(feed);
  });
});
