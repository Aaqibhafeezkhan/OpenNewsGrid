import {
  filterReadStories,
  getReadStoryKey,
  isArticleRead,
  MAX_READ_STORIES,
  normalizeReadStoryState,
  READ_STORIES_STORAGE_KEY,
  readHideReadPreference,
  readReadStoryState,
  setArticleRead,
  writeHideReadPreference,
  writeReadStoryState,
} from "../read-stories";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
    values,
  };
}

describe("read story identifiers and state", () => {
  it("uses a canonical URL as a stable identifier", () => {
    expect(getReadStoryKey("https://www.example.com/story/?utm_source=feed&b=2&a=1#top"))
      .toBe("https://example.com/story?a=1&b=2");
    expect(getReadStoryKey("javascript:alert(1)")).toBeNull();
    expect(getReadStoryKey("not a URL")).toBeNull();
  });

  it("deduplicates identifiers, drops malformed/expired/future records and bounds retention", () => {
    const now = 2_000_000_000_000;
    const input = [
      { id: "https://example.com/a", readAt: now - 1_000 },
      { id: "https://www.example.com/a#story", readAt: now - 500 },
      { id: "https://example.com/expired", readAt: now - 91 * 24 * 60 * 60 * 1_000 },
      { id: "https://example.com/future", readAt: now + 10 * 60 * 1_000 },
      { id: "javascript:alert(1)", readAt: now },
      { id: "https://example.com/no-date", readAt: "yesterday" },
      ...Array.from({ length: MAX_READ_STORIES + 10 }, (_, index) => ({
        id: "https://example.com/story/" + index,
        readAt: now - index,
      })),
    ];
    const normalized = normalizeReadStoryState(input, now);
    expect(Object.keys(normalized)).toHaveLength(MAX_READ_STORIES);
    expect(normalized["https://example.com/a"]).toBe(now - 500);
    expect(normalized["https://example.com/expired"]).toBeUndefined();
    expect(normalized["https://example.com/future"]).toBeUndefined();
  });

  it("marks, unmarks, filters and persists duplicate story URLs", () => {
    const storage = memoryStorage();
    const marked = setArticleRead("https://www.example.com/story?utm_source=feed", true, storage, 1000);
    expect(marked).not.toBeNull();
    expect(isArticleRead("https://example.com/story", marked!)).toBe(true);
    expect(readReadStoryState(storage, 1000)).toEqual(marked);

    const stories = [
      { primaryArticle: { url: "https://example.com/story#top" } },
      { primaryArticle: { url: "https://example.com/another" } },
    ];
    expect(filterReadStories(stories, marked!)).toEqual([stories[1]]);

    const unmarked = setArticleRead("https://example.com/story", false, storage, 2000);
    expect(unmarked).toEqual({});
    expect(isArticleRead("https://example.com/story", unmarked!)).toBe(false);
  });

  it("rejects invalid URLs and handles inaccessible or failing storage", () => {
    const storage = memoryStorage();
    expect(setArticleRead("file:///tmp/story", true, storage)).toBeNull();
    const failing = {
      getItem() { throw new Error("blocked"); },
      setItem() { throw new Error("blocked"); },
    };
    expect(readReadStoryState(failing)).toEqual({});
    expect(writeReadStoryState({}, failing)).toBe(false);
    expect(setArticleRead("https://example.com/story", true, failing)).toBeNull();
    expect(readReadStoryState({
      getItem(key: string) {
        if (key === READ_STORIES_STORAGE_KEY) return "{";
        return null;
      },
      setItem() {},
    })).toEqual({});
  });

  it("persists the optional hide-read homepage preference", () => {
    const storage = memoryStorage();
    expect(readHideReadPreference(storage)).toBe(false);
    expect(writeHideReadPreference(true, storage)).toBe(true);
    expect(readHideReadPreference(storage)).toBe(true);
    expect(writeHideReadPreference(false, storage)).toBe(true);
    expect(readHideReadPreference(storage)).toBe(false);
  });
});
