# Deployment

1. Cloudflare dashboard → Workers & Pages → Create → Import a repository → `mandarin-zest-website`.
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
2. Settings → Builds → Deploy hooks → create one (branch `main`). Copy the URL.
3. Supabase → Edge Functions → Secrets → add `SITE_DEPLOY_HOOK` with that URL. The dashboard's "Publish changes" button uses it.
4. Nightly rebuild (publishes scheduled articles): a Supabase cron job calls the same hook.
5. Done on 2 Jan 2027: www.mandarinzest.com is a custom domain of the Worker (the Odoo CNAME was removed), the apex redirects to www
   (zone redirect rule), and the build no longer has PREVIEW=1. Set PREVIEW=1 again only on a separate preview build.
   After each build, scripts/redirects.mjs writes _redirects (wildcard rules last: Cloudflare allows 100 of them), _headers and sitemap.xml.
