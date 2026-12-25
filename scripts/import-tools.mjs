// Copies the free tools from their own repos into public/tools/<slug>/tool.html (+ their files) and restyles them to the website's brand
// (Montserrat + Nunito, the new greens and orange, white-outlined mascots). Run it by hand after a tool changes:
//   WIDGETS=../Mandarin-Zest-Class-Calendar TOOLS_SRC=../tools-src node scripts/import-tools.mjs
// TOOLS_SRC holds clones of: mandarin-zest-hsk-test, writing-sheets, pinyin, learn-bopomofo, stroke_order_finaly,
// chinese_learning_calculator. Files that stay in the widgets repo (PDF downloads, word lists, images) are linked
// to its GitHub Pages address, which keeps working after the move.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const WIDGETS = process.env.WIDGETS || "/home/claude/mandarin-zest-class-calendar";
const SRC = process.env.TOOLS_SRC || "/home/claude/tools-src";
const OUT = path.join(process.cwd(), "public/tools");
const GHP = "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/";

// slug: [source folder, entry file, copy the whole folder?]
const TOOLS = {
  "quick-hsk-level-test": [`${SRC}/mandarin-zest-hsk-test`, "index.html", true],
  "hsk-level-checker-for-texts": [WIDGETS, "hsk-checker.html", false],
  "chinese-learning-calculator": [`${SRC}/chinese_learning_calculator`, "chinese_learning_calculator.html", true],
  "the-new-hsk-vocabulary-lists-2026": [WIDGETS, "hsk-levels.html", false],
  "hsk-words-map": [WIDGETS, "hskmap.html", false],
  "tocfl-vocab-lists-pdf": [WIDGETS, "tocfl-levels.html", false],
  "learn-pinyin": [`${SRC}/pinyin`, "pinyin.html", true],
  "learn-bopomofo-zhuyin": [`${SRC}/learn-bopomofo`, "index.html", true],
  "stroke-order-information": [`${SRC}/stroke_order_finaly`, "stroke_order_finaly.html", true],
  "character-practice-sheets-generator": [`${SRC}/writing-sheets`, "index.html", true],
  "chinese-number-converter": [WIDGETS, "number-converter.html", false],
  "your-zodiac-sign": [WIDGETS, "zodiac-checker.html", false],
  "china-travel-checklist": [`${WIDGETS}/china-checklist`, "index.html", true],
};

