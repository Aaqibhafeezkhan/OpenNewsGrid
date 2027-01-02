import { describe, expect, it } from "@jest/globals";
import {
  BOOKMARK_KEY_PREFIX,
  parseSavedStory,
  readSavedStories,
  removeSavedStory,
} from "../saved-stories";

function makeStorage(entries: Record<string, string>) {
  const data = new Map(Object.entries(entries));
  return {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    data,
  };
}

const article = {
  title: "A saved headline",
  description: "Summary",
  url: "https://example.com/story/1",
  imageUrl: "https://example.com/image.jpg",
  source: { name: "Example News", url: "https://example.com" },
  publishedAt: "2026-12-01T12:00:00.000Z",
  category: "world",
  country: "us",
  language: "en",
};

describe("readSavedStories", () => {
  it("reads bookmark records and ignores unrelated keys, newest first", () => {
    const older = { ...article, title: "Older", url: "https://example.com/story/0", publishedAt: "2026-11-01T12:00:00.000Z" };
    const storage = makeStorage({
      [`${BOOKMARK_KEY_PREFIX}${article.url}`]: JSON.stringify(article),
      [`${BOOKMARK_KEY_PREFIX}${older.url}`]: JSON.stringify(older),
      "opennewsgrid:read-stories:v1": "{}",
      theme: "dark",
    });

    const stories = readSavedStories(storage);
    expect(stories?.map((story) => story.title)).toEqual(["A saved headline", "Older"]);
    expect(stories?.[0]).toMatchObject({
      url: article.url,
      source: { name: "Example News", url: "https://example.com" },
      publishedAt: article.publishedAt,
    });
  });

  it("returns an empty list when nothing is saved", () => {
    expect(readSavedStories(makeStorage({}))).toEqual([]);
    expect(readSavedStories(makeStorage({ theme: "dark" }))).toEqual([]);
  });

  it("skips corrupted and invalid records instead of failing", () => {
    const storage = makeStorage({
      [`${BOOKMARK_KEY_PREFIX}broken`]: "{not json",
      [`${BOOKMARK_KEY_PREFIX}unsafe`]: JSON.stringify({ title: "Unsafe", url: "javascript:alert(1)" }),
      [`${BOOKMARK_KEY_PREFIX}notitle`]: JSON.stringify({ url: "https://example.com/x" }),
      [`${BOOKMARK_KEY_PREFIX}${article.url}`]: JSON.stringify(article),
    });

    expect(readSavedStories(storage)?.map((story) => story.title)).toEqual(["A saved headline"]);
  });

  it("returns null when storage itself is unavailable", () => {
    const throwing = {
      get length(): number {
        throw new Error("storage blocked");
      },
      key: () => null,
      getItem: () => null,
      removeItem: () => undefined,
    };
    expect(readSavedStories(throwing)).toBeNull();
  });

  it("tolerates a single unreadable entry", () => {
    const storage = makeStorage({
      [`${BOOKMARK_KEY_PREFIX}${article.url}`]: JSON.stringify(article),
    });
    const flaky = {
      ...storage,
      get length() {
        return 2;
      },
      key: (index: number) => (index === 0 ? `${BOOKMARK_KEY_PREFIX}flaky` : `${BOOKMARK_KEY_PREFIX}${article.url}`),
      getItem: (key: string) => {
        if (key.endsWith("flaky")) throw new Error("read failed");
        return storage.getItem(key);
      },
    };
    expect(readSavedStories(flaky)?.map((story) => story.title)).toEqual(["A saved headline"]);
  });
});

describe("parseSavedStory", () => {
  it("fills safe defaults for missing optional fields", () => {
    const story = parseSavedStory(
      `${BOOKMARK_KEY_PREFIX}https://example.com/a`,
      JSON.stringify({ title: "Minimal", url: "https://example.com/a" }),
    );
    expect(story).toMatchObject({
      title: "Minimal",
      description: "",
      source: { name: "News source", url: "https://example.com/a" },
      category: "general",
    });
  });
});

describe("removeSavedStory", () => {
  it("removes only the requested bookmark record", () => {
    const key = `${BOOKMARK_KEY_PREFIX}${article.url}`;
    const storage = makeStorage({ [key]: JSON.stringify(article), theme: "dark" });

    expect(removeSavedStory(key, storage)).toBe(true);
    expect(storage.data.has(key)).toBe(false);
    expect(storage.data.get("theme")).toBe("dark");
    expect(readSavedStories(storage)).toEqual([]);
  });

  it("refuses to remove keys outside the bookmark prefix", () => {
    const storage = makeStorage({ theme: "dark" });
    expect(removeSavedStory("theme", storage)).toBe(false);
    expect(storage.data.get("theme")).toBe("dark");
  });

  it("reports failure when storage throws", () => {
    const throwing = {
      length: 0,
      key: () => null,
      getItem: () => null,
      removeItem: () => {
        throw new Error("storage blocked");
      },
    };
    expect(removeSavedStory(`${BOOKMARK_KEY_PREFIX}x`, throwing)).toBe(false);
  });
});
