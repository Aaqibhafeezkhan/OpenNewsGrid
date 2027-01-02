"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, Calendar, ExternalLink, Globe, Trash2 } from "lucide-react";
import { ResilientImage } from "@/components/resilient-image";
import { formatDate, getFlagEmoji } from "@/lib/utils";
import { getArticleHref } from "@/lib/url-utils";
import {
  readSavedStories,
  removeSavedStory,
  type SavedStory,
} from "@/lib/saved-stories";

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; stories: SavedStory[] };

export default function SavedStoriesPage() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const stories = readSavedStories();
    setState(stories === null ? { status: "unavailable" } : { status: "ready", stories });
  }, []);

  const handleRemove = (story: SavedStory) => {
    if (!removeSavedStory(story.storageKey)) {
      setNotice("This story could not be removed because browser storage is unavailable.");
      return;
    }
    setNotice(null);
    setState((current) =>
      current.status === "ready"
        ? { status: "ready", stories: current.stories.filter((item) => item.storageKey !== story.storageKey) }
        : current,
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 dark:bg-gray-900 sm:py-10">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition-colors hover:text-primary dark:text-gray-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to news
        </Link>

        <header className="mt-5">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Reading list</p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight text-gray-950 dark:text-white sm:text-4xl">
            Saved stories
          </h1>
          <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
            Stories you saved with the Save button on an article page. They stay in this
            browser only — nothing is uploaded or synced.
          </p>
        </header>

        {notice && (
          <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {notice}
          </p>
        )}

        {state.status === "loading" && (
          <p className="mt-10 text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
            Loading your saved stories…
          </p>
        )}

        {state.status === "unavailable" && (
          <div className="mt-10 rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
            <Bookmark className="mx-auto h-8 w-8 text-gray-400" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-gray-950 dark:text-white">
              Saved stories can&apos;t be read in this browser
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500 dark:text-gray-400">
              Browser storage is unavailable, which can happen in private browsing or when
              site data is blocked. Your saved stories have not been deleted — try a regular
              window with site data allowed.
            </p>
          </div>
        )}

        {state.status === "ready" && state.stories.length === 0 && (
          <div className="mt-10 rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
            <Bookmark className="mx-auto h-8 w-8 text-gray-400" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-gray-950 dark:text-white">
              No saved stories yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500 dark:text-gray-400">
              Open any story and use its Save button, and it will wait for you here.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              Browse the latest news
            </Link>
          </div>
        )}

        {state.status === "ready" && state.stories.length > 0 && (
          <ul className="mt-8 space-y-4">
            {state.stories.map((story) => {
              const articleHref = getArticleHref(story);
              return (
                <li
                  key={story.storageKey}
                  className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800"
                >
                  <div className="flex flex-col sm:flex-row">
                    {story.imageUrl && (
                      <div className="relative h-40 shrink-0 sm:h-auto sm:w-48">
                        <ResilientImage
                          src={story.imageUrl}
                          alt=""
                          fallbackLabel={`Image unavailable for ${story.title}`}
                          fill
                          className="object-cover"
                          sizes="(max-width: 640px) 100vw, 192px"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 p-5 sm:p-6">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                        <span className="flex items-center gap-1.5 font-semibold text-gray-800 dark:text-gray-200">
                          <Globe className="h-4 w-4 text-primary" aria-hidden="true" />
                          {story.source.name}
                        </span>
                        {story.country && <span aria-hidden="true">{getFlagEmoji(story.country)}</span>}
                        <span aria-hidden="true">•</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatDate(story.publishedAt)}
                        </span>
                      </div>

                      <h2 className="mt-2 font-serif text-xl font-bold leading-snug text-gray-950 dark:text-white">
                        {articleHref ? (
                          <Link href={articleHref} className="transition-colors hover:text-primary">
                            {story.title}
                          </Link>
                        ) : (
                          story.title
                        )}
                      </h2>

                      {story.description && (
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-gray-600 dark:text-gray-300">
                          {story.description}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        <a
                          href={story.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                          aria-label={`Read ${story.title} on ${story.source.name} (opens in a new tab)`}
                        >
                          Read on {story.source.name}
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRemove(story)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                          aria-label={`Remove ${story.title} from saved stories`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
