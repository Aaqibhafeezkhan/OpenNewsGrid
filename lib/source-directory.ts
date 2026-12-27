import { NewsSource, RSSFeed } from "@/types";
import { CATEGORIES, COUNTRIES, LANGUAGES } from "./constants";

export const SOURCE_FILTERS = ["country", "language", "category"] as const;
export type SourceFilterName = (typeof SOURCE_FILTERS)[number];
export type SourceFilters = Partial<Record<SourceFilterName, string>>;

export interface FilterOption {
  value: string;
  label: string;
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });

/** The name of a code, or undefined for a code that has none. */
function getName(filter: SourceFilterName, code: string): string | undefined {
  if (filter === "category") return CATEGORIES.find((category) => category.id === code)?.name;
  if (filter === "language") return LANGUAGES.find((language) => language.code === code)?.name;
  const country = COUNTRIES.find((candidate) => candidate.code === code);
  if (country) return country.name;
  // COUNTRIES does not have every country of the feeds. ZZ is the code for an unknown region.
  return /^[a-z]{2}$/.test(code) && code !== "zz" ? regionNames.of(code.toUpperCase()) : undefined;
}

export function getLabel(filter: SourceFilterName, code: string): string {
  return getName(filter, code) ?? code;
}

/**
 * The publishers of the feeds, by name. A publisher with several feeds is listed once for each
 * different country, language and category. Different publishers can share an id, so ids do not
 * tell them apart.
 */
export function getSources(feeds: readonly RSSFeed[]): NewsSource[] {
  const sources = new Map<string, NewsSource>();
  for (const { source } of feeds) {
    const key = JSON.stringify([source.name, source.url, source.country, source.language, source.category]);
    if (!sources.has(key)) sources.set(key, source);
  }
  return [...sources.values()].sort((a, b) => a.name.localeCompare(b.name, "en"));
}

/** Reads the filters from a query string. Of a repeated parameter, the first one counts. */
export function parseSourceFilters(params: Record<string, string | string[] | undefined>): SourceFilters {
  const filters: SourceFilters = {};
  for (const name of SOURCE_FILTERS) {
    const value = [params[name]].flat()[0]?.trim().toLowerCase();
    if (value) filters[name] = value;
  }
  return filters;
}

/** The sources that match every filter. A code that no source has matches nothing. */
export function filterSources(sources: readonly NewsSource[], filters: SourceFilters): NewsSource[] {
  return sources.filter((source) => SOURCE_FILTERS.every((name) => !filters[name] || source[name] === filters[name]));
}

/**
 * The choices for one filter: the codes that the sources have. A selected code that is not one of
 * them is added, so that the form shows the filter that is in effect.
 */
export function getFilterOptions(sources: readonly NewsSource[], name: SourceFilterName, selected?: string): FilterOption[] {
  const options = [...new Set(sources.map((source) => source[name]))]
    .map((value) => ({ value, label: getLabel(name, value) }))
    .sort((a, b) => a.label.localeCompare(b.label, "en"));
  if (selected && !options.some((option) => option.value === selected)) {
    options.unshift({ value: selected, label: `${getLabel(name, selected)} (no sources)` });
  }
  return options;
}
