import { renderToStaticMarkup } from "react-dom/server";
import SourcesPage from "@/app/sources/page";

jest.mock("@/lib/rss-aggregator", () => {
  const feed = (id: string, name: string, country: string, language: string) => ({
    url: `https://example.com/${id}.xml`,
    category: "general",
    source: { id, name, url: `https://example.com/${id}`, category: "general", language, country },
  });
  return { ALL_RSS_FEEDS: [feed("a", "Alpha <News>", "gb", "en"), feed("b", "Beta", "fr", "fr")] };
});

const render = async (params: Record<string, string>) =>
  renderToStaticMarkup(await SourcesPage({ searchParams: Promise.resolve(params) }));

describe("sources page", () => {
  it("lists the sources with a link to the publisher and its details", async () => {
    const html = await render({});
    expect(html).toContain("2 sources");
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain("Alpha &lt;News&gt;");
    expect(html).toContain("United Kingdom · English · General");
    expect(html).not.toContain("Clear filters");
  });

  it("applies the filters of the URL and shows them in the form", async () => {
    const html = await render({ country: "fr", language: "fr" });
    expect(html).toContain("1 source<");
    expect(html).not.toContain("Alpha");
    expect(html).toContain('<option value="fr" selected="">France</option>');
    expect(html).toContain("Clear filters");
  });

  it("explains an empty result", async () => {
    const html = await render({ country: "zz" });
    expect(html).toContain("0 sources");
    expect(html).toContain("No configured source matches these filters.");
    expect(html).toContain('<option value="zz" selected="">zz (no sources)</option>');
  });

  it("offers a labelled OPML download of the configured sources", async () => {
    const html = await render({});
    expect(html).toContain('href="/api/sources/opml"');
    expect(html).toContain('download="opennewsgrid-sources.opml"');
    expect(html).toContain("Download OPML");
    expect(html).toContain("file of all configured sources for use in a feed reader");
  });
});
