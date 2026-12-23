import { posts, categories, hskListPosts, postUrl } from "../lib/data";
export function GET() {
  const u = (loc: string, mod?: string | null) => `<url><loc>https://www.mandarinzest.com${loc}</loc>${mod ? `<lastmod>${mod.slice(0, 10)}</lastmod>` : ""}</url>`;
  const urls = [u("/blog"), ...categories.filter((c) => posts.some((p) => p.category === c.slug)).map((c) => u(`/blog/category/${c.slug}`)),
    ...posts.map((p) => u(`/blog/${encodeURIComponent(p.slug)}`, p.updated_at || p.published_at)),
    ...hskListPosts.map((p) => u(postUrl(p.slug), p.updated_at || p.published_at))];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`, { headers: { "Content-Type": "application/xml" } });
}
