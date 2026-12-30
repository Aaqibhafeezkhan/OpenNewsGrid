"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ResilientImage } from "@/components/resilient-image";
import { Check, Clock, Copy, ExternalLink, Globe2 } from "lucide-react";
import { isArticleRead, readReadStoryState, READ_STORIES_CHANGED_EVENT, setArticleRead, type ReadStoryState } from "@/lib/read-stories";
import { NewsArticle, AggregatedStory } from "@/types";
import { formatTimeAgo, estimateReadTime, truncateText, getFlagEmoji } from "@/lib/utils";
import { getArticleHref, getSourceFavicon, isValidHttpUrl } from "@/lib/url-utils";
import { copyTextToClipboard, type CopyOutcome } from "@/lib/clipboard";

interface NewsCardProps {
  article?: NewsArticle;
  story?: AggregatedStory;
  variant?: "default" | "featured" | "compact" | "horizontal";
}

export function NewsCard({ article, story, variant = "default" }: NewsCardProps) {
  const [copyOutcome, setCopyOutcome] = useState<CopyOutcome | "idle">("idle");
  const [readState, setReadState] = useState<ReadStoryState>({});
  const [readSaveError, setReadSaveError] = useState(false);

  useEffect(() => {
    if (copyOutcome === "idle") return;
    const timer = setTimeout(() => setCopyOutcome("idle"), 2500);
    return () => clearTimeout(timer);
  }, [copyOutcome]);

  useEffect(() => {
    const syncReadState = () => setReadState(readReadStoryState());
    syncReadState();
    window.addEventListener(READ_STORIES_CHANGED_EVENT, syncReadState);
    window.addEventListener("storage", syncReadState);
    return () => {
      window.removeEventListener(READ_STORIES_CHANGED_EVENT, syncReadState);
      window.removeEventListener("storage", syncReadState);
    };
  }, []);

  const data = story || (article
    ? ({
        id: article.id,
        headline: article.title,
        summary: article.description,
        imageUrl: article.imageUrl,
        sources: [article.source],
        primaryArticle: article,
        relatedArticles: [],
        category: article.category,
        countries: [article.country],
        languages: [article.language],
        publishedAt: article.publishedAt,
        keywords: article.keywords || [],
        readTime: estimateReadTime(article.description),
      } as AggregatedStory)
    : null);

  if (!data) return null;

  const readTime = data.readTime || estimateReadTime(data.summary);
  const hasMultipleSources = data.sources.length > 1;
  const source = data.primaryArticle.source;
  const sourceLabel = hasMultipleSources ? `${data.sources.length} sources` : source.name;
  const articleHref = getArticleHref(data.primaryArticle);
  const canonicalUrl = isValidHttpUrl(data.primaryArticle.url)
    ? data.primaryArticle.url
    : null;
  const markedRead = canonicalUrl ? isArticleRead(canonicalUrl, readState) : false;
  const favicon = getSourceFavicon(source.url);
  const content = (children: React.ReactNode) =>
    articleHref ? <Link href={articleHref} aria-label={`Read article: ${data.headline}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{children}</Link> : <div>{children}</div>;

  const handleCopy = async () => {
    if (!canonicalUrl) return;
    setCopyOutcome(await copyTextToClipboard(canonicalUrl));
  };

  const copyMessage =
    copyOutcome === "copied"
      ? "Copied"
      : copyOutcome === "failed"
        ? "Copy failed"
        : copyOutcome === "unavailable"
          ? "Copy unavailable"
          : "";

  const handleToggleRead = () => {
    if (!canonicalUrl) return;
    const next = setArticleRead(canonicalUrl, !markedRead);
    if (!next) {
      setReadSaveError(true);
      return;
    }
    setReadState(next);
    setReadSaveError(false);
  };

  const readButton = canonicalUrl ? (
    <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1">
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          handleToggleRead();
        }}
        aria-label={markedRead ? `Mark as unread: ${data.headline}` : `Mark as read: ${data.headline}`}
        aria-pressed={markedRead}
        title={markedRead ? "Mark as unread" : "Mark as read"}
        className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-gray-700 shadow-sm ring-1 ring-black/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:bg-gray-900/90 dark:text-gray-100"
      >
        {markedRead ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        {markedRead ? "Read" : "Mark read"}
      </button>
      {readSaveError ? (
        <span role="alert" className="rounded bg-red-700 px-2 py-1 text-[10px] text-white">
          Could not save read status
        </span>
      ) : null}
    </div>
  ) : null;

  const copyButton = canonicalUrl ? (
    <div className="absolute right-2 top-2 z-10 flex items-center gap-1">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy link: ${data.headline}`}
        title="Copy link"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/90 text-gray-600 shadow-sm ring-1 ring-black/5 transition-colors hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:bg-gray-900/85 dark:text-gray-200 dark:hover:bg-gray-900"
      >
        {copyOutcome === "copied" ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
      {copyMessage && (
        <span
          role={copyOutcome === "copied" ? "status" : "alert"}
          aria-live={copyOutcome === "copied" ? "polite" : "assertive"}
          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm ${copyOutcome === "copied" ? "bg-green-600" : "bg-red-600"}`}
        >
          {copyMessage}
        </span>
      )}
    </div>
  ) : null;

  const sourceBadge = (
    <div className="flex min-w-0 items-center gap-2">
      {favicon ? (
        <img src={favicon} alt="" width={18} height={18} className="h-[18px] w-[18px] rounded-sm shrink-0" loading="lazy" />
      ) : (
        <Globe2 className="h-4 w-4 shrink-0 text-primary" />
      )}
      <span className="truncate font-medium text-primary">{sourceLabel}</span>
    </div>
  );

  if (variant === "featured") {
    return (
      <article className="group relative overflow-hidden rounded-xl bg-white shadow-lg transition-all duration-300 hover:shadow-2xl dark:bg-gray-800">
        {content(
          <div className="grid gap-0 md:grid-cols-2">
            <div className="relative h-64 min-h-[300px] overflow-hidden md:h-full">
              <ResilientImage src={data.imageUrl} alt={data.headline} fallbackLabel={`Image unavailable for ${data.headline}`} fill className="object-cover transition-transform duration-500 group-hover:scale-105" sizes="(max-width: 768px) 100vw, 50vw" priority />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4">
                <span className="mb-2 inline-block rounded-full bg-accent px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">{data.category}</span>
              </div>
            </div>
            <div className="flex flex-col justify-center p-6 md:p-8">
              <div className="mb-3 flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
                {sourceBadge}
                <span>•</span>
                <span>{formatTimeAgo(data.publishedAt)}</span>
              </div>
              <h2 className="mb-4 font-serif text-2xl font-bold leading-tight text-gray-900 transition-colors group-hover:text-primary dark:text-white md:text-3xl">{data.headline}</h2>
              <p className="mb-4 line-clamp-3 text-base text-gray-600 dark:text-gray-300">{data.summary}</p>
              <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
                <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{readTime} min read</span>
                {hasMultipleSources && <span className="flex items-center gap-1 text-primary"><span className="text-xs">View all perspectives</span><ExternalLink className="h-3 w-3" /></span>}
              </div>
            </div>
          </div>,
        )}
        {copyButton}
        {readButton}
      </article>
    );
  }

  if (variant === "horizontal") {
    return (
      <article className="group relative flex gap-4 overflow-hidden rounded-lg bg-white shadow transition-all duration-300 hover:shadow-lg dark:bg-gray-800">
        {content(
          <div className="flex flex-1 gap-4 p-4">
            <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-lg md:h-28 md:w-40">
              <ResilientImage src={data.imageUrl} alt={data.headline} fill className="object-cover transition-transform duration-300 group-hover:scale-105" sizes="160px" />
            </div>
            <div className="min-w-0 flex-1 pr-8">
              <div className="mb-1 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400"><span className="font-medium text-primary">{data.category}</span><span>•</span>{sourceBadge}</div>
              <h3 className="mb-1 line-clamp-2 font-serif text-base font-semibold text-gray-900 transition-colors group-hover:text-primary dark:text-white">{data.headline}</h3>
              <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400"><span>{formatTimeAgo(data.publishedAt)}</span><span>•</span><span className="flex items-center gap-1"><Clock className="h-3 w-3" />{readTime} min</span></div>
            </div>
          </div>,
        )}
        {copyButton}
        {readButton}
      </article>
    );
  }

  if (variant === "compact") {
    return (
      <article className="group relative">
        {content(
          <div className="flex items-start gap-3 border-b border-gray-100 py-3 last:border-0 dark:border-gray-700">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg"><ResilientImage src={data.imageUrl} alt={data.headline} fill className="object-cover" sizes="64px" /></div>
            <div className="min-w-0 flex-1 pr-8">
              <h4 className="line-clamp-2 text-sm font-medium text-gray-900 transition-colors group-hover:text-primary dark:text-white">{data.headline}</h4>
              <div className="mt-1 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400"><span className="truncate">{sourceLabel}</span><span>•</span><span>{formatTimeAgo(data.publishedAt)}</span></div>
            </div>
          </div>,
        )}
        {copyButton}
        {readButton}
      </article>
    );
  }

  return (
    <article className="news-card group relative overflow-hidden rounded-xl bg-white shadow transition-all duration-300 hover:shadow-xl dark:bg-gray-800">
      {content(
        <>
          <div className="image-zoom relative h-48 overflow-hidden">
            <ResilientImage src={data.imageUrl} alt={data.headline} fill className="object-cover" sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
            <div className="absolute left-3 top-3"><span className="inline-block rounded bg-accent/90 px-2 py-1 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm">{data.category}</span></div>
          </div>
          <div className="p-4">
            <div className="mb-2 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">{sourceBadge}{hasMultipleSources && <span className="inline-flex shrink-0 items-center rounded bg-green-100 px-2 py-0.5 text-xs text-green-700 dark:bg-green-900 dark:text-green-300">+{data.sources.length - 1} more</span>}</div>
            <h3 className="mb-2 line-clamp-2 font-serif text-lg font-semibold text-gray-900 transition-colors group-hover:text-primary dark:text-white">{data.headline}</h3>
            <p className="mb-3 line-clamp-2 text-sm text-gray-600 dark:text-gray-300">{truncateText(data.summary, 120)}</p>
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <div className="flex items-center gap-3"><span>{formatTimeAgo(data.publishedAt)}</span><span className="flex items-center gap-1"><Clock className="h-3 w-3" />{readTime} min</span></div>
              {data.countries.length > 0 && <span className="text-base" title={`Countries: ${data.countries.join(", ")}`}>{data.countries.slice(0, 2).map((c) => getFlagEmoji(c)).join(" ")}</span>}
            </div>
          </div>
        </>,
      )}
      {copyButton}
        {readButton}
    </article>
  );
}
