import { NextResponse } from "next/server";
import { getBreakingNews, getTopStories, searchNews, getNewsByCategory } from "@/lib/news-aggregator";
import { getRSSSourceHealthSnapshot } from "@/lib/rss-aggregator";
import { NewsFilters } from "@/types";

export const dynamic = "force-dynamic";
export const revalidate = 60;

const MAX_LIMIT = 50;
const MAX_PAGE = 1000;
const MAX_QUERY_LENGTH = 200;

class InvalidParameterError extends Error {}

function positiveInt(searchParams: URLSearchParams, name: string, fallback: number, max: number): number {
  const value = searchParams.get(name);
  if (value === null) return fallback;
  const parsed = /^\d+$/.test(value) ? Number(value) : 0;
  if (parsed < 1 || parsed > max) {
    throw new InvalidParameterError(`"${name}" must be a whole number from 1 to ${max}`);
  }
  return parsed;
}

function searchQuery(searchParams: URLSearchParams): string {
  const query = (searchParams.get("q") || "").trim();
  if (query.length > MAX_QUERY_LENGTH) {
    throw new InvalidParameterError(`"q" must have at most ${MAX_QUERY_LENGTH} characters`);
  }
  return query;
}

export async function GET(request: Request) {
  let action = "unknown";
  try {
    const { searchParams } = new URL(request.url);
    action = searchParams.get("action") || "top";
    const category = searchParams.get("category") || undefined;
    const country = searchParams.get("country") || undefined;
    const language = searchParams.get("language") || undefined;

    if (!["health", "breaking", "top", "search", "category"].includes(action)) {
      return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
    }

    const query = searchQuery(searchParams);
    const page = positiveInt(searchParams, "page", 1, MAX_PAGE);
    const limit = positiveInt(searchParams, "limit", 20, MAX_LIMIT);

    let data;

    switch (action) {
      case "health":
        data = getRSSSourceHealthSnapshot();
        break;
      case "breaking":
        data = await getBreakingNews(limit, request.signal);
        break;
      case "top":
        data = await getTopStories(category, limit, request.signal);
        break;
      case "search": {
        const searchFilters: NewsFilters = { category, country, language };
        data = await searchNews(query, searchFilters, page, limit, request.signal);
        break;
      }
      case "category":
        data = await getNewsByCategory(category || "general", page, limit, request.signal);
        break;
    }

    return NextResponse.json({ success: true, data, meta: { action, page, limit, timestamp: new Date().toISOString() } });
  } catch (error) {
    if (error instanceof InvalidParameterError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    console.error(JSON.stringify({ event: "news_api_request", outcome: "failure", action, errorName: error instanceof Error ? error.name : "UnknownError" }));
    return NextResponse.json({ success: false, error: "Failed to fetch news" }, { status: 500 });
  }
}
