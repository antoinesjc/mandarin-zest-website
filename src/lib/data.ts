// Build-time data: the JSON files written by scripts/export-data.mjs.
import fs from "node:fs";
import path from "node:path";

export type Block = { t: string; [k: string]: any };
export type Post = {
  slug: string; title: string; subtitle?: string | null; category: string | null; tags: string[]; status: string;
  published_at: string | null; updated_at?: string | null; author?: string | null; cover_url?: string | null; cover_alt?: string | null;
  excerpt?: string | null; seo_title?: string | null; seo_description?: string | null; blocks: Block[]; old_url?: string | null;
};
export type Category = { slug: string; name: string; description?: string | null; sort: number };

const read = (f: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/build", f), "utf8"));
const now = Date.now();
const allPosts: Post[] = (read("posts.json") as Post[])
  .filter((p) => (p.status === "published" || p.status === "scheduled") && p.published_at && Date.parse(p.published_at) <= now)
  .sort((a, b) => Date.parse(b.published_at!) - Date.parse(a.published_at!));
// The 12 "Year of the …" articles are shown as zodiac sign pages (/chinese-zodiac/<animal>), not as blog posts.
// They are still written and edited as articles in the dashboard.
export const ZODIAC_RE = /^year-of-the-(rat|ox|tiger|rabbit|dragon|snake|horse|goat|monkey|rooster|dog|pig)$/;
export const zodiacPosts = allPosts.filter((p) => ZODIAC_RE.test(p.slug));
// the 7 "New HSK N Vocab List" articles are pages under the HSK lists hub (/the-new-hsk-vocabulary-lists-2026/hsk-1 …)
// the free PDF widget sends the PDF by email on this site (the old site still downloads it): see pdf-by-email.js
export const widgetSrc = (src: string) => (/free-pdf\.html/.test(src) && !/[?&]delivery=/.test(src) ? src + (src.includes("?") ? "&" : "?") + "delivery=email" : src);
export const HSKLIST_RE = /^new-hsk-(\d|7-9)-vocab-list$/;
export const HSK_HUB = "/the-new-hsk-vocabulary-lists-2026";
export const hskListPosts = allPosts.filter((p) => HSKLIST_RE.test(p.slug));
export const posts = allPosts.filter((p) => !ZODIAC_RE.test(p.slug) && !HSKLIST_RE.test(p.slug));
export const postUrl = (slug: string) => {
  const m = slug.match(ZODIAC_RE); if (m) return `/chinese-zodiac/${m[1]}`;
  const h = slug.match(HSKLIST_RE); if (h) return `${HSK_HUB}/hsk-${h[1]}`;
  return `/blog/${slug}`;
};
export const categories: Category[] = read("categories.json");
export const catName = (slug?: string | null) => categories.find((c) => c.slug === slug)?.name ?? "Articles";
const dictWords = new Set<string>(read("dict-words.json"));
const dictChars = new Set<string>(read("dict-chars.json"));
export const dictUrl = (zh: string) => {
  const w = zh.trim();
  if (dictChars.has(w)) return `https://dictionary.mandarinzest.com/${w}/`;
  if (dictWords.has(w)) return `https://dictionary.mandarinzest.com/word/${w}/`;
  return null;
};

// old Odoo links inside articles -> the new addresses (saves a redirect hop)
const oldToNew = new Map<string, string>();
for (const p of allPosts) if (p.old_url) { oldToNew.set(p.old_url, postUrl(p.slug)); try { oldToNew.set(decodeURI(p.old_url), postUrl(p.slug)); } catch {} }
export function fixLinks(html: string) {
  return html.replace(/href="https:\/\/(?:www\.)?mandarinzest\.com(\/blog\/[^"#?]+)([^"]*)"/g, (m, p, rest) => {
    let key = p; try { key = decodeURI(p); } catch {}
    const to = oldToNew.get(p) || oldToNew.get(key);
    return to ? `href="${to}${rest}"` : m;
  });
}

const strip = (h: string) => String(h || "").replace(/<\/?(b|i|u|a|em|strong|span|sup|sub|code)\b[^>]*>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export function textOf(p: Post) {
  return p.blocks.map((b) => [b.html, b.text, b.zh, b.en, ...(b.items || []).map((i: any) => (typeof i === "string" ? i : `${i.q} ${i.a}`)), ...(b.rows || []).flat()].filter(Boolean).map(strip).join(" ")).join(" ");
}
export function readMins(p: Post) { return Math.max(1, Math.round(textOf(p).split(/\s+/).length / 220)); }
/** Google shows about 60 characters: keep the brand only when it fits. */
export const seoTitle = (t: string, brand = "Mandarin Zest") => (t.length + brand.length + 3 <= 62 ? `${t} | ${brand}` : t);
export function excerpt(p: Post, n = 160) {
  const base = p.seo_description || p.excerpt || strip(p.blocks.find((b) => b.t === "p")?.html || "");
  return base.length > n ? base.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : base;
}
export const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
export const anchor = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\u3400-\u9fff]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
export const postBySlug = new Map(allPosts.map((p) => [p.slug, p]));
