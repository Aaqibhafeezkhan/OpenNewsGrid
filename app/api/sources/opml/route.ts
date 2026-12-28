import { ALL_RSS_FEEDS } from "@/lib/rss-aggregator";
import { OPML_FILENAME, OPML_TITLE, buildSourcesOpml } from "@/lib/opml";

// The catalog is static configuration, so the download can be prerendered.
export const dynamic = "force-static";

export function GET() {
  const opml = buildSourcesOpml(ALL_RSS_FEEDS, OPML_TITLE);
  return new Response(opml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${OPML_FILENAME}"`,
    },
  });
}
