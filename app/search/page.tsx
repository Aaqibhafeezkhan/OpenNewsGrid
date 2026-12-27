"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { NewsGrid } from "@/components/news-grid";
import { SkipLink } from "@/components/skip-link";
import { NewsCardSkeleton } from "@/components/skeletons";
import { searchNews } from "@/lib/news-aggregator";
import { NewsArticle } from "@/types";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { CATEGORIES, COUNTRIES, LANGUAGES } from "@/lib/constants";
import { dateRangeFilters, isReversedRange, parseDateParam } from "@/lib/date-range";
import { parseSearchFilters, SEARCH_COUNTRIES, SEARCH_LANGUAGES, SearchFilters } from "@/lib/search-filters";
import { getSearchViewState, isLatestSearch } from "./search-state";

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialSort = searchParams.get("sort") === "relevance" ? "relevance" : "latest";
  const initialFilters = parseSearchFilters(searchParams);

  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [sortBy, setSortBy] = useState<"latest" | "relevance">(initialSort);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);
  // The URL holds the dates to search with, and this state what is in the two fields.
  const from = parseDateParam(searchParams.get("from"));
  const to = parseDateParam(searchParams.get("to"));
  const reversedDates = isReversedRange(from, to);
  const [dateFields, setDateFields] = useState({ from, to });
  const [showFilters, setShowFilters] = useState(
    Boolean(from || to || Object.values(initialFilters).some(Boolean)),
  );
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [searchError, setSearchError] = useState(false);
  const latestSearch = useRef(0);
  const activeSearch = useRef<AbortController | null>(null);
  // The last search from page 1, so that a search is not repeated when its own URL arrives.
  const shownSearch = useRef("");

  const searchKey = (searchQuery: string, searchFilters: SearchFilters, searchSort: string) =>
    JSON.stringify([searchQuery, searchFilters.category, searchFilters.country, searchFilters.language, searchSort, from, to]);
  const urlSearch = searchKey(initialQuery, initialFilters, initialSort);

  useEffect(() => () => {
    shownSearch.current = "";
    latestSearch.current += 1;
    activeSearch.current?.abort();
  }, []);

  useEffect(() => {
    if (urlSearch === shownSearch.current) return;
    // Follow the URL, for example after Back, but leave a date alone that is still being typed.
    setDateFields((fields) => ({
      from: parseDateParam(fields.from) === from ? fields.from : from,
      to: parseDateParam(fields.to) === to ? fields.to : to,
    }));
    setSubmittedQuery(initialQuery);
    setQuery(initialQuery);
    setFilters(initialFilters);
    setSortBy(initialSort);
    setArticles([]);
    setHasMore(false);
    setPage(1);
    if (initialQuery) {
      performSearch(initialQuery, 1, initialFilters, initialSort);
    } else {
      setIsLoading(false);
    }
  }, [urlSearch]);

  const performSearch = async (
    searchQuery: string,
    pageNum: number,
    searchFilters: SearchFilters = filters,
    searchSort: "latest" | "relevance" = sortBy,
  ) => {
    // A newer search replaces this one, so its results must not arrive on top of the newer ones.
    const search = pageNum === 1 ? ++latestSearch.current : latestSearch.current;
    if (pageNum === 1) {
      shownSearch.current = searchKey(searchQuery, searchFilters, searchSort);
      activeSearch.current?.abort();
      activeSearch.current = new AbortController();
    }
    const signal = activeSearch.current?.signal;
    if (reversedDates) {
      setIsLoading(false);
      return 0;
    }
    if (pageNum === 1) {
      setIsLoading(true);
      setSearchError(false);
      setArticles([]);
      setHasMore(false);
      setPage(1);
    }
    try {
      const results = await searchNews(
        searchQuery,
        {
          ...searchFilters,
          ...dateRangeFilters(from, to),
          sortBy: searchSort === "relevance" ? "relevance" : "publishedAt",
        },
        pageNum,
        20,
        signal,
      );
      if (!isLatestSearch(search, latestSearch.current)) return 0;
      if (pageNum === 1) {
        setArticles(results);
      } else {
        setArticles((prev) => [...prev, ...results]);
      }
      setHasMore(results.length === 20);
      setPage(pageNum);
      return results.length;
    } catch (error) {
      if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) return 0;
      if (!isLatestSearch(search, latestSearch.current)) return 0;
      console.error("Search error:", error);
      if (pageNum > 1) throw error;
      setSearchError(true);
      return 0;
    } finally {
      if (pageNum === 1 && isLatestSearch(search, latestSearch.current)) setIsLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedQuery = query.trim();
    if (trimmedQuery) {
      setSubmittedQuery(trimmedQuery);
      performSearch(trimmedQuery, 1, filters, sortBy);
      const url = new URL(window.location.href);
      url.searchParams.set("q", trimmedQuery);
      url.searchParams.set("sort", sortBy);
      window.history.pushState({}, "", url);
    }
  };

  const handleLoadMore = () => {
    return performSearch(submittedQuery, page + 1, filters, sortBy);
  };

  const updateFilter = (key: keyof SearchFilters, value: string | undefined) => {
    const newFilters = { ...filters, [key]: value || undefined };
    setFilters(newFilters);
    if (submittedQuery) {
      performSearch(submittedQuery, 1, newFilters, sortBy);
    }

    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.pushState({}, "", url);
  };

  const updateDate = (key: "from" | "to", value: string) => {
    setDateFields({ ...dateFields, [key]: value });

    // The search follows the URL. Replace the history entry, because one date can take several changes to type.
    const url = new URL(window.location.href);
    const date = parseDateParam(value);
    if (date) url.searchParams.set(key, date);
    else url.searchParams.delete(key);
    window.history.replaceState({}, "", url);
  };

  const searchView = getSearchViewState({
    hasQuery: Boolean(submittedQuery.trim()),
    isLoading: isLoading && page === 1,
    hasError: searchError,
    resultCount: articles.length,
  });

  const handleSortChange = (nextSort: "latest" | "relevance") => {
    setSortBy(nextSort);
    setPage(1);
    if (submittedQuery.trim()) performSearch(submittedQuery.trim(), 1, filters, nextSort);

    const url = new URL(window.location.href);
    url.searchParams.set("sort", nextSort);
    window.history.pushState({}, "", url);
  };

  return (
    <div className="relative min-h-screen bg-gray-50 dark:bg-gray-900">
      <SkipLink href="#search-results" className="focus:absolute">
        Skip to search results
      </SkipLink>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        {/* Search Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">
            Search News
          </h1>

          {/* Search Form */}
          <form onSubmit={handleSearch} className="flex gap-2 mb-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search for news, topics, or sources..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              aria-label="Toggle search filters"
              aria-expanded={showFilters}
              aria-controls="search-filters"
              className={`px-4 py-3 rounded-lg border font-medium transition-colors ${
                showFilters
                  ? "bg-primary text-white border-primary"
                  : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
              }`}
            >
              <SlidersHorizontal className="h-5 w-5" />
            </button>
            <button
              type="submit"
              className="px-6 py-3 bg-primary text-white rounded-lg font-medium hover:bg-primary-dark transition-colors"
            >
              Search
            </button>
          </form>

          {/* Filters */}
          {showFilters && (
            <div id="search-filters" className="bg-white dark:bg-gray-800 rounded-lg p-4 shadow mb-4">
              <div className="grid md:grid-cols-3 gap-4">
                {/* Category Filter */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Category
                  </label>
                  <select
                    value={filters.category || ""}
                    onChange={(e) =>
                      updateFilter("category", e.target.value || undefined)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="">All Categories</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Country Filter */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Country
                  </label>
                  <select
                    value={filters.country || ""}
                    onChange={(e) =>
                      updateFilter("country", e.target.value || undefined)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="">All Countries</option>
                    {SEARCH_COUNTRIES.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.flag} {country.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Language Filter */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Language
                  </label>
                  <select
                    value={filters.language || ""}
                    onChange={(e) =>
                      updateFilter("language", e.target.value || undefined)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  >
                    <option value="">All Languages</option>
                    {SEARCH_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date Range Filter */}
                {([["from", "From date"], ["to", "To date"]] as const).map(([key, label]) => (
                  <div key={key}>
                    <label
                      htmlFor={`search-${key}`}
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                    >
                      {label}
                    </label>
                    <input
                      id={`search-${key}`}
                      type="date"
                      max="9999-12-31"
                      value={dateFields[key]}
                      onChange={(e) => updateDate(key, e.target.value)}
                      aria-invalid={reversedDates}
                      aria-describedby={reversedDates ? "search-dates-error" : undefined}
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>
              {reversedDates && (
                <p id="search-dates-error" role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                  The from date must not be after the to date. Change one of them to see results.
                </p>
              )}

              {/* Active Filters */}
              {(filters.category || filters.country || filters.language) && (
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <span className="text-sm text-gray-500 dark:text-gray-400">
                    Active filters:
                  </span>
                  {filters.category && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                      {CATEGORIES.find((c) => c.id === filters.category)?.name}
                      <button
                        type="button"
                        aria-label="Remove category filter"
                        onClick={() => updateFilter("category", undefined)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  {filters.country && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                      {COUNTRIES.find((c) => c.code === filters.country)?.flag}{" "}
                      {COUNTRIES.find((c) => c.code === filters.country)?.name}
                      <button
                        type="button"
                        aria-label="Remove country filter"
                        onClick={() => updateFilter("country", undefined)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  {filters.language && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                      {LANGUAGES.find((lang) => lang.code === filters.language)?.name ??
                        filters.language}
                      <button
                        type="button"
                        aria-label="Remove language filter"
                        onClick={() => updateFilter("language", undefined)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Results */}
        <section
          id="search-results"
          tabIndex={-1}
          aria-label="Search results"
          aria-busy={isLoading && page === 1}
          className="focus:outline-none"
        >
        {reversedDates ? null : searchView === "idle" ? (
          <div className="text-center py-16">
            <Search className="h-12 w-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <p className="text-gray-500 dark:text-gray-400 text-lg">
              Enter a search term to find news articles
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                {searchView === "loading"
                  ? "Searching..."
                  : `${articles.length} results for "${submittedQuery}"`}
              </h2>
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                Sort by
                <select
                  aria-label="Sort search results"
                  value={sortBy}
                  onChange={(event) => handleSortChange(event.target.value as "latest" | "relevance")}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                >
                  <option value="latest">Latest</option>
                  <option value="relevance">Relevance</option>
                </select>
              </label>
            </div>
            {searchView === "error" && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 p-6 text-center">
                <p className="text-sm text-gray-700 dark:text-gray-300">
                  Search for "{submittedQuery}" could not be completed.
                </p>
                <button
                  type="button"
                  onClick={() => performSearch(submittedQuery.trim(), 1, filters, sortBy)}
                  className="mt-3 rounded-lg bg-primary px-4 py-2 text-white font-medium hover:bg-primary-dark"
                >
                  Retry search
                </button>
              </div>
            )}
            {searchView === "empty" && (
              <div role="status" className="rounded-lg bg-white dark:bg-gray-800 p-8 text-center">
                <Search className="h-10 w-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
                <p className="text-lg font-medium text-gray-800 dark:text-white">
                  No stories match "{submittedQuery}".
                </p>
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                  Try another search term or remove one of the active filters.
                </p>
              </div>
            )}
            {(searchView === "loading" || searchView === "results") && (
              <NewsGrid
                articles={articles}
                isLoading={searchView === "loading"}
                hasMore={hasMore}
                onLoadMore={handleLoadMore}
                announceResults
                variant="default"
                columns={3}
                showFeatured={false}
              />
            )}
          </>
        )}
        </section>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="h-8 w-48 skeleton rounded mb-4" />
            <div className="h-12 w-full skeleton rounded mb-8" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <NewsCardSkeleton key={i} />
              ))}
            </div>
          </div>
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
