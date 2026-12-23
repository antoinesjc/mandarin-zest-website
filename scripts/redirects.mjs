// After the build: writes dist/_redirects so every old Odoo address keeps working (301 = moved for good).
// Articles redirect from their old_url; the old blog categories and other Odoo pages are listed below.
import fs from "node:fs";
const posts = JSON.parse(fs.readFileSync("data/build/posts.json", "utf8"));
const lines = [
  "# Old Odoo blog categories",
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
fs.writeFileSync("dist/_redirects", lines.join("\n") + "\n");
console.log("_redirects", lines.length, "lines");

// Preview address: an extra "noindex" header on every page, so nothing shows up in Google before the switch.
if (process.env.PREVIEW) fs.writeFileSync("dist/_headers", "/*\n  X-Robots-Tag: noindex, nofollow\n");
