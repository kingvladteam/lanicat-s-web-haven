# Architecture rules

- Generate one static HTML document per public route after `vite build`, so direct route requests return 200 and crawlers receive route-specific metadata on static hosting.
- Keep sitemap entries and static-route metadata synchronized through the shared route definitions in `scripts/seo-routes.ts`.
- Rank card PNGs are rendered by the `rankcard` edge function (og_edge/satori, JSX in `handler.tsx`); `/rank/rankcard` only previews it. Avatars are fetched only from Discord CDN hosts (SSRF), and setting `RANKCARD_SECRET` enables HMAC `sig` verification.
- Rank-card text uses grapheme-aware normalization and bounded combining marks in its local text helper; fonts use pinned, validated WOFF resources to prevent malformed names or HTML font responses from breaking rendering.
