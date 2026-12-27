import { NewsFilters } from "@/types";
import { CATEGORIES, COUNTRIES, LANGUAGES } from "./constants";

/** The countries and languages the search page offers. */
export const SEARCH_COUNTRIES = COUNTRIES.slice(0, 20);
export const SEARCH_LANGUAGES = LANGUAGES.slice(0, 15);

export type SearchFilters = Pick<NewsFilters, "category" | "country" | "language">;

const oneOf = (value: string | null, supported: string[]) =>
  value !== null && supported.includes(value) ? value : undefined;

/** Reads the filters from URL parameters, without the values the page does not offer. */
export function parseSearchFilters(params: Pick<URLSearchParams, "get">): SearchFilters {
  return {
    category: oneOf(params.get("category"), CATEGORIES.map(({ id }) => id)),
    country: oneOf(params.get("country"), SEARCH_COUNTRIES.map(({ code }) => code)),
    language: oneOf(params.get("language"), SEARCH_LANGUAGES.map(({ code }) => code)),
  };
}
