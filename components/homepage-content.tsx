"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BreakingNews } from "@/components/breaking-news";
import { NewsGrid } from "@/components/news-grid";
import { ResilientImage } from "@/components/resilient-image";
import {
  filterReadStories,
  READ_STORIES_CHANGED_EVENT,
  readHideReadPreference,
  readReadStoryState,
  writeHideReadPreference,
  type ReadStoryState,
} from "@/lib/read-stories";
import { getArticleHref, getSourceFavicon } from "@/lib/url-utils";
import type { AggregatedStory } from "@/types";
import { ExternalLink, Globe, TrendingUp } from "lucide-react";

function SidebarStory({ article }: { article: AggregatedStory["primaryArticle"] }) {
  const href = getArticleHref(article);
  if (!href) return null;
  const favicon = getSourceFavicon(article.source.url);

  return (
    <Link href={href} className="group flex gap-3">
      <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md">
        <ResilientImage src={article.imageUrl} alt={article.title} fallbackLabel={`Image unavailable for ${article.title}`} fill className="object-cover" sizes="80px" />
      </div>
      <div className="min-w-0">
        <h4 className="line-clamp-2 text-sm font-medium text-gray-900 transition-colors group-hover:text-primary dark:text-white">
          {article.title}
        </h4>
        <div className="mt-1 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          {favicon ? <img src={favicon} alt="" width={14} height={14} className="h-3.5 w-3.5 rounded-sm" loading="lazy" /> : null}
          <span className="truncate">{article.source.name}</span>
        </div>
      </div>
    </Link>
  );
}

export function HomepageContent({ stories }: { stories: AggregatedStory[] }) {
  const [readState, setReadState] = useState<ReadStoryState>({});
  const [hideRead, setHideRead] = useState(false);
  const [preferenceError, setPreferenceError] = useState(false);

  useEffect(() => {
    const syncLocalState = () => {
      setReadState(readReadStoryState());
      setHideRead(readHideReadPreference());
    };
    syncLocalState();
    window.addEventListener(READ_STORIES_CHANGED_EVENT, syncLocalState);
    window.addEventListener("storage", syncLocalState);
    return () => {
      window.removeEventListener(READ_STORIES_CHANGED_EVENT, syncLocalState);
      window.removeEventListener("storage", syncLocalState);
    };
  }, []);

  const visibleStories = useMemo(
    () => hideRead ? filterReadStories(stories, readState) : stories,
    [hideRead, readState, stories],
  );
  const featuredStory = visibleStories[0];
  const mainGridStories = visibleStories.slice(1, 7);
  const worldNews = visibleStories.filter((story) => story.category === "world").slice(0, 5).map((story) => story.primaryArticle);
  const techNews = visibleStories.filter((story) => story.category === "technology").slice(0, 4).map((story) => story.primaryArticle);
  const businessNews = visibleStories.filter((story) => story.category === "business").slice(0, 4).map((story) => story.primaryArticle);
  const breakingNews = visibleStories
    .filter((story) => {
      const publishedAt = new Date(story.publishedAt).getTime();
      const age = Date.now() - publishedAt;
      return Number.isFinite(publishedAt) && age >= 0 && age <= 24 * 60 * 60 * 1000;
    })
    .slice(0, 8)
    .map((story) => story.primaryArticle);
  const keywords = featuredStory?.keywords?.slice(0, 8) || [];
  const readCount = Object.keys(readState).length;

  const handleHideReadChange = (checked: boolean) => {
    setHideRead(checked);
    setPreferenceError(!writeHideReadPreference(checked));
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <BreakingNews articles={breakingNews} />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {featuredStory && (
          <section className="mb-12">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-accent" />
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Top Story</h2>
            </div>
            <NewsGrid stories={[featuredStory]} variant="default" columns={1} showFeatured />
          </section>
        )}

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <section className="mb-12">
              <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Globe className="h-5 w-5 text-primary" />
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">Latest Headlines</h2>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={hideRead}
                      onChange={(event) => handleHideReadChange(event.target.checked)}
                      aria-label="Hide stories I've read"
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    Hide stories I've read
                  </label>
                  <Link href="/general" className="text-sm font-medium text-primary hover:text-primary-dark">View All →</Link>
                </div>
              </div>
              {preferenceError ? (
                <p role="status" className="mb-3 text-xs text-amber-700 dark:text-amber-300">
                  This preference applies until you close the page because browser storage is unavailable.
                </p>
              ) : null}
              {hideRead && visibleStories.length === 0 ? (
                <p className="rounded-lg bg-white p-6 text-sm text-gray-600 shadow dark:bg-gray-800 dark:text-gray-300">
                  You've reached the end of the unread headlines. All currently available latest stories are marked as read.
                </p>
              ) : (
                <NewsGrid stories={mainGridStories} variant="default" columns={2} showFeatured={false} />
              )}
              {readCount > 0 ? (
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400" aria-live="polite">
                  {readCount} read stor{readCount === 1 ? "y" : "ies"} saved on this device.
                </p>
              ) : null}
            </section>

            {worldNews.length > 0 && (
              <section className="mb-12">
                <div className="mb-6 flex items-center justify-between">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">World News</h2>
                  <Link href="/world" className="text-sm font-medium text-primary hover:text-primary-dark">More World →</Link>
                </div>
                <NewsGrid articles={worldNews} variant="horizontal" columns={1} showFeatured={false} />
              </section>
            )}
          </div>

          <aside className="space-y-8">
            {keywords.length > 0 && (
              <div className="rounded-xl bg-white p-6 shadow dark:bg-gray-800">
                <h3 className="mb-4 font-bold text-gray-900 dark:text-white">Trending Topics</h3>
                <div className="flex flex-wrap gap-2">
                  {keywords.map((keyword) => (
                    <Link key={keyword} href={`/search?q=${encodeURIComponent(keyword)}`} className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700 hover:bg-primary hover:text-white dark:bg-gray-700 dark:text-gray-300">
                      #{keyword}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {techNews.length > 0 && (
              <section className="rounded-xl bg-white p-6 shadow dark:bg-gray-800">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-bold text-gray-900 dark:text-white">Technology</h3>
                  <Link href="/technology" className="text-sm text-primary">More →</Link>
                </div>
                <div className="space-y-4">{techNews.map((article) => <SidebarStory key={article.id} article={article} />)}</div>
              </section>
            )}

            {businessNews.length > 0 && (
              <section className="rounded-xl bg-white p-6 shadow dark:bg-gray-800">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-bold text-gray-900 dark:text-white">Business</h3>
                  <Link href="/business" className="text-sm text-primary">More →</Link>
                </div>
                <div className="space-y-4">{businessNews.map((article) => <SidebarStory key={article.id} article={article} />)}</div>
              </section>
            )}

            <div className="rounded-xl bg-primary p-6 text-white shadow">
              <h3 className="mb-2 text-lg font-bold">OpenNewsGrid</h3>
              <p className="mb-4 text-sm text-white/80">Live stories collected directly from publisher feeds.</p>
              <Link href="/search" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-primary hover:bg-gray-100">
                Explore News <ExternalLink className="h-4 w-4" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
