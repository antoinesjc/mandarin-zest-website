# Deployment

1. Cloudflare dashboard → Workers & Pages → Create → Import a repository → `mandarin-zest-website`.
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
2. Settings → Builds → Deploy hooks → create one (branch `main`). Copy the URL.
3. Supabase → Edge Functions → Secrets → add `SITE_DEPLOY_HOOK` with that URL. The dashboard's "Publish changes" button uses it.
4. Nightly rebuild (publishes scheduled articles): a Supabase cron job calls the same hook.
5. When the rest of the site is ready: add the custom domain www.mandarinzest.com to the Worker and point DNS away from Odoo.
