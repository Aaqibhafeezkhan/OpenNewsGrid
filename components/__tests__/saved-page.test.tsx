/** @jest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import SavedStoriesPage from "../../app/saved/page";
import { BOOKMARK_KEY_PREFIX } from "@/lib/saved-stories";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...props
  }: { href: string; children: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ alt }: { alt?: string }) => <span role="img" aria-label={alt} />,
}));

const article = {
  title: "A saved headline",
  description: "Summary of the saved story",
  url: "https://example.com/story/1",
  imageUrl: "",
  source: { name: "Example News", url: "https://example.com" },
  publishedAt: "2026-12-01T12:00:00.000Z",
  category: "world",
  country: "us",
  language: "en",
};

let host: HTMLDivElement;
let root: Root;

async function renderPage() {
  await act(async () => {
    root.render(<SavedStoriesPage />);
  });
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  window.localStorage.clear();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  host.remove();
  jest.restoreAllMocks();
});

describe("SavedStoriesPage", () => {
  it("shows headline, publisher and date, and opens the story", async () => {
    window.localStorage.setItem(
      `${BOOKMARK_KEY_PREFIX}${article.url}`,
      JSON.stringify(article),
    );
    await renderPage();

    expect(host.textContent).toContain("A saved headline");
    expect(host.textContent).toContain("Example News");
    expect(host.textContent).toContain("Dec 1, 2026");

    const headlineLink = [...host.querySelectorAll("a")].find(
      (link) => link.textContent === "A saved headline",
    );
    expect(headlineLink?.getAttribute("href")).toContain("/article?");

    const publisherLink = [...host.querySelectorAll("a")].find((link) =>
      link.textContent?.includes("Read on Example News"),
    );
    expect(publisherLink?.getAttribute("href")).toBe(article.url);
    expect(publisherLink?.getAttribute("target")).toBe("_blank");
  });

  it("removes a story from the list and from storage", async () => {
    const key = `${BOOKMARK_KEY_PREFIX}${article.url}`;
    window.localStorage.setItem(key, JSON.stringify(article));
    await renderPage();

    const removeButton = host.querySelector<HTMLButtonElement>(
      'button[aria-label^="Remove A saved headline"]',
    );
    expect(removeButton).not.toBeNull();
    await act(async () => {
      removeButton?.click();
    });

    expect(window.localStorage.getItem(key)).toBeNull();
    expect(host.textContent).toContain("No saved stories yet");
  });

  it("shows the empty state when nothing is saved", async () => {
    await renderPage();
    expect(host.textContent).toContain("No saved stories yet");
  });

  it("skips corrupted records and still lists valid ones", async () => {
    window.localStorage.setItem(`${BOOKMARK_KEY_PREFIX}broken`, "{not json");
    window.localStorage.setItem(
      `${BOOKMARK_KEY_PREFIX}${article.url}`,
      JSON.stringify(article),
    );
    await renderPage();
    expect(host.textContent).toContain("A saved headline");
  });

  it("explains when browser storage is unavailable", async () => {
    window.localStorage.setItem(
      `${BOOKMARK_KEY_PREFIX}${article.url}`,
      JSON.stringify(article),
    );
    const realStorage = window.localStorage;
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("storage blocked");
      },
      configurable: true,
    });
    try {
      await renderPage();
      expect(host.textContent).toContain("Saved stories can't be read in this browser");
    } finally {
      Object.defineProperty(window, "localStorage", {
        value: realStorage,
        configurable: true,
      });
    }
  });
});
