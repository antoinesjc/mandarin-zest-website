// After the build: writes dist/_redirects so every old Odoo address keeps working (301 = moved for good).
// Articles redirect from their old_url; the old blog categories and other Odoo pages are listed below.
import fs from "node:fs";
const posts = JSON.parse(fs.readFileSync("data/build/posts.json", "utf8"));
const lines = [
  "# Old Odoo pages",
  "/mandarin-zest-app /app 301",
  "/contactus /contact 301",
  "/contactus-thank-you /contact 301",
  "/mandarin-zest-club-terms-conditions /terms/app-and-club 301",
  "/mandarin-zest-teaching-bootcamp-terms-conditions /terms/bootcamps 301",
  "/terms-and-conditions /terms 301",
  "/privacy-policy /privacy 301",
  "/mandarin-zest-club-trial-session /club 301",
  "/mandarin-zest-club-session-leaders /about-us 301",
  "/freebie-of-the-month /tools 301",
  "/60-days-chinese-learning-challenge /club 301",
  "/new-to-chinese-start-here /app 301",
  "/mandarin-zest-club /club 301",
  "/complete-beginner-bootcamp /bootcamps/complete-beginner-bootcamp 301",
  "/taiwanese-mini-bootcamp /bootcamps/taiwanese-mini-bootcamp 301",
  "/hsk-1-intensive-bootcamp /bootcamps/hsk-1-intensive-bootcamp 301",
  "/blog/our-blog-1 /blog 301",
  "/blog/category/articles /blog 301",
  "/blog/free-resources-2 /blog 301",
  "/blog/category/free-resources /blog 301",
  "/blog/news-updates-3 /about-us#news 301",
  "/blog/category/news /about-us#news 301",
  "/blog/podcast-4 /podcast 301",
  "/blog/category/podcast /podcast 301",
  "/blog/chinese-zodiac-5 /your-zodiac-sign 301",
  "/blog/category/chinese-zodiac /your-zodiac-sign 301",
  "/chinese-zodiac /your-zodiac-sign 301",
  "/hsk-1-characters-stroke-order /stroke-order-information 301",
  "# The old shop is closed: the books live in the app now",
  "/shop /app 301",
  "/shop/* /app 301",
  "# Old Odoo feeds, forum profiles, pages and account links",
  "/blog/feed /rss.xml 301",
  "/blog/:cat/feed /rss.xml 301",
  "/blog/page/* /blog 301",
  "/blog/:cat/page/* /blog 301",
  "/profile/* / 301",
  "/forum/* /club 301",
  "/my /app 301",
  "/my/* /app 301",
  "/web/login https://app.mandarinzest.com 301",
  "/event/* /bootcamps 301",
  "# Old Odoo articles",
];
const enc = (u) => u.split("/").map((s) => encodeURIComponent(decodeURIComponent(s))).join("/");
// the 12 "Year of the …" articles are zodiac sign pages now
const ZOD = /^year-of-the-(rat|ox|tiger|rabbit|dragon|snake|horse|goat|monkey|rooster|dog|pig)$/;
// and the 7 HSK vocab list articles are pages under the HSK lists hub
const HSKL = /^new-hsk-(\d|7-9)-vocab-list$/;
const url = (slug) => { const m = slug.match(ZOD); if (m) return `/chinese-zodiac/${m[1]}`; const h = slug.match(HSKL); return h ? `/the-new-hsk-vocabulary-lists-2026/hsk-${h[1]}` : `/blog/${slug}`; };
for (const p of posts) {
  if (ZOD.test(p.slug) || HSKL.test(p.slug)) lines.push(`/blog/${p.slug} ${url(p.slug)} 301`);
  if (!p.old_url) continue;
  lines.push(`${p.old_url} ${url(p.slug)} 301`);
  const e = enc(p.old_url); if (e !== p.old_url) lines.push(`${e} ${url(p.slug)} 301`);
}
// Cloudflare counts every rule after the first splat/placeholder rule as "dynamic" (limit 100): keep those last.
const dyn = (l) => /\*|\/:[a-z]/i.test(l.split(" ")[0] || "");
const out = [...lines.filter((l) => !dyn(l)), "# Rules with wildcards (kept last)", ...lines.filter(dyn)];
fs.writeFileSync("dist/_redirects", out.join("\n") + "\n");
console.log("_redirects", lines.length, "lines");

// Preview address: an extra "noindex" header on every page, so nothing shows up in Google before the switch.
// The tool files under /tools/ are only shown inside the tool pages (iframes): keep them out of Google.
fs.writeFileSync("dist/_headers", process.env.PREVIEW ? "/*\n  X-Robots-Tag: noindex, nofollow\n" : "/tools/*\n  X-Robots-Tag: noindex\n");

// ---- sitemap.xml: every built page that Google may index (no noindex, canonical pointing at itself) ----
{
  const SITE = "https://www.mandarinzest.com";
  const mod = new Map(posts.map((p) => [`/blog/${p.slug}`, (p.updated_at || p.published_at || "").slice(0, 10)]));
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith(".html") ? [`${d}/${e.name}`] : []));
  const locs = [];
  for (const f of walk("dist")) {
    if (f.startsWith("dist/tools/") || f.startsWith("dist/admin") || f === "dist/404.html") continue;
    const h = fs.readFileSync(f, "utf8").slice(0, 20000);
    if (/<meta name="robots" content="[^"]*noindex/.test(h)) continue;
    const c = h.match(/<link rel="canonical" href="([^"]+)"/);
    const path = "/" + f.slice(5).replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "");
    const self = SITE + (path === "/" ? "/" : path.replace(/\/$/, ""));
    if (c && decodeURI(c[1]) !== decodeURI(self)) continue; // this page points Google at another page
    locs.push([self, mod.get(decodeURI(path)) || ""]);
  }
  locs.sort((a, b) => a[0].localeCompare(b[0]));
  const esc = (s) => s.replace(/&/g, "&amp;");
  fs.writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map(([l, m]) => `<url><loc>${esc(encodeURI(decodeURI(l)))}</loc>${m ? `<lastmod>${m}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
  console.log("sitemap.xml", locs.length, "pages");
}