// the new illustrations (public/img/...) in place of the old mascots, and per-tool touch-ups
const MASCOTS = {
  "the-new-hsk-vocabulary-lists-2026": [  // each level's list is its own page under the hub now (Dec 2026)
    [/https:\/\/www\.mandarinzest\.com\/blog\/free-resources-2\/new-hsk-(\d|7-9)-vocab-list-\d+/g, "/the-new-hsk-vocabulary-lists-2026/hsk-$1"],
    ["' + l.url + '\" target=\"_blank\" rel=\"noopener\">Open the ' + l.name + ' vocab list ↗</a>", "' + l.url + '\" target=\"_top\">Open the ' + l.name + ' vocab list →</a>"]],
  "quick-hsk-level-test": [["mascot-reading.png", "/img/tools/mz-ready.webp"], ["</body>", "<script src=\"card.js\"></script>\n</body>"]],  // card.js: share card in the new branding
  "chinese-learning-calculator": [["mascot-laptop.png", "/img/club/mz-login.webp"]],
  "learn-pinyin": [["mascot-head.png", "/img/tools/mz-talk.webp"]],
  "learn-bopomofo-zhuyin": [["mascot-head.png", "/img/club/mz-speak.webp"]],
  "stroke-order-information": [["mascot-writing.png", "/img/tools/mz-desk.webp"]],
  "character-practice-sheets-generator": [["mascot-writing.png", "/img/tools/mz-practice.webp"]],
  // each animal links to its sign page on this site (on Odoo it had to be a blog article)
  "your-zodiac-sign": [["function blog(a) { return BLOG + a.post; }", 'function blog(a) { return "/chinese-zodiac/" + a.k; }']],
  "chinese-number-converter": [["numbers/mascot-abacus.png", "/img/tools/mz-abacus.webp"]],
  // the words map had no illustration: add the orange with a map between the intro and the start panel
  "hsk-words-map": [['    <div class="start">', '    <img class="mascot mapm" src="/img/tools/mz-map.webp" alt="" aria-hidden="true">\n    <div class="start">']],
};
// paid PDFs and books are not sold on the new site: take every shop offer out of the tools
const NO_SHOP = {
  "quick-hsk-level-test": [['$("rOffers").innerHTML = est.lv >= 2 ? club + shop : start + shop;', '$("rOffers").innerHTML = est.lv >= 2 ? club : start + club;']],
  "tocfl-vocab-lists-pdf": [
    ["(l.buy ? '<span class=\"paid\">PDF ' + l.buy.price + '</span>' : '')", "''"],
    ['(l.buy ? ", paid list" : ", free list")', '(l.buy ? "" : ", free list")'],
    ["'<a class=\"btn\" href=\"' + l.buy.url + '\" target=\"_blank\" rel=\"noopener\">Get the ' + l.name + ' list · ' + l.buy.price + ' ↗</a>' +\n      '<div class=\"small\">Instant PDF download from our shop. Want to start for free? Novice 1 to Level 4 are free above.</div>'",
     "'<div class=\"small\">The ' + l.name + ' list is not available as a download. Novice 1 to Level 4 are free above.</div>'"],
  ],
};
const NO_SHOP_CSS = "section.bottom > .shop, section.bottom > .promo, section.bottom > a.book { display:none !important; } section.bottom { grid-template-columns:minmax(0,1fr) !important; }";
const EXTRA_CSS = {
  // the new illustration already says 准备好了吗?
  "quick-hsk-level-test": ".mascot-wrap .say { display:none !important; } .mascot-wrap { padding-top:0 !important; }",
  "chinese-number-converter": ".conv .lead, .conv h1 { padding-right:240px !important; } section.mz-hero.conv img.mascot { width:140px !important; top:10px !important; right:34px !important; } @media (max-width:700px) { .conv .lead, .conv h1 { padding-right:100px !important; } .conv .lead { padding-right:0 !important; } }",
  "hsk-words-map": ".hero { grid-template-columns:minmax(0,1.3fr) auto minmax(0,1fr) !important; } .mz-hero img.mapm { width:170px !important; align-self:end; } @media (max-width:900px) { .hero { grid-template-columns:1fr !important; } .mz-hero img.mapm { display:none; } }",
  "learn-pinyin": ".mz-hero .mascot { position:relative !important; } .mz-hero .mascot img { position:static !important; display:block; } .mz-hero .mascot .bubble { z-index:2; }",
  "learn-bopomofo-zhuyin": ".mz-hero .mascot { position:relative !important; } .mz-hero .mascot img { position:static !important; display:block; } .mz-hero .mascot .bubble { z-index:2; }",
};

