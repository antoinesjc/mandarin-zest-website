# Mandarin Zest website

The new mandarinzest.com: an Astro static site served by Cloudflare, with blog articles stored in Supabase and edited in the dashboard at `/admin`.

- `src/pages/blog/` – blog home, categories and articles
- `src/pages/admin/` + `src/scripts/admin.ts` – the dashboard (sign in with the Club app email code; admins only)
- `scripts/export-data.mjs` – pulls published articles and categories from Supabase before each build
- `scripts/redirects.mjs` – writes `_redirects` so every old Odoo blog address keeps working
- `public/media/odoo/` – images moved over from the Odoo blog

Run locally: `npm install`, then `npm run dev` (or `OFFLINE=1 npm run build` to build from the copies in `data/`).
