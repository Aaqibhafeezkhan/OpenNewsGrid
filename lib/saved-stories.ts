import { isValidHttpUrl } from "./url-utils";

export const BOOKMARK_KEY_PREFIX = "opennewsgrid:bookmark:";

export interface SavedStory {
  /** The localStorage key this record was read from; used to remove it. */
  storageKey: string;
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  source: { name: string; url: string };
  author?: string;
  publishedAt: string;
  category: string;
  country: string;
  language: string;
}

type StorageLike = Pick<Storage, "length" | "key" | "getItem" | "removeItem">;

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Validates one stored bookmark record. Records are written by the article
 * page's Save button, but storage can be edited or left over from older
 * versions, so anything without a usable headline and article URL is
 * skipped instead of rendered.
 */
export function parseSavedStory(storageKey: string, raw: string | null): SavedStory | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const record = parsed as Record<string, unknown>;
  const title = asString(record.title);
  const url = asString(record.url);
  if (!title || !isValidHttpUrl(url)) return null;

  const source =
    record.source && typeof record.source === "object" && !Array.isArray(record.source)
      ? (record.source as Record<string, unknown>)
      : {};
  const sourceUrl = asString(source.url);

  return {
    storageKey,
    title,
    description: asString(record.description),
    url,
    imageUrl: asString(record.imageUrl),
    source: {
      name: asString(source.name) || "News source",
      url: isValidHttpUrl(sourceUrl) ? sourceUrl : url,
    },
    author: asString(record.author) || undefined,
    publishedAt: asString(record.publishedAt),
    category: asString(record.category) || "general",
    country: asString(record.country),
    language: asString(record.language),
  };
}

/**
 * Reads every saved story from local storage, newest published first.
 * Corrupted entries are skipped, and a storage backend that throws
 * (private mode, disabled cookies, quota) yields an empty list rather
 * than an exception. Returns null only when storage itself is
 * unavailable, so the page can tell "nothing saved" apart from
 * "saved stories cannot be read here".
 */
export function readSavedStories(storage?: StorageLike): SavedStory[] | null {
  const target = getStorage(storage);
  if (!target) return null;

  const stories: SavedStory[] = [];
  try {
    for (let index = 0; index < target.length; index += 1) {
      const key = target.key(index);
      if (!key || !key.startsWith(BOOKMARK_KEY_PREFIX)) continue;
      let raw: string | null;
      try {
        raw = target.getItem(key);
      } catch {
        continue;
      }
      const story = parseSavedStory(key, raw);
      if (story) stories.push(story);
    }
  } catch {
    return null;
  }

  return stories.sort((a, b) => {
    const timeA = Date.parse(a.publishedAt);
    const timeB = Date.parse(b.publishedAt);
    if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
      return Number(Number.isNaN(timeA)) - Number(Number.isNaN(timeB));
    }
    return timeB - timeA;
  });
}

export function removeSavedStory(storageKey: string, storage?: StorageLike): boolean {
  const target = getStorage(storage);
  if (!target || !storageKey.startsWith(BOOKMARK_KEY_PREFIX)) return false;
  try {
    target.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}
