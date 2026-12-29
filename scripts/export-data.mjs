// Gets what the site is built from into data/build/*.json: published articles, categories, and the dictionary's
// word list (to link vocabulary to dictionary pages). Reads the live database with the public publishable key,
// so only published rows are visible. OFFLINE=1 npm run build: uses the sample files in data/ instead.
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "data/build");
fs.mkdirSync(OUT, { recursive: true });
const URL_ = process.env.OFFLINE ? "" : process.env.PUBLIC_SUPABASE_URL || "https://eypehvhcqzhwssydvrhn.supabase.co";
const KEY = process.env.OFFLINE ? "" : process.env.PUBLIC_SUPABASE_KEY || "sb_publishable_sFnX5WLyN96IvLDDRY96mw_6dJaG6BG";
const save = (name, rows) => { fs.writeFileSync(path.join(OUT, name + ".json"), JSON.stringify(rows)); console.log(name, rows.length); };

async function all(table, select, filter = "", order = "") {
  const rows = [], size = 1000;
  for (let from = 0; ; from += size) {
    const r = await fetch(`${URL_}/rest/v1/${table}?select=${select}${filter}${order ? "&order=" + order : ""}`, { headers: { apikey: KEY, Range: `${from}-${from + size - 1}` } });
    if (!r.ok) throw new Error(`${table}: ${r.status} ${await r.text()}`);
    const page = await r.json(); rows.push(...page);
    if (page.length < size) return rows;
  }
}

if (URL_ && KEY) {
  // the database only returns published articles whose date has come (scheduled ones appear on the first build after)
  save("posts", await all("site_posts", "slug,title,subtitle,category,tags,status,published_at,updated_at,author,cover_url,cover_alt,excerpt,seo_title,seo_description,blocks,old_url", "", "published_at.desc"));
  save("categories", await all("site_categories", "*", "", "sort"));
  save("dict-words", (await all("dict_words", "simplified", "&published=is.true", "id")).map((w) => w.simplified));
  save("dict-chars", (await all("dict_characters", "char", "&published=is.true", "char")).map((c) => c.char));
  save("site-bootcamps", await all("site_bootcamps", "*", "", "sort"));
  save("app-news", await all("app_news", "id,title,text,icon,added_on", "&published=is.true&limit=12", "added_on.desc,id.desc"));
} else {
  console.log("OFFLINE: building from the sample files in data/");
  const read = (f) => JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", f), "utf8"));
  save("posts", read("posts.json").filter((p) => p.status === "published"));
  save("categories", read("categories.json"));
  save("dict-words", []); save("dict-chars", []);
  save("site-bootcamps", read("site-bootcamps.json"));
  save("app-news", read("app-news.json"));
}

// Homepage data from the widgets repo (the same files the current site's widgets read): bootcamps and Club hosts.
const RAW = "https://raw.githubusercontent.com/antoinesjc/Mandarin-Zest-Class-Calendar/main/";
for (const f of ["bootcamps", "hosts"]) {
  let data;
  if (!process.env.OFFLINE) { try { const r = await fetch(RAW + f + ".json"); if (r.ok) data = await r.json(); } catch {} }
  if (!data) data = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", f + ".json"), "utf8"));
  fs.writeFileSync(path.join(OUT, f + ".json"), JSON.stringify(data)); console.log(f, "ok");
}
