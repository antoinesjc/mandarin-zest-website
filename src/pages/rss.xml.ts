import { posts, excerpt } from "../lib/data";
const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function GET() {
  const items = posts.slice(0, 40).map((p) => `<item><title>${esc(p.title)}</title><link>https://www.mandarinzest.com/blog/${p.slug}</link><guid>https://www.mandarinzest.com/blog/${p.slug}</guid><pubDate>${new Date(p.published_at!).toUTCString()}</pubDate><description>${esc(excerpt(p, 300))}</description></item>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Mandarin Zest Blog</title><link>https://www.mandarinzest.com/blog</link><description>Learning Mandarin Chinese: tips, culture and free resources.</description>${items}</channel></rss>`, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
