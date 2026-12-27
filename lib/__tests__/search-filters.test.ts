import { expect, it } from "@jest/globals";
import { parseSearchFilters } from "../search-filters";

const parse = (search: string) => parseSearchFilters(new URLSearchParams(search));

it("reads the filters the search page offers", () => {
  expect(parse("category=technology&country=gb&language=es"))
    .toEqual({ category: "technology", country: "gb", language: "es" });
});

it("ignores missing, empty and unsupported values", () => {
  const none = { category: undefined, country: undefined, language: undefined };
  expect(parse("q=climate")).toEqual(none);
  expect(parse("category=&country=GB&language=xx")).toEqual(none);
});
