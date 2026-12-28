/** @jest-environment node */

jest.mock("@/lib/rss-aggregator", () => ({
  ALL_RSS_FEEDS: [
    {
      url: "https://example.com/rss?a=1&b=2",
      category: "general",
      source: {
        id: "alpha",
        name: "Alpha & <News>",
        url: "https://example.com",
        category: "general",
        language: "en",
        country: "gb",
      },
    },
    {
      url: "https://www.example.com/bad feed",
      category: "general",
      source: {
        id: "broken",
        name: "Broken Feed",
        url: "https://example.com/broken",
        category: "general",
        language: "en",
        country: "us",
      },
    },
  ],
}));

import { parseStringPromise } from "xml2js";
import { OPML_FILENAME } from "@/lib/opml";
import { GET } from "../route";

describe("GET /api/sources/opml", () => {
  it("serves the exportable sources as an OPML attachment", async () => {
    const response = GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe(
      `attachment; filename="${OPML_FILENAME}"`,
    );

    const body = await response.text();
    const document = await parseStringPromise(body);
    expect(document.opml.$.version).toBe("2.0");
    const outlines = document.opml.body[0].outline;
    expect(outlines).toHaveLength(1);
    expect(outlines[0].$).toEqual({
      text: "Alpha & <News>",
      title: "Alpha & <News>",
      type: "rss",
      xmlUrl: "https://example.com/rss?a=1&b=2",
      htmlUrl: "https://example.com",
    });
  });
});
