"use client";

import { useEffect, useRef, useState } from "react";
import { NewsCard } from "./news-card";
import { NewsCardSkeleton } from "./skeletons";
import { NewsArticle, AggregatedStory } from "@/types";
import { Loader2 } from "lucide-react";
import { isValidHttpUrl } from "@/lib/url-utils";

interface NewsGridProps {
  articles?: NewsArticle[];
  stories?: AggregatedStory[];
  isLoading?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void | Promise<void | number>;
  announceResults?: boolean;
  variant?: "default" | "compact" | "horizontal";
  columns?: 1 | 2 | 3 | 4;
  showFeatured?: boolean;
}

function isRenderableArticle(article: NewsArticle): boolean {
  return !article.id.startsWith("mock-") && isValidHttpUrl(article.url);
}

function isRenderableStory(story: AggregatedStory): boolean {
  return isRenderableArticle(story.primaryArticle);
}

export function NewsGrid({
  articles,
  stories,
  isLoading = false,
  hasMore = false,
  onLoadMore,
  variant = "default",
  columns = 3,
  showFeatured = true,
  announceResults = false,
}: NewsGridProps) {
  const [loadMoreState, setLoadMoreState] = useState<"idle" | "loading" | "error">("idle");
  const [announcement, setAnnouncement] = useState("");
  const [focusTarget, setFocusTarget] = useState<"button" | "status" | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const announcedCountRef = useRef<number | null>(null);
  const loadingMore = loadMoreState === "loading";

  const items = stories
    ? stories.filter(isRenderableStory)
    : (articles || []).filter(isRenderableArticle).map(
        (a) =>
          ({
            id: a.id,
            headline: a.title,
            summary: a.description,
            imageUrl: a.imageUrl,
            sources: [a.source],
            primaryArticle: a,
            relatedArticles: [],
            category: a.category,
            countries: [a.country],
            languages: [a.language],
            publishedAt: a.publishedAt,
            keywords: a.keywords || [],
            readTime: 3,
          }) as AggregatedStory,
      );

  useEffect(() => {
    if (!announceResults) return;
    if (isLoading) {
      announcedCountRef.current = null;
      setAnnouncement("Loading results.");
      return;
    }
    if (announcedCountRef.current === items.length) return;
    announcedCountRef.current = items.length;
    setAnnouncement(
      items.length === 0
        ? "No results available."
        : `${items.length} result${items.length === 1 ? "" : "s"} available.`,
    );
  }, [announceResults, isLoading, items.length]);

  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget === "button") buttonRef.current?.focus();
    else statusRef.current?.focus();
    setFocusTarget(null);
  }, [focusTarget, loadMoreState, hasMore]);

  const handleLoadMore = async () => {
    if (!onLoadMore || loadingMore) return;
    const previousCount = items.length;
    setLoadMoreState("loading");
    try {
      const added = await onLoadMore();
      setLoadMoreState("idle");
      if (typeof added === "number") {
        const total = previousCount + added;
        announcedCountRef.current = total;
        setAnnouncement(
          added === 0
            ? `No additional results loaded. ${total} result${total === 1 ? "" : "s"} available.`
            : `More results loaded. ${total} result${total === 1 ? "" : "s"} available.`,
        );
      } else {
        setAnnouncement("More results loaded.");
      }
      setFocusTarget("status");
    } catch {
      setLoadMoreState("error");
      setFocusTarget("button");
    }
  };

  const status = (announceResults || onLoadMore) ? (
    <p
      ref={statusRef}
      tabIndex={-1}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {announcement}
    </p>
  ) : null;

  const getGridClasses = () => {
    switch (columns) {
      case 1:
        return "grid-cols-1";
      case 2:
        return "grid-cols-1 md:grid-cols-2";
      case 3:
        return "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";
      case 4:
        return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
      default:
        return "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";
    }
  };

  if (isLoading) {
    return (
      <div aria-busy="true">
        {status}
        <div className={`grid ${getGridClasses()} gap-6`}>
          {Array.from({ length: 6 }).map((_, i) => (
            <NewsCardSkeleton key={i} variant={variant} />
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-16">
        {status}
        <p className="text-gray-500 dark:text-gray-400 text-lg">
          No live news articles are available right now.
        </p>
        <p className="text-gray-400 dark:text-gray-500 text-sm mt-2">
          Please try again in a moment.
        </p>
      </div>
    );
  }

  const featuredItem = showFeatured ? items[0] : null;
  const gridItems = showFeatured ? items.slice(1) : items;

  return (
    <div className="space-y-8">
      {status}
      {featuredItem && (
        <div className="mb-8">
          <NewsCard story={featuredItem} variant="featured" />
        </div>
      )}

      {variant === "horizontal" ? (
        <div className="space-y-4">
          {gridItems.map((item) => (
            <NewsCard key={item.id} story={item} variant="horizontal" />
          ))}
        </div>
      ) : variant === "compact" ? (
        <div className="space-y-2">
          {gridItems.map((item) => (
            <NewsCard key={item.id} story={item} variant="compact" />
          ))}
        </div>
      ) : (
        <div className={`grid ${getGridClasses()} gap-6`}>
          {gridItems.map((item) => (
            <NewsCard key={item.id} story={item} variant="default" />
          ))}
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className="flex flex-col items-center gap-2 pt-8">
          {loadMoreState === "error" && (
            <p role="alert" className="text-sm text-gray-600 dark:text-gray-400">
              Could not load more news. Please try again.
            </p>
          )}
          <button
            ref={buttonRef}
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-lg font-medium hover:bg-primary-dark transition-colors disabled:opacity-50"
          >
            {loadingMore ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </>
            ) : (
              "Load More News"
            )}
          </button>
        </div>
      )}
    </div>
  );
}
