/** @jest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { ComponentProps, ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NewsCard } from "../news-card";
import { getArticleHref } from "@/lib/url-utils";
import type { NewsArticle } from "@/types";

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

const article: NewsArticle = {
  id: "copy-story",
  title: "A story with a canonical link",
  description: "A description used by the copy-link tests.",
  imageUrl: "",
  url: "https://example.com/news/story?ref=home",
  publishedAt: "2026-12-01T12:00:00.000Z",
  source: {
    id: "example",
    name: "Example News",
    url: "https://example.com",
    category: "general",
    language: "en",
    country: "us",
  },
  category: "general",
  language: "en",
  country: "us",
};

const variants = ["default", "featured", "horizontal", "compact"] as const;

let host: HTMLDivElement;
let root: Root;

function setClipboard(clipboard: unknown) {
  Object.defineProperty(navigator, "clipboard", {
    value: clipboard,
    configurable: true,
  });
}

function setExecCommand(command: unknown) {
  Object.defineProperty(document, "execCommand", {
    value: command,
    configurable: true,
    writable: true,
  });
}

async function renderCard(props: Partial<ComponentProps<typeof NewsCard>> = {}) {
  await act(async () => {
    root.render(<NewsCard article={article} {...props} />);
  });
}

const copyButton = () =>
  host.querySelector<HTMLButtonElement>('button[aria-label^="Copy link"]');

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  setClipboard(undefined);
  setExecCommand(undefined);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(document, "execCommand");
  jest.useRealTimers();
});

describe("NewsCard copy-link action", () => {
  it.each(variants)("renders the copy button as a sibling of the %s article link", async (variant) => {
    await renderCard({ variant });
    const anchor = host.querySelector("a");
    const button = copyButton();
    expect(anchor?.getAttribute("href")).toBe(getArticleHref(article));
    expect(button).not.toBeNull();
    expect(button?.closest("a")).toBeNull();
    expect(host.querySelector("a button")).toBeNull();
    expect(button?.getAttribute("type")).toBe("button");
    expect(button?.className).toContain("focus-visible:ring-2");
  });

  it("copies the article canonical URL and shows visible and announced success feedback", async () => {
    const writeText = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    setClipboard({ writeText });
    await renderCard();
    const button = copyButton()!;

    await act(async () => button.click());

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(article.url);
    const status = host.querySelector('[role="status"]');
    expect(status?.textContent).toBe("Copied");
    expect(status?.getAttribute("aria-live")).toBe("polite");
    expect(host.textContent).toContain("Copied");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector("a")?.getAttribute("href")).toBe(getArticleHref(article));
  });

  it("reports failure when the Clipboard API rejects and no fallback is available", async () => {
    const writeText = jest.fn<() => Promise<void>>().mockRejectedValue(new Error("denied"));
    setClipboard({ writeText });
    await renderCard();

    await act(async () => copyButton()!.click());

    expect(writeText).toHaveBeenCalledWith(article.url);
    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe("Copy failed");
    expect(alert?.getAttribute("aria-live")).toBe("assertive");
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it("falls back to execCommand when the Clipboard API rejects and cleans up the textarea", async () => {
    const writeText = jest.fn<() => Promise<void>>().mockRejectedValue(new Error("denied"));
    const execCommand = jest.fn<(command: string) => boolean>().mockReturnValue(true);
    setClipboard({ writeText });
    setExecCommand(execCommand);
    await renderCard();

    await act(async () => copyButton()!.click());

    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Copied");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("handles an unavailable Clipboard API without throwing", async () => {
    setClipboard(undefined);
    setExecCommand(undefined);
    await renderCard();

    await act(async () => copyButton()!.click());

    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Copy unavailable");
    expect(host.querySelector('[role="status"]')).toBeNull();
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("uses the legacy fallback when the Clipboard API is unavailable but execCommand works", async () => {
    const execCommand = jest.fn<(command: string) => boolean>().mockReturnValue(true);
    setClipboard(undefined);
    setExecCommand(execCommand);
    await renderCard();

    await act(async () => copyButton()!.click());

    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Copied");
  });

  it("treats a throwing execCommand fallback as a failed copy", async () => {
    const writeText = jest.fn<() => Promise<void>>().mockRejectedValue(new Error("denied"));
    const execCommand = jest.fn<(command: string) => boolean>().mockImplementation(() => {
      throw new Error("unsupported");
    });
    setClipboard({ writeText });
    setExecCommand(execCommand);
    await renderCard();

    await act(async () => copyButton()!.click());

    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Copy failed");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("hides the copy action when the article URL is not a valid HTTP URL", async () => {
    await renderCard({ article: { ...article, url: "javascript:alert(1)" } });
    expect(copyButton()).toBeNull();
    await renderCard({ article: { ...article, url: "" } });
    expect(copyButton()).toBeNull();
  });

  it("clears the feedback after a short delay", async () => {
    jest.useFakeTimers();
    const writeText = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    setClipboard({ writeText });
    await renderCard();

    await act(async () => copyButton()!.click());
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Copied");

    await act(async () => {
      jest.advanceTimersByTime(2500);
    });
    expect(host.querySelector('[role="status"]')).toBeNull();
  });
});
