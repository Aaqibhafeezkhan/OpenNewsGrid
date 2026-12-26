import { parseArticleUrl } from "../url-utils";

describe("parseArticleUrl", () => {
  it("accepts absolute HTTP and HTTPS URLs", () => {
    expect(parseArticleUrl("https://example.com/story?id=42")).toBe("https://example.com/story?id=42");
    expect(parseArticleUrl("http://example.com/story")).toBe("http://example.com/story");
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "ftp://example.com/file",
    "//example.com/story",
    "/article",
    "not a url",
    "",
    null,
    undefined,
  ])("rejects unsupported or malformed URL %s", (value) => {
    expect(parseArticleUrl(value)).toBeNull();
  });

  it("trims surrounding whitespace before parsing", () => {
    expect(parseArticleUrl("  https://example.com/story  ")).toBe("https://example.com/story");
  });
});
