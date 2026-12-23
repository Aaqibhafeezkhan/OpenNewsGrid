# Contributing to OpenNewsGrid

Thanks for considering a contribution. OpenNewsGrid aggregates news from RSS feeds and external APIs into a Next.js application. Bug fixes, accessibility improvements, tests, documentation, and carefully validated news sources are welcome.

## Find and claim work

Start with [open issues](https://github.com/Aaqibhafeezkhan/OpenNewsGrid/issues). Look for issues labeled:

- [Good first issue](https://github.com/Aaqibhafeezkhan/OpenNewsGrid/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22good+first+issue%22) for small, clearly scoped starting points.
- [Help wanted](https://github.com/Aaqibhafeezkhan/OpenNewsGrid/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22help+wanted%22) for work where maintainers are inviting contributions.

Before starting, comment on the issue with a short note about your intended approach. Check that it is unassigned and that no active pull request already covers it. For changes to aggregation behavior, feed parsing, caching, or public API behavior, wait for maintainer feedback on scope before investing heavily.

Keep one issue per pull request. Link the issue in the pull request description with `Closes #123` so the discussion stays connected to the implementation.

## Set up locally

Use a current Node.js LTS release and npm.

```sh
git clone https://github.com/Aaqibhafeezkhan/OpenNewsGrid.git
cd OpenNewsGrid
npm ci
npm run dev
```

Create a local `.env.local` file only if you need optional external API integrations. Refer to the README for the supported environment variable names. Never commit API keys, tokens, local environment files, or deployment secrets.

## Checks

Run the checks relevant to your change before opening a pull request:

```sh
npm run lint
npm test
npm run build
```

The project uses Jest for tests. Add or update focused tests for behavior changes, especially feed normalization, URL handling, deduplication, caching, and resilient rendering. Tests should use controlled fixtures and must not depend on live third-party feeds or API availability.

## Adding an RSS source

RSS feed definitions live in `lib/rss-aggregator.ts` in the `GLOBAL_RSS_FEEDS` array. Follow the existing `RSSFeed` structure:

- `url`: the feed URL.
- `category`: a category supported by the application.
- `source.id`: a stable, unique source identifier.
- `source.name` and `source.url`: the publisher's display name and canonical website.
- `source.category`, `source.language`, and `source.country`: accurate source metadata using the conventions already present in the file.

Check that the source actually publishes a compatible feed, uses a stable URL, and is permitted to be accessed and linked under the publisher's terms. Do not add guessed feed URLs or bypass publisher access restrictions. Keep source metadata accurate and avoid duplicate entries.

## Making a change

- Create a descriptive branch from `main`.
- Follow the existing TypeScript, React, and Next.js patterns.
- Keep changes focused and avoid unrelated formatting or dependency updates.
- Preserve source attribution and links to the original publisher.
- Do not copy full article text or images into the repository.
- Consider keyboard access, responsive layouts, and clear loading, empty, and failure states for UI changes.
- Update documentation when usage or behavior changes.

## Pull requests

- Open a pull request against `main` and link the issue it addresses.
- Explain the problem and the user-visible or maintainer-visible change.
- Describe tests and checks you actually ran.
- Include screenshots for visible UI changes when they help reviewers.
- Keep the diff small enough to review and respond constructively to feedback.

By contributing, you agree that your contributions will be distributed under the repository's [MIT License](LICENSE).
