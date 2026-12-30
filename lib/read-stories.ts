export const READ_STORIES_STORAGE_KEY = "opennewsgrid:read-stories:v1";
export const HIDE_READ_STORIES_STORAGE_KEY = "opennewsgrid:hide-read-stories:v1";
export const READ_STORIES_CHANGED_EVENT = "opennewsgrid:read-stories-changed";
export const MAX_READ_STORIES = 1_000;
export const READ_STORY_RETENTION_MS = 90 * 24 * 60 * 60 * 1_000;

type StorageLike = Pick<Storage, "getItem" | "setItem">;
export type ReadStoryState = Record<string, number>;

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getReadStoryKey(articleUrl: string): string | null {
  if (typeof articleUrl !== "string" || !articleUrl.trim()) return null;
  try {
    const parsed = new URL(articleUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const trackingParams = new Set(["fbclid", "gclid", "mc_cid", "mc_eid", "ref", "ref_src"]);
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.toLowerCase().startsWith("utm_") || trackingParams.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.searchParams.sort();
    parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeReadStoryState(input: unknown, now = Date.now()): ReadStoryState {
  if (!Array.isArray(input)) return {};
  const retained = new Map<string, number>();
  for (const value of input) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const item = value as { id?: unknown; readAt?: unknown };
    if (typeof item.id !== "string" || !Number.isFinite(item.readAt)) continue;
    const readAt = Number(item.readAt);
    if (readAt > now + 5 * 60 * 1_000 || readAt < now - READ_STORY_RETENTION_MS) continue;
    const id = getReadStoryKey(item.id);
    if (!id) continue;
    retained.set(id, Math.max(retained.get(id) || 0, readAt));
  }

  return Object.fromEntries(
    [...retained.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_READ_STORIES),
  );
}

export function readReadStoryState(storage?: StorageLike, now = Date.now()): ReadStoryState {
  const target = getStorage(storage);
  if (!target) return {};
  try {
    const raw = target.getItem(READ_STORIES_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    const entries = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as { items?: unknown }).items
      : null;
    return normalizeReadStoryState(entries, now);
  } catch {
    return {};
  }
}

export function writeReadStoryState(
  state: ReadStoryState,
  storage?: StorageLike,
  now = Date.now(),
): boolean {
  const target = getStorage(storage);
  if (!target) return false;
  const normalized = normalizeReadStoryState(
    Object.entries(state).map(([id, readAt]) => ({ id, readAt })),
    now,
  );
  const items = Object.entries(normalized).map(([id, readAt]) => ({ id, readAt }));
  try {
    target.setItem(READ_STORIES_STORAGE_KEY, JSON.stringify({ version: 1, items }));
  } catch {
    return false;
  }
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event(READ_STORIES_CHANGED_EVENT));
    } catch {
      // Persisted state remains valid if a host cannot dispatch the update event.
    }
  }
  return true;
}

export function setArticleRead(
  articleUrl: string,
  read: boolean,
  storage?: StorageLike,
  now = Date.now(),
): ReadStoryState | null {
  const id = getReadStoryKey(articleUrl);
  if (!id) return null;
  const state = readReadStoryState(storage, now);
  if (read) state[id] = now;
  else delete state[id];
  const normalized = normalizeReadStoryState(
    Object.entries(state).map(([key, readAt]) => ({ id: key, readAt })),
    now,
  );
  return writeReadStoryState(normalized, storage, now) ? normalized : null;
}

export function isArticleRead(articleUrl: string, state: ReadStoryState): boolean {
  const id = getReadStoryKey(articleUrl);
  return id !== null && Object.hasOwn(state, id);
}

export function filterReadStories<T extends { primaryArticle: { url: string } }>(
  stories: readonly T[],
  state: ReadStoryState,
): T[] {
  return stories.filter((story) => !isArticleRead(story.primaryArticle.url, state));
}

export function readHideReadPreference(storage?: StorageLike): boolean {
  const target = getStorage(storage);
  if (!target) return false;
  try {
    return target.getItem(HIDE_READ_STORIES_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeHideReadPreference(value: boolean, storage?: StorageLike): boolean {
  const target = getStorage(storage);
  if (!target) return false;
  try {
    target.setItem(HIDE_READ_STORIES_STORAGE_KEY, value ? "true" : "false");
    return true;
  } catch {
    return false;
  }
}
