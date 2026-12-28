import { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink, Rss } from "lucide-react";
import { ALL_RSS_FEEDS } from "@/lib/rss-aggregator";
import { OPML_FILENAME } from "@/lib/opml";
import {
  SOURCE_FILTERS,
  filterSources,
  getFilterOptions,
  getLabel,
  getSources,
  parseSourceFilters,
} from "@/lib/source-directory";

export const metadata: Metadata = {
  title: "News Sources - Global News Daily",
  description: "Browse the configured RSS news sources by country, language, and category.",
};

const FILTER_LABELS = {
  country: { label: "Country", all: "All Countries" },
  language: { label: "Language", all: "All Languages" },
  category: { label: "Category", all: "All Categories" },
};

const sources = getSources(ALL_RSS_FEEDS);

interface SourcesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SourcesPage({ searchParams }: SourcesPageProps) {
  const filters = parseSourceFilters(await searchParams);
  const matches = filterSources(sources, filters);
  const isFiltered = SOURCE_FILTERS.some((name) => filters[name]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="bg-gradient-to-r from-primary to-primary-dark text-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 mb-4">
            <Rss className="h-8 w-8" />
            <span className="text-white/80 text-lg">Browse</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-serif font-bold mb-4">News Sources</h1>
          <p className="text-xl text-white/80 max-w-2xl">
            The publishers whose RSS feeds are configured here. The list does not show whether a feed is working right now.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        {/* The key resets the selects to the filters of the new URL after a client-side navigation. */}
        <form
          key={JSON.stringify(filters)}
          action="/sources"
          aria-label="Filter sources"
          className="bg-white dark:bg-gray-800 rounded-lg p-4 shadow mb-8"
        >
          <div className="grid gap-4 md:grid-cols-4 md:items-end">
            {SOURCE_FILTERS.map((name) => (
              <div key={name}>
                <label
                  htmlFor={`source-${name}`}
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  {FILTER_LABELS[name].label}
                </label>
                <select
                  id={`source-${name}`}
                  name={name}
                  defaultValue={filters[name] ?? ""}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="">{FILTER_LABELS[name].all}</option>
                  {getFilterOptions(sources, name, filters[name]).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <div className="flex items-center gap-4">
              <button
                type="submit"
                className="px-6 py-2 bg-primary text-white rounded-lg font-medium hover:bg-primary-dark transition-colors"
              >
                Apply
              </button>
              {isFiltered && (
                <Link href="/sources" className="text-sm text-primary dark:text-white hover:underline">
                  Clear filters
                </Link>
              )}
            </div>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
            {matches.length} {matches.length === 1 ? "source" : "sources"}
          </h2>
          <a
            href="/api/sources/opml"
            download={OPML_FILENAME}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg font-medium hover:bg-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            Download OPML
            <span className="sr-only"> file of all configured sources for use in a feed reader</span>
          </a>
        </div>
        {matches.length === 0 ? (
          <p className="text-gray-600 dark:text-gray-300">
            No configured source matches these filters. Change one of them, or clear them to see every source.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((source) => (
              <li
                key={[source.name, source.url, source.country, source.language, source.category].join("|")}
                className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow"
              >
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 font-semibold text-gray-900 dark:text-white hover:underline"
                >
                  {source.name}
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {SOURCE_FILTERS.map((name) => getLabel(name, source[name])).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
