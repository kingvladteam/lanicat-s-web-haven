# Architecture rules

- Generate one static HTML document per public route after `vite build`, so direct route requests return 200 and crawlers receive route-specific metadata on static hosting.
- Keep sitemap entries and static-route metadata synchronized through the shared route definitions in `scripts/seo-routes.ts`.
- Rank card PNGs are rendered by the `rankcard` edge function (og_edge/satori, JSX in `handler.tsx`); `/rank/rankcard` only previews it. Avatars are fetched only from Discord CDN hosts (SSRF), and setting `RANKCARD_SECRET` enables HMAC `sig` verification.
- Rank-card text uses grapheme-aware normalization and bounded combining marks in its local text helper; its local font loader uses pinned, validated WOFF resources with extended Latin and explicit symbol/currency fallback families to render decorative names without external glyph lookup.
