export type SearchViewState = "idle" | "loading" | "error" | "empty" | "results";

export interface SearchViewInput {
  hasQuery: boolean;
  isLoading: boolean;
  hasError: boolean;
  resultCount: number;
}

export function getSearchViewState(input: SearchViewInput): SearchViewState {
  if (!input.hasQuery) return "idle";
  if (input.isLoading) return "loading";
  if (input.hasError) return "error";
  return input.resultCount === 0 ? "empty" : "results";
}

export function isLatestSearch(requestId: number, latestRequestId: number): boolean {
  return requestId === latestRequestId;
}
