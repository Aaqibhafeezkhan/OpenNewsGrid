# RSS feed resilience and diagnostics

The connected Vercel project was inspected on 26 December 2026. The last 30 minutes of warning/error/fatal runtime logs filtered for `rss` returned no matches. The 24-hour aggregated Runtime Errors view reported one unrelated warning group: Node `DEP0169` for legacy `url.parse()` (14 occurrences, across `/` and `/index.rsc`; first seen 22 September 2026 19:59 UTC, last seen 26 December 2026 12:08 UTC). That warning is not an RSS failure and is not changed by this PR. The project is on Vercel Hobby; its log query did not allow a seven-day raw-log window, so the live log inspection is limited to the 30-minute raw window plus the 24-hour aggregate error summary.

RSS fetches now use a bounded worker pool (maximum eight upstream requests), same-feed request coalescing, a per-consumer abort signal, and an eight-second timeout. A shared upstream request is cancelled only after every consumer has cancelled.

Source health is process-local: consecutive failures, last attempt/success/failure timestamps, failure category, and cooldown. Three consecutive failures open a circuit for 30 seconds; subsequent failures double that cooldown up to 15 minutes. A valid parsed response resets the failure count. A successful empty feed is cached as a successful response; failed/aborted fetches are not cached.

`GET /api/news?action=health` returns a sanitized snapshot containing source IDs, timestamps, failure categories and cooldowns, but no URLs or exception text. Structured events are `rss_feed_fetch_failed`, `rss_feed_fetch_succeeded` (slow requests only) and `rss_feed_circuit_open`. They include the source ID, duration, result count, category, HTTP status and cooldown metadata only.

Expected upstream outages, rate limits, timeouts and malformed feeds are isolated to the affected source so healthy feeds can still contribute. Search requests pass cancellation from the browser through the API route to the RSS worker. API-level failures log only an event name and error type.
