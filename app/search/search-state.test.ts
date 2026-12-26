import { getSearchViewState, isLatestSearch } from "./search-state";

describe("search view state", () => {
  it.each([
    [{ hasQuery: false, isLoading: false, hasError: false, resultCount: 0 }, "idle"],
    [{ hasQuery: true, isLoading: true, hasError: false, resultCount: 0 }, "loading"],
    [{ hasQuery: true, isLoading: false, hasError: true, resultCount: 0 }, "error"],
    [{ hasQuery: true, isLoading: false, hasError: false, resultCount: 0 }, "empty"],
    [{ hasQuery: true, isLoading: false, hasError: false, resultCount: 2 }, "results"],
    [{ hasQuery: true, isLoading: true, hasError: true, resultCount: 2 }, "loading"],
  ])("selects the expected state", (input, expected) => {
    expect(getSearchViewState(input)).toBe(expected);
  });
});

describe("latest search guard", () => {
  it("accepts only the newest request identity", () => {
    expect(isLatestSearch(3, 3)).toBe(true);
    expect(isLatestSearch(2, 3)).toBe(false);
  });
});