// old brand → new brand
const COLORS = {
  "#f37a48": "#ec7a36", "#e2632f": "#d9602e", "#f07d1a": "#ec7a36", "#d96a0c": "#d9602e",
  "#1b6f1b": "#2b8a3e", "#e0f4e0": "#e4f1e1", "#e6f1e1": "#e4f1e1", "#eef8ea": "#f3f9f2", "#e3f5de": "#e4f1e1",
  "#fffaf6": "#fffaf5", "#2a2420": "#1f2a24", "#5c4f47": "#5f6b64", "#ecdcd2": "#e6ddd5", "#efe2d9": "#e6ddd5", "#f8dacd": "#fbe3d6",
};
// links to pages that now live on this site
const LINKS = [
  [/https:\/\/www\.mandarinzest\.com\/mandarin-zest-app\b/g, "/app"],
  [/https:\/\/www\.mandarinzest\.com\/mandarin-zest-club\b/g, "/club"],
  [/https:\/\/www\.mandarinzest\.com\/(quick-hsk-level-test|hsk-level-checker-for-texts|chinese-learning-calculator|the-new-hsk-vocabulary-lists-2026|hsk-words-map|tocfl-vocab-lists-pdf|learn-pinyin|learn-bopomofo-zhuyin|stroke-order-information|character-practice-sheets-generator|chinese-number-converter|your-zodiac-sign)\b/g, "/$1"],
  [/https:\/\/antoinesjc\.github\.io\/Mandarin-Zest-Class-Calendar\/china-checklist\/?/g, "/china-travel-checklist"],
];
const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800;900&family=Nunito:ital,wght@0,400;0,600;0,700;0,800;0,900;1,400&display=swap" rel="stylesheet">`;
const BRAND = `<style id="mz-brand">
/* added by the website: brand fonts. Headings and buttons in Montserrat, text in Nunito. */
body { font-family:'Nunito',system-ui,sans-serif; }
h1, h2, h3, h4, button, .btn, .eyebrow, .eb { font-family:'Montserrat','Noto Sans SC',system-ui,sans-serif !important; }
h1 { letter-spacing:-.4px; }
/* as wide as the website's pages */
.app, body > .wrap { max-width:1180px !important; }
/* the page already ends with an app banner: none at the top of the tool */
.appbar, section.cta { display:none !important; }

/* ---- one look for every tool (they were made at different times) ---- */
/* the top of each tool (marked mz-hero by the script below) */
.mz-hero { background:radial-gradient(700px 300px at 85% 20%, #e4f1e1 0, rgba(228,241,225,0) 70%), #fdf1ea !important; border:0 !important; border-radius:28px !important; box-shadow:none !important; padding:34px 40px !important; }
.mz-hero h1 { font:900 clamp(30px,3.6vw,46px)/1.08 'Montserrat',sans-serif !important; color:#173f17 !important; margin:0 0 12px !important; letter-spacing:-.6px !important; }
.mz-hero h1 em { font-style:normal; color:#ec7a36 !important; }
.mz-hero h1 + p, .mz-hero .lead, .mz-hero .hero-txt > p, .mz-hero .hero-text > p { font-size:18px !important; line-height:1.6 !important; color:#3e4a43 !important; max-width:640px; }
.mz-hero img.mascot, .mz-hero .mascot img, .mz-hero .mascot-wrap img, .mz-hero > img, .mz-hero img[src^="/img/"] { width:200px !important; height:auto !important; max-width:none; }
.mz-hero .mascot { width:auto !important; height:auto !important; }
@media (max-width:700px) {
  .mz-hero { padding:22px 20px !important; border-radius:22px !important; }
  .mz-hero img.mascot, .mz-hero .mascot img, .mz-hero .mascot-wrap img, .mz-hero > img, .mz-hero img[src^="/img/"] { width:96px !important; }
}
/* cards, buttons, fields, headings */
.card:not(.mz-hero) { background:#fff; border:1.5px solid #e6ddd5 !important; border-radius:24px !important; box-shadow:none !important; }
.btn, button.primary, .cta-btn { border-radius:999px !important; font-family:'Montserrat',sans-serif !important; font-weight:800 !important; }
input[type=text], input[type=email], input[type=number], input[type=date], input:not([type]), select, textarea { border:1.5px solid #e6ddd5; border-radius:14px; font-family:'Nunito',sans-serif; }
input:focus, select:focus, textarea:focus { outline:none; border-color:#ec7a36 !important; box-shadow:0 0 0 3px rgba(236,122,54,.18) !important; }
h2 { color:#173f17; font-weight:800; letter-spacing:-.2px; }
.zh, [lang^="zh"] { font-family:'Noto Sans SC','Noto Sans TC','PingFang SC',sans-serif; }
</style>`;
// links: other sites open in a new tab, pages of this site replace the whole page (not just the frame)
const LINKJS = `<script id="mz-hero">
// /tools/x/tool(.html) → /x ; /tools/x/guides/y(.html) → /x/guides/y
function mzPage(p) {
  if (p.indexOf("/tools/") === 0) p = p.slice(6);
  if (p.slice(-5) === ".html") p = p.slice(0, -5);
  if (p.slice(-5) === "/tool") p = p.slice(0, -5);
  return p;
}
// opened on its own (not inside the website's page)? Go to the website's page for it, with the menu and footer
(function () {
  if (window.top !== window) return;
  var p = mzPage(location.pathname);
  location.replace(p + location.search + location.hash);
})();
// mark the top of the tool (the block holding its title) so every tool's top looks the same
document.addEventListener("DOMContentLoaded", function () {
  var h = document.querySelector("h1"); if (!h) return;
  var top = h.closest(".hero, .top, section, .card"); if (top && top !== document.body) top.classList.add("mz-hero");
});
</script>
<script id="mz-links">
// links: other sites open in a new tab; pages of this site (other tools, the checklist's guides) open as full website pages
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("a[href]"); if (!a || a.hasAttribute("download")) return;
  var h = a.getAttribute("href"); if (!h || h.charAt(0) === "#" || /^(javascript|mailto|tel|blob|data):/i.test(h)) return;
  var u; try { u = new URL(h, location.href); } catch (x) { return; }
  if (u.origin !== location.origin) { a.target = "_blank"; a.rel = "noopener"; return; }
  // a page of this site meant for a new tab (the checklist's guides): open its website page there
  if (a.target === "_blank") { a.href = mzPage(u.pathname) + u.search + u.hash; return; }
  e.preventDefault();
  var p = mzPage(u.pathname);
  window.top.location.href = p + u.search + u.hash;
}, true);
</script>`;

