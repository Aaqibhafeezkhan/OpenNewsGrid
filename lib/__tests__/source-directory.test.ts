import { ALL_RSS_FEEDS } from "../rss-aggregator";
import { SOURCE_FILTERS, filterSources, getFilterOptions, getLabel, getSources, parseSourceFilters } from "../source-directory";
import type { RSSFeed } from "@/types";

const feed = (name: string, country: string, language: string, category: string, id = name): RSSFeed => ({
  url: `https://example.com/${name}/${category}.xml`,
  category,
  source: { id, name, url: `https://example.com/${name}`, category, language, country },
});

const sources = getSources([
  feed("Tokyo Times", "jp", "en", "general"),
  feed("Asa", "jp", "ja", "general"),
  feed("Tokyo Tech", "jp", "en", "technology"),
  feed("London Tech", "gb", "en", "technology"),
  feed("Hong Kong Post", "hk", "en", "general"),
]);
const names = (filters: Parameters<typeof filterSources>[1]) => filterSources(sources, filters).map((source) => source.name);

describe("source directory", () => {
  it("lists every source by name without a filter", () => {
    expect(names({})).toEqual(["Asa", "Hong Kong Post", "London Tech", "Tokyo Tech", "Tokyo Times"]);
  });

  it("combines the filters", () => {
    expect(names({ country: "jp" })).toEqual(["Asa", "Tokyo Tech", "Tokyo Times"]);
    expect(names({ language: "en", category: "technology" })).toEqual(["London Tech", "Tokyo Tech"]);
    expect(names({ country: "jp", language: "en", category: "technology" })).toEqual(["Tokyo Tech"]);
  });

  it("finds nothing for a combination without a source, or an unknown code", () => {
    expect(names({ country: "gb", language: "ja" })).toEqual([]);
    expect(names({ country: "zz" })).toEqual([]);
    expect(names({ language: "en", category: "nonsense" })).toEqual([]);
  });

  it("reads the filters from the query string", () => {
    expect(parseSourceFilters({ country: " JP ", language: ["en", "ja"], category: "", page: "2" })).toEqual({ country: "jp", language: "en" });
    expect(parseSourceFilters({ country: [], language: undefined })).toEqual({});
  });

  it("offers the codes that the sources have, by label, and keeps an unknown selected code", () => {
    const countries = [
      { value: "hk", label: "Hong Kong SAR China" },
      { value: "jp", label: "Japan" },
      { value: "gb", label: "United Kingdom" },
    ];
    expect(getFilterOptions(sources, "country")).toEqual(countries);
    expect(getFilterOptions(sources, "country", "jp")).toEqual(countries);
    expect(getFilterOptions(sources, "country", "zz")).toEqual([{ value: "zz", label: "zz (no sources)" }, ...countries]);
    expect(getFilterOptions(sources, "country", "__proto__")[0]).toEqual({ value: "__proto__", label: "__proto__ (no sources)" });
    expect(getFilterOptions(sources, "language", "de")[0]).toEqual({ value: "de", label: "German (no sources)" });
  });

  it("lists a publisher once, and keeps publishers that share an id", () => {
    const listed = getSources([
      feed("Daily", "in", "en", "general", "dt"),
      { ...feed("Daily", "in", "en", "general", "dt"), url: "https://example.com/second-feed.xml" },
      feed("Daily", "in", "en", "sports", "dt"),
      feed("Dispatch", "au", "en", "general", "dt"),
    ]);
    expect(listed.map((source) => [source.name, source.category])).toEqual([["Daily", "general"], ["Daily", "sports"], ["Dispatch", "general"]]);
  });

  it("has a name for every code of the configured feeds", () => {
    const configured = getSources(ALL_RSS_FEEDS);
    for (const name of SOURCE_FILTERS) {
      for (const code of new Set(configured.map((source) => source[name]))) {
        expect([code, getLabel(name, code)]).not.toEqual([code, code]);
      }
    }
  });
});
