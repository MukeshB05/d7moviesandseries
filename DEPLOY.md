# Deploying Dreamly7

Environment variables (both hosts): `TMDB_API_KEY`, optional `TMDB_BASE_URL`.

## Vercel
- Framework: Next.js, build command `next build`, no other settings.

## Cloudflare Pages
- Build command: `npx @cloudflare/next-on-pages`
- Build output directory: `.vercel/output/static`
- Environment variable `NODE_VERSION` = `20`
- Settings > Compatibility flags: `nodejs_compat` (also set in wrangler.toml)
- Every API route and server page exports `runtime = 'edge'`; keep that on any new route or dynamic page.