function restyle(html, fromWidgets, slug) {
  // no "Free tool · …" line above the titles
  html = html.replace(/<(div|p) class="(?:eyebrow|eb)"[^>]*>\s*(?:Free tool\b|FREE ·|Chinese zodiac ·)[\s\S]*?<\/\1>\s*/g, "");
  for (const [a, b] of MASCOTS[slug] || []) html = typeof a === "string" ? html.split(a).join(b) : html.replace(a, b);
  for (const [a, b] of NO_SHOP[slug] || []) { if (!html.includes(a)) throw new Error(`${slug}: shop patch not found`); html = html.split(a).join(b); }
  html = html.replace(/<\/head>/i, `<style id="mz-noshop">${NO_SHOP_CSS}</style>\n</head>`);
  if (EXTRA_CSS[slug]) html = html.replace(/<\/head>/i, `<style id="mz-tool">${EXTRA_CSS[slug]}</style>\n</head>`);
  for (const [a, b] of Object.entries(COLORS)) html = html.replace(new RegExp(a, "gi"), b);
  html = html.replace(/'Outfit'/g, "'Nunito'").replace(/"Outfit"/g, '"Nunito"').replace(/\bOutfit,/g, "Nunito,")
    .replace(/'Nunito Sans'/g, "'Nunito'").replace(/'Baloo 2'/g, "'Montserrat'")
    .replace(/family=Outfit:wght@[0-9;]+&?/g, "").replace(/px Outfit\b/g, "px Montserrat");
  for (const [re, to] of LINKS) html = html.replace(re, to);
  // the tool's page is tool.html, not index.html: Cloudflare serves /tools/x/ as /tools/x (no slash), which would
  // break relative paths, while /tools/x/tool.html becomes /tools/x/tool and keeps them working
  // sign-ups from the tool's email form also go to the website's email list (dashboard › Email), see mk-capture.js in the widgets repo
  if (/script\.google\.com\/macros\/s\/AKfycb(wPWbx4|zI5QAO)/.test(html) && !html.includes("mk-capture.js")) {
    const i = html.indexOf("<script");
    if (i > 0) html = html.slice(0, i) + `<script src="${GHP}mk-capture.js"></script>\n` + html.slice(i);
  }
  // on this site the free PDFs go out by email instead of downloading (pdf-by-email.js in the widgets repo)
  if (["the-new-hsk-vocabulary-lists-2026", "tocfl-vocab-lists-pdf", "your-zodiac-sign", "china-travel-checklist"].includes(slug) && !html.includes("pdf-by-email.js"))
    html = html.replace(`<script src="${GHP}mk-capture.js"></script>\n`, (m) => m + `<script src="${GHP}pdf-by-email.js" data-mode="email"></script>\n`);
  html = html.replace(/href="\.\.\/index\.html"/g, 'href="../tool.html"').replace(/(["'])\.\.\/brand\//g, `$1${GHP}brand/`);
  if (fromWidgets) html = html.replace(/(["'(`])(downloads|zodiac|numbers|app|hskmap|img|banners)\//g, `$1${GHP}$2/`);
  if (!html.includes('id="mz-brand"')) html = html.replace(/<\/head>/i, `${FONTS}\n${BRAND}\n${LINKJS}\n<meta name="robots" content="noindex">\n</head>`);
  return html;
}

// a white outline around the mascots, like the website's illustrations
function outline(file) {
  try {
    execSync(`python3 - "${file}" <<'EOF'
import sys
from PIL import Image, ImageFilter
p=sys.argv[1]; im=Image.open(p).convert('RGBA'); r=max(4, round(min(im.size)/60)); pad=r+3
big=Image.new('RGBA',(im.width+2*pad,im.height+2*pad),(0,0,0,0)); big.paste(im,(pad,pad),im)
a=big.split()[3].point(lambda v:255 if v>40 else 0)
for _ in range(r): a=a.filter(ImageFilter.MaxFilter(3))
a=a.filter(ImageFilter.GaussianBlur(0.8)); w=Image.new('RGBA',big.size,(255,255,255,0)); w.putalpha(a); w.alpha_composite(big)
w=w.resize((im.width, round(im.width*w.height/w.width)), Image.LANCZOS); w.save(p, optimize=False)
EOF`, { stdio: "ignore" });
  } catch {}
}

fs.rmSync(OUT, { recursive: true, force: true });
for (const [slug, [dir, entry, whole]] of Object.entries(TOOLS)) {
  const dest = path.join(OUT, slug); fs.mkdirSync(dest, { recursive: true });
  if (whole) {
    for (const f of fs.readdirSync(dir)) {
      if ([".git", "README.md", "apps-script", "_config.yml", ".nojekyll", "build_guides.py"].includes(f)) continue;
      fs.cpSync(path.join(dir, f), path.join(dest, f === entry ? "tool.html" : f), { recursive: true });
    }
  } else fs.copyFileSync(path.join(dir, entry), path.join(dest, "tool.html"));
  // restyle every page of the tool (the China checklist has guide pages and a shared style.css)
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(dest)) {
    if (f.endsWith(".html")) fs.writeFileSync(f, restyle(fs.readFileSync(f, "utf8"), !whole, slug));
    else if (f.endsWith(".css")) { let c = fs.readFileSync(f, "utf8"); for (const [a, b] of Object.entries(COLORS)) c = c.replace(new RegExp(a, "gi"), b); fs.writeFileSync(f, c.replace(/'Outfit'/g, "'Nunito'")); }
    else if (/mascot[^/]*\.png$/.test(f)) { if ((MASCOTS[slug] || []).some(([a]) => f.endsWith(a))) fs.rmSync(f); else outline(f); }
  }
  // files kept with this script (e.g. the HSK test's share card), copied in after each import
  const extra = path.join(path.dirname(new URL(import.meta.url).pathname), "tool-extras", slug);
  if (fs.existsSync(extra)) fs.cpSync(extra, dest, { recursive: true });
  console.log("tool", slug);
}
