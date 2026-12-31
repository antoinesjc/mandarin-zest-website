// Website dashboard (mandarinzest.com/admin): stats, contact messages, and writing/publishing blog articles.
// Sign in with the Club app's email code; the database only accepts changes from Club admins.
// Articles are saved in Supabase (site_posts). "Publish changes" rebuilds the public site on Cloudflare.
import { createClient } from "@supabase/supabase-js";
import { pinyin } from "pinyin-pro";
import { bootcampList, bootcampEditor } from "./admin-bootcamps";
import { bcPeople } from "./admin-bc-people";
import { trialsView } from "./admin-trials";
import { statsView, messagesView } from "./admin-stats";
import { emailView } from "./admin-email";
import { crmView } from "./admin-crm";
import { agentView, agentFloat } from "./admin-agent";

const W = window as any;
const sb = createClient(W.MZ.sbUrl, W.MZ.sbKey, { auth: { storageKey: "mz-site-admin" } });
const $ = (id: string) => document.getElementById(id)!;
const view = $("view");
const esc = (s: any) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const IMG_BASE = `${W.MZ.sbUrl}/storage/v1/object/public/site-images/`;
const SITE = location.origin;

function toast(t: string, bad = false) {
  const el = $("toast"); el.textContent = t; el.className = "toast show" + (bad ? " err" : "");
  clearTimeout((el as any)._t); (el as any)._t = setTimeout(() => (el.className = "toast"), 2600);
}

/* ---------------- sign in ---------------- */
let email = "";
$("emailForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  email = String(new FormData(e.target as HTMLFormElement).get("email")).trim().toLowerCase();
  $("loginMsg").textContent = "Sending…";
  const r = await fetch(`${W.MZ.sbUrl}/functions/v1/send-code`, { method: "POST", headers: { "Content-Type": "application/json", apikey: W.MZ.sbKey }, body: JSON.stringify({ email }) });
  const b = await r.json().catch(() => ({}));
  if (b.ok || b.reason === "wait") { $("codeForm").hidden = false; $("loginMsg").textContent = "Check your inbox for the code."; }
  else $("loginMsg").textContent = b.reason === "not_member" ? "This email isn't on the Mandarin Zest list." : "Couldn't send the code. Try again in a minute.";
});
$("codeForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const token = String(new FormData(e.target as HTMLFormElement).get("code")).trim();
  const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (error) { $("loginMsg").textContent = "That code didn't work. Check it and try again."; return; }
  start();
});
$("logout").addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });

async function start() {
  const { data } = await sb.auth.getSession();
  if (!data.session) { $("login").hidden = false; $("app").hidden = true; return; }
  const { data: admin } = await sb.rpc("site_is_admin");
  if (!admin) { $("login").hidden = false; $("loginMsg").textContent = "This account isn't an admin."; await sb.auth.signOut(); return; }
  $("login").hidden = true; $("app").hidden = false; $("who").textContent = data.session.user.email || "";
  await loadMeta();
  route();
}
window.addEventListener("hashchange", route);
document.querySelector(".side")!.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-view]"); if (b) location.hash = b.dataset.view!;
});
let lastHash = "";
function route() {
  if (dirty && !confirm("You have unsaved changes. Leave anyway?")) { history.replaceState(null, "", "#" + lastHash); return; }
  dirty = false;
  const h = location.hash.slice(1) || "stats";
  lastHash = h;
  document.querySelectorAll<HTMLElement>(".nv[data-view]").forEach((n) => n.classList.toggle("on", h.startsWith(n.dataset.view!) || (h.startsWith("edit") && n.dataset.view === "list") || ((h.startsWith("bootcamp-") || h.startsWith("bcpeople-")) && n.dataset.view === "bootcamps")));
  const ctx = { sb, view, toast, esc, pickImage, publishSite, abs, crmBadge, bcBadge, trBadge, setDirty: (d: boolean) => { dirty = d; } };
  agentFloat(ctx); // the floating "Ask" button, on every page (31 Dec 2026)
  if (h === "agent") return agentView(ctx);
  if (h === "bootcamps") return bootcampList(ctx);
  if (h.startsWith("bootcamp-")) return bootcampEditor(ctx, h.slice(9));
  if (h.startsWith("bcpeople-")) return bcPeople(ctx, h.slice(9));
  if (h === "trials") return trialsView(ctx);
  if (h.startsWith("edit-")) return editor(h.slice(5));
  if (h === "images") return images();
  // 31 Dec 2026: website stats and members are separate menu items; messages live in the CRM
  if (h === "stats-app" || h === "stats-members") { location.hash = h === "stats-app" ? "members-app" : "members"; return; }
  if (h === "messages") { location.hash = "crm-messages"; return; }
  if (h === "stats") return statsView(ctx, "web");
  if (h === "members" || h === "members-app" || h === "members-list") return statsView(ctx, h === "members-app" ? "app" : h === "members-list" ? "list" : "mem");
  if (h === "crm-messages") return messagesView(ctx);
  if (h === "email" || h.startsWith("email-")) return emailView(ctx, h);
  if (h === "crm" || h.startsWith("crm-")) return crmView(ctx, h);
  if (h !== "list") { location.hash = "stats"; return; }
  return list();
}

/* ---------------- shared data ---------------- */
type Post = Record<string, any>;
let cats: { slug: string; name: string }[] = [];
let titles: { slug: string; title: string }[] = [];
async function loadMeta() {
  const [{ data: c }, { data: t }] = await Promise.all([
    sb.from("site_categories").select("slug,name").order("sort"),
    sb.from("site_posts").select("slug,title").order("published_at", { ascending: false }),
  ]);
  cats = c || []; titles = t || [];
  $("nPosts").textContent = String(titles.length);
  const { count } = await sb.from("site_messages").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 14 * 864e5).toISOString());
  $("nMsg").textContent = count ? String(count) : "";
  crmBadge();
  bcBadge();
  trBadge();
}
// "!" on the Club trials menu while a new trial booking has a problem (second trial, no session, missing details)
export async function trBadge() {
  const { count } = await sb.from("site_trials").select("session_id", { count: "exact", head: true }).eq("unseen", true);
  const n = $("nTr"); if (!n) return; n.hidden = !count; n.title = count ? `${count} trial booking${count > 1 ? "s" : ""} to check` : "";
}
// "!" on the Bootcamps menu while someone who paid for a bootcamp hasn't been seen yet on its Participants page
export async function bcBadge() {
  const { count } = await sb.from("site_bc_people").select("id", { count: "exact", head: true }).eq("unseen", true);
  const n = $("nBc"); if (!n) return; n.hidden = !count; n.title = count ? `${count} new bootcamp participant${count > 1 ? "s" : ""}` : "";
}
// "!" on the CRM menu while someone who applied through the website form hasn't been opened yet
export async function crmBadge() {
  const { count } = await sb.from("site_crm_people").select("id", { count: "exact", head: true }).eq("unseen", true);
  const n = $("nCrm"); n.hidden = !count; n.title = count ? `${count} new from the website form` : "";
}
const catName = (s: string) => cats.find((c) => c.slug === s)?.name || s || "";
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const slugify = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90).replace(/-+$/, "");

/* ---------------- publish (rebuild the site) ---------------- */
async function publishSite(btn?: HTMLButtonElement) {
  if (btn) btn.disabled = true;
  const { data, error } = await sb.functions.invoke("site-publish", { body: {} });
  if (btn) btn.disabled = false;
  if (error || !data?.ok) toast(data?.error || "The build couldn't start.", true);
  else toast("Build started: the site updates in about 3–5 minutes.");
}

/* ---------------- articles list ---------------- */
async function list() {
  view.innerHTML = `<p class="note">Loading…</p>`;
  const { data, error } = await sb.from("site_posts").select("id,slug,title,category,status,published_at,cover_url,updated_at").order("published_at", { ascending: false, nullsFirst: true });
  if (error) { view.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  const posts = data || [];
  const now = Date.now();
  const st = (p: Post) => (p.status !== "draft" && p.published_at && Date.parse(p.published_at) > now ? "scheduled" : p.status);
  const n = (s: string) => posts.filter((p) => st(p) === s).length;
  view.innerHTML = `
    <div class="bar"><h1>Articles</h1><span class="grow"></span>
      <button class="btn alt" type="button" id="pubAll">Publish changes</button>
      <a class="btn" href="#edit-new">+ New article</a></div>
    <div class="stats">
      <div class="stat"><b>${n("published")}</b><span>Published</span></div>
      <div class="stat"><b>${n("draft")}</b><span>Drafts</span></div>
      <div class="stat"><b>${n("scheduled")}</b><span>Scheduled</span></div>
      <div class="stat"><b>${fmt(posts.find((p) => st(p) === "published")?.published_at)}</b><span>Latest article</span></div>
    </div>
    <div class="filters">
      <input id="q" type="search" placeholder="Search titles and addresses…" aria-label="Search">
      <select id="fs" aria-label="Status"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option></select>
      <select id="fc" aria-label="Category"><option value="">All categories</option>${cats.map((c) => `<option value="${c.slug}">${esc(c.name)}</option>`).join("")}</select>
    </div>
    <div class="list" id="rows"></div>
    <p class="note" style="margin-top:12px">Saving an article stores it right away. Press <b>Publish changes</b> (or Publish in the editor) to update the public website; it also rebuilds by itself every night, which publishes scheduled articles.</p>`;
  const draw = () => {
    const q = ($("q") as HTMLInputElement).value.toLowerCase().trim(), fs = ($("fs") as HTMLSelectElement).value, fc = ($("fc") as HTMLSelectElement).value;
    const rows = posts.filter((p) => (!q || (p.title + " " + p.slug).toLowerCase().includes(q)) && (!fs || st(p) === fs) && (!fc || p.category === fc));
    $("rows").innerHTML = `<div class="row head"><span></span><span>Title</span><span>Category</span><span>Status</span><span>Date</span></div>` +
      (rows.map((p) => `<div class="row" data-id="${p.id}" tabindex="0" role="link">
        ${p.cover_url ? `<img src="${esc(abs(p.cover_url))}" alt="" loading="lazy">` : `<img alt="">`}
        <span><span class="t">${esc(p.title)}</span><span class="u">/blog/${esc(p.slug)}</span></span>
        <span class="c">${esc(catName(p.category))}</span><span><span class="pill s-${st(p)}">${st(p)}</span></span><span class="d">${fmt(p.published_at)}</span></div>`).join("") ||
        `<div class="row"><span></span><span class="u">No articles match.</span></div>`);
  };
  ["q", "fs", "fc"].forEach((i) => $(i).addEventListener("input", draw)); draw();
  $("rows").addEventListener("click", (e) => { const r = (e.target as HTMLElement).closest<HTMLElement>("[data-id]"); if (r) location.hash = "edit-" + r.dataset.id; });
  $("rows").addEventListener("keydown", (e) => { const r = (e.target as HTMLElement).closest<HTMLElement>("[data-id]"); if (r && (e as KeyboardEvent).key === "Enter") location.hash = "edit-" + r.dataset.id; });
  $("pubAll").addEventListener("click", (e) => publishSite(e.currentTarget as HTMLButtonElement));
}
// images imported from Odoo live on the website itself (/media/...); new uploads live in Supabase storage
const abs = (u: string) => (u?.startsWith("/") ? (location.hostname === "localhost" || location.hostname.endsWith("mandarinzest.com") ? u : "https://www.mandarinzest.com" + u) : u);

/* ---------------- inline text: keep bold, italic, links ---------------- */
function cleanInline(html: string) {
  const box = document.createElement("div"); box.innerHTML = html;
  const walk = (el: Element): string => [...el.childNodes].map((n) => {
    if (n.nodeType === 3) return esc(n.textContent || "").replace(/\u00a0/g, " ");
    if (n.nodeType !== 1) return "";
    const e = n as HTMLElement, tag = e.tagName;
    if (tag === "BR") return "<br>";
    const inner = walk(e);
    if (tag === "B" || tag === "STRONG") return inner.trim() ? `<b>${inner}</b>` : inner;
    if (tag === "I" || tag === "EM") return inner.trim() ? `<i>${inner}</i>` : inner;
    if (tag === "U") return `<u>${inner}</u>`;
    if (tag === "A") return e.getAttribute("href") ? `<a href="${esc(e.getAttribute("href"))}">${inner}</a>` : inner;
    if (tag === "DIV" || tag === "P") return inner + "<br>";
    return inner;
  }).join("");
  return walk(box).replace(/(<br>)+$/, "").replace(/\s+/g, " ").trim();
}
// paste as plain text (no styles from Word or Google Docs), but keep line breaks
document.addEventListener("paste", (e) => {
  const t = e.target as HTMLElement;
  if (!t.closest?.("[contenteditable]")) return;
  e.preventDefault();
  const text = e.clipboardData?.getData("text/plain") || "";
  document.execCommand("insertText", false, text);
});

/* ---------------- editor ---------------- */
let cur: Post | null = null, dirty = false, saving = false, timer: any = 0;
const BLOCKS: Record<string, string> = { p: "Paragraph", h2: "Heading", h3: "Subheading", img: "Image", ex: "Chinese example", vocab: "Vocabulary table", table: "Table", list: "List", tip: "Tip", quote: "Quote", faq: "FAQ", cta: "App banner", widget: "Widget", youtube: "YouTube", readnext: "Read next", hr: "Divider", gallery: "Gallery", html: "HTML" };
const ADD = ["p", "h2", "h3", "img", "ex", "vocab", "table", "list", "tip", "quote", "faq", "cta", "widget", "youtube", "readnext", "hr"];
const fresh = (t: string): any => ({ p: { t, html: "" }, h2: { t, text: "" }, h3: { t, text: "" }, img: { t, src: "", alt: "", caption: "" }, ex: { t, zh: "", py: "", en: "" },
  vocab: { t, rows: [["", "", ""]] }, table: { t, head: true, rows: [["", ""], ["", ""]] }, list: { t, ordered: false, items: [""] }, tip: { t, html: "" }, quote: { t, html: "" },
  faq: { t, items: [{ q: "", a: "" }] }, cta: { t, kind: "app" }, widget: { t, src: "", title: "", style: "height:420px" }, youtube: { t, id: "" }, readnext: { t, slug: "" }, hr: { t }, gallery: { t, images: [] }, html: { t, html: "" } }[t]);
const py = (zh: string) => { const s = pinyin(zh, { toneType: "symbol", nonZh: "consecutive" }).replace(/\s+([，。！？、；：,.!?;:])/g, "$1").replace(/[，、]/g, ",").replace(/。/g, ".").replace(/！/g, "!").replace(/？/g, "?").replace(/；/g, ";").replace(/：/g, ":").replace(/([,.!?;:])(?=\S)/g, "$1 "); return s.charAt(0).toUpperCase() + s.slice(1); };

async function editor(id: string) {
  view.innerHTML = `<p class="note">Loading…</p>`;
  if (id === "new") cur = { id: null, title: "", subtitle: "", slug: "", category: cats[0]?.slug || "articles", tags: [], status: "draft", published_at: null, author: "", cover_url: "", cover_alt: "", excerpt: "", seo_title: "", seo_description: "", blocks: [fresh("p")], old_url: null };
  else {
    const { data, error } = await sb.from("site_posts").select("*").eq("id", id).maybeSingle();
    if (error || !data) { view.innerHTML = `<p class="msg">Couldn't open this article.</p>`; return; }
    cur = data;
  }
  const p = cur!;
  view.innerHTML = `
    <div class="bar"><a class="btn alt sm" href="#list">← Articles</a><span class="grow"></span>
      <span class="note" id="saved">${p.id ? "Saved" : "Not saved yet"}</span>
      <button class="btn alt sm" type="button" id="bPrev">Preview</button>
      <button class="btn alt sm" type="button" id="bSave">Save</button>
      <button class="btn green sm" type="button" id="bPub">${p.status === "published" ? "Update on site" : "Publish"}</button></div>
    <div class="ed">
      <div class="paper">
        <textarea class="ttl" id="fTitle" rows="1" placeholder="Article title" aria-label="Title">${esc(p.title)}</textarea>
        <input class="subt" id="fSub" placeholder="Subtitle (optional)" aria-label="Subtitle" value="${esc(p.subtitle || "")}">
        <div class="info" id="info"></div>
        <div id="blocks"></div>
        <div class="adder"><b>Add a block</b>${ADD.map((t) => `<button type="button" data-add="${t}">${BLOCKS[t]}</button>`).join("")}</div>
      </div>
      <aside class="panel">
        <div class="seg" id="fStatus">${["draft", "scheduled", "published"].map((s) => `<button type="button" data-s="${s}" class="${p.status === s ? "on" : ""}">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}</div>
        <div class="fld" id="whenBox"><label for="fWhen">Publication date</label><input type="datetime-local" id="fWhen" value="${p.published_at ? toLocal(p.published_at) : ""}"></div>
        <div class="coverp" id="fCover" title="Choose a cover image">${p.cover_url ? `<img src="${esc(abs(p.cover_url))}" alt="">` : "Cover image: click to choose"}</div>
        <div class="fld"><label for="fCoverAlt">Cover description (for Google and screen readers)</label><input id="fCoverAlt" value="${esc(p.cover_alt || "")}"></div>
        <div class="fld"><label for="fCat">Category</label><select id="fCat">${cats.map((c) => `<option value="${c.slug}" ${c.slug === p.category ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="fld"><label for="fTags">Tags (comma-separated)</label><input id="fTags" value="${esc((p.tags || []).join(", "))}"></div>
        <div class="fld"><label for="fAuthor">Author</label><input id="fAuthor" value="${esc(p.author || "")}" placeholder="Mandarin Zest"></div>
        <h3>SEO</h3>
        <div class="fld"><label for="fSlug">Address <span class="note">/blog/…</span></label><input id="fSlug" value="${esc(p.slug)}"></div>
        <div class="fld"><label for="fSeoT">Google title <span class="cnt" id="cT"></span></label><input id="fSeoT" value="${esc(p.seo_title || "")}" placeholder="Uses the article title if empty"></div>
        <div class="fld"><label for="fSeoD">Meta description <span class="cnt" id="cD"></span></label><textarea id="fSeoD" placeholder="Uses the start of the article if empty">${esc(p.seo_description || "")}</textarea></div>
        <div class="gp" aria-label="Google preview"><div class="u">mandarinzest.com › blog › <span id="gS"></span></div><div class="t" id="gT"></div><div class="d" id="gD"></div></div>
        ${p.old_url ? `<p class="note"><b>Old Odoo address:</b> ${esc(p.old_url)}<br>It redirects here automatically.</p>` : ""}
        ${p.id ? `<button class="btn alt sm" type="button" id="bDel" style="align-self:flex-start;color:#b4401a">Delete article</button>` : ""}
      </aside>
    </div>`;
  drawBlocks();
  const fTitle = $("fTitle") as HTMLTextAreaElement;
  const grow = () => { fTitle.style.height = "auto"; fTitle.style.height = fTitle.scrollHeight + "px"; };
  grow();
  fTitle.addEventListener("input", () => { grow(); if (!p.id && !slugTouched) ($("fSlug") as HTMLInputElement).value = slugify(fTitle.value); });
  let slugTouched = !!p.id;
  $("fSlug").addEventListener("input", () => (slugTouched = true));
  view.querySelector(".panel")!.addEventListener("input", () => seo());
  view.addEventListener("input", () => touch());
  view.addEventListener("change", () => touch());
  $("fStatus").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-s]"); if (!b) return;
    $("fStatus").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    if (b.dataset.s !== "draft" && !($("fWhen") as HTMLInputElement).value) ($("fWhen") as HTMLInputElement).value = toLocal(new Date().toISOString());
    touch();
  });
  $("fCover").addEventListener("click", () => pickImage((u) => { $("fCover").innerHTML = `<img src="${esc(abs(u))}" alt="">`; (p as any)._cover = u; touch(); }));
  view.querySelector(".adder")!.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-add]"); if (b) { collect(); p.blocks.push(fresh(b.dataset.add!)); drawBlocks(); touch(); focusBlock(p.blocks.length - 1); } });
  $("bSave").addEventListener("click", () => save());
  $("bPub").addEventListener("click", async (e) => {
    const s = $("fStatus").querySelector(".on") as HTMLElement;
    if (s.dataset.s === "draft") { $("fStatus").querySelector<HTMLElement>('[data-s="published"]')!.click(); }
    if (await save()) publishSite(e.currentTarget as HTMLButtonElement);
  });
  $("bPrev").addEventListener("click", () => { collect(); preview(); });
  $("bDel")?.addEventListener("click", async () => {
    if (!confirm(`Delete "${p.title}" for good? It disappears from the website at the next publish. This can't be undone.`)) return;
    const { error } = await sb.from("site_posts").delete().eq("id", p.id);
    if (error) return toast(error.message, true);
    dirty = false; toast("Article deleted."); await loadMeta(); location.hash = "list";
  });
  document.onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "s" && location.hash.startsWith("#edit")) { e.preventDefault(); save(); } };
  seo();
}
const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
let focusIdx = -1;
const focusBlock = (i: number) => setTimeout(() => (document.querySelector(`[data-i="${i}"] [contenteditable], [data-i="${i}"] input, [data-i="${i}"] textarea`) as HTMLElement)?.focus(), 30);

function touch() {
  dirty = true; $("saved").textContent = "Unsaved changes";
  clearTimeout(timer);
  if (cur?.id) timer = setTimeout(() => save(true), 2500); // autosave existing articles
  info();
}
function info() {
  if (!cur) return;
  const words = (view.querySelector("#blocks") as HTMLElement).innerText.split(/\s+/).filter(Boolean).length;
  $("info").textContent = `${cur.status === "published" ? "Published" : cur.status === "scheduled" ? "Scheduled" : "Draft"} · ${words.toLocaleString()} words · ${Math.max(1, Math.round(words / 220))} min read`;
}
function seo() {
  const t = ($("fSeoT") as HTMLInputElement).value || ($("fTitle") as HTMLTextAreaElement).value + " | Mandarin Zest";
  const d = ($("fSeoD") as HTMLTextAreaElement).value;
  const ct = $("cT"), cd = $("cD");
  ct.textContent = `${t.length} / 60`; ct.className = "cnt " + (t.length <= 60 ? "ok" : "bad");
  cd.textContent = d ? `${d.length} / 155` : "auto"; cd.className = "cnt " + (!d || (d.length >= 70 && d.length <= 158) ? "ok" : "bad");
  $("gT").textContent = t; $("gD").textContent = d || "(the start of the article)"; $("gS").textContent = ($("fSlug") as HTMLInputElement).value;
  info();
}

/* blocks: draw, read back, tools */
function drawBlocks() {
  const p = cur!;
  $("blocks").innerHTML = p.blocks.map((b: any, i: number) => `<div class="blk" data-i="${i}">
      <div class="tools"><button type="button" data-act="up" title="Move up">↑</button><button type="button" data-act="down" title="Move down">↓</button><button type="button" data-act="dup" title="Duplicate">⧉</button><button type="button" data-act="del" title="Delete">✕</button></div>
      ${blockHTML(b, i)}</div><div class="ins" data-after="${i}"><button type="button" data-insmenu="${i}">+ add here</button></div>`).join("");
  wire();
}
function ce(html: string, ph = "Write here…", cls = "ce-p") { return `<div class="${cls}" contenteditable="true" data-ph="${esc(ph)}">${html || ""}</div>`; }
const fmtBar = `<div class="mini" data-fmt><button type="button" data-cmd="bold"><b>B</b></button><button type="button" data-cmd="italic"><i>I</i></button><button type="button" data-cmd="link">Link</button><button type="button" data-cmd="unlink">Unlink</button></div>`;
function blockHTML(b: any, i: number): string {
  switch (b.t) {
    case "p": return ce(b.html, "Write a paragraph…");
    case "h2": return `<div class="lab">Heading</div><input class="h2in" data-k="text" value="${esc(b.text)}" placeholder="Heading">`;
    case "h3": return `<div class="lab">Subheading</div><input class="h3in" data-k="text" value="${esc(b.text)}" placeholder="Subheading">`;
    case "tip": return `<div class="lab">Tip</div>${ce(b.html, "Tip text…", "ce-p tipb")}`;
    case "quote": return `<div class="lab">Quote</div>${ce(b.html, "Quote…", "ce-p quoteb")}`;
    case "img": return `<div class="lab">Image</div><div class="imgb">${b.src ? `<img src="${esc(abs(b.src))}" alt="">` : `<div class="pick">Click "Choose image" to add one</div>`}
        <div class="mini"><button type="button" data-img>Choose image</button></div>
        <div class="row2" style="margin-top:8px"><input data-k="alt" value="${esc(b.alt)}" placeholder="Description (what the image shows)"><input data-k="caption" value="${esc(b.caption)}" placeholder="Caption (optional)"></div></div>`;
    case "gallery": return `<div class="lab">Gallery</div><div class="imgs">${(b.images || []).map((im: any, k: number) => `<div class="im"><img src="${esc(abs(im.src))}" alt=""><span><button type="button" data-gdel="${k}">Remove</button></span></div>`).join("")}</div><div class="mini"><button type="button" data-gadd>Add image</button></div>`;
    case "ex": return `<div class="lab">Chinese example <span class="ok">pinyin fills in as you type</span></div><div class="exb">
        <input class="zh" data-k="zh" value="${esc(b.zh)}" placeholder="中文句子" lang="zh"><input class="py" data-k="py" value="${esc(b.py)}" placeholder="Pinyin"><input data-k="en" value="${esc(b.en)}" placeholder="English translation"></div>`;
    case "vocab": return `<div class="lab">Vocabulary table <span class="ok">words link to the dictionary when it has them</span></div>
        <table class="gridin"><thead><tr><th>Chinese</th><th>Pinyin</th><th>Meaning</th><th></th></tr></thead><tbody>${b.rows.map((r: string[], k: number) => `<tr data-r="${k}"><td><input data-c="0" value="${esc(r[0])}" lang="zh"></td><td><input data-c="1" value="${esc(r[1])}"></td><td><input data-c="2" value="${esc(r[2])}"></td><td><button type="button" class="tools" style="display:inline-flex;position:static;box-shadow:none;border:0" data-rdel="${k}">✕</button></td></tr>`).join("")}</tbody></table>
        <div class="mini"><button type="button" data-radd>+ Row</button></div>`;
    case "table": return `<div class="lab">Table</div>
        <table class="gridin">${b.rows.map((r: string[], k: number) => `<tr data-r="${k}">${r.map((c, j) => `<${k === 0 && b.head ? "th" : "td"}><div contenteditable="true" data-c="${j}">${c}</div></${k === 0 && b.head ? "th" : "td"}>`).join("")}</tr>`).join("")}</table>
        <div class="mini"><label><input type="checkbox" data-head ${b.head ? "checked" : ""}> First row is a header</label><button type="button" data-radd>+ Row</button><button type="button" data-cadd>+ Column</button><button type="button" data-rdelast>− Row</button><button type="button" data-cdelast>− Column</button></div>`;
    case "list": return `<div class="lab">List <label class="ok"><input type="checkbox" data-ord ${b.ordered ? "checked" : ""}> numbered</label></div>
        <${b.ordered ? "ol" : "ul"} class="ce-p" contenteditable="true" data-list style="padding-left:1.4em">${(b.items.length ? b.items : [""]).map((x: string) => `<li>${x}</li>`).join("")}</${b.ordered ? "ol" : "ul"}>`;
    case "faq": return `<div class="lab">FAQ</div>${(b.items || []).map((it: any, k: number) => `<div class="faqi" data-q="${k}"><input data-fq value="${esc(it.q)}" placeholder="Question"><div class="ce-p" contenteditable="true" data-fa data-ph="Answer…">${it.a || ""}</div><div class="mini"><button type="button" data-qdel="${k}">Remove question</button></div></div>`).join("")}<div class="mini"><button type="button" data-qadd>+ Question</button></div>`;
    case "cta": return `<div class="lab">Banner</div><div class="ctab"><img src="/img/mascot-head.png" alt="" width="40" height="40"><b>${({ club: "Speaking Club", bootcamps: "Bootcamps (all)", bootcamp: "Next bootcamp" } as any)[b.kind] || "Mandarin Zest app"}</b>
        <select data-k="kind"><option value="app" ${b.kind === "app" ? "selected" : ""}>App: free trial</option><option value="club" ${b.kind === "club" ? "selected" : ""}>Club: speaking sessions</option><option value="bootcamps" ${b.kind === "bootcamps" ? "selected" : ""}>Bootcamps: all of them</option><option value="bootcamp" ${b.kind === "bootcamp" ? "selected" : ""}>Bootcamp: the next one coming up</option></select></div>`;
    case "widget": return `<div class="lab">Widget (one of your GitHub tools)</div><input data-k="src" value="${esc(b.src)}" placeholder="https://antoinesjc.github.io/…" style="width:100%">
        <div class="row2" style="margin-top:8px"><input data-k="title" value="${esc(b.title)}" placeholder="Title (for screen readers)"><input data-k="style" value="${esc(b.style)}" placeholder="height:420px"></div>${b.src ? `<p class="note" style="margin:6px 0 0">Shows: ${esc(b.src.replace("https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/", ""))}</p>` : ""}`;
    case "youtube": return `<div class="lab">YouTube video</div><input data-yt value="${esc(b.id ? "https://youtu.be/" + b.id : "")}" placeholder="Paste the YouTube link" style="width:100%">`;
    case "readnext": return `<div class="lab">Read next</div><select data-k="slug" style="width:100%"><option value="">Choose an article…</option>${titles.map((t) => `<option value="${esc(t.slug)}" ${t.slug === b.slug ? "selected" : ""}>${esc(t.title)}</option>`).join("")}</select>`;
    case "hr": return `<div class="lab">Divider</div><hr style="border:0;border-top:3px dotted var(--or-light)">`;
    case "html": return `<div class="lab">HTML (imported from Odoo)</div><textarea data-k="html" rows="5" style="width:100%;font-family:monospace;font-size:13px">${esc(b.html)}</textarea>`;
    default: return `<div class="lab">${esc(b.t)}</div>`;
  }
}
function wire() {
  const box = $("blocks");
  box.querySelectorAll<HTMLElement>("[contenteditable]").forEach((el) => {
    el.addEventListener("focus", () => { focusIdx = +(el.closest<HTMLElement>("[data-i]")!.dataset.i!); showFmt(el); });
  });
}
// formatting bar floats above the focused text
let fmtEl: HTMLElement | null = null;
function showFmt(el: HTMLElement) {
  if (!fmtEl) {
    fmtEl = document.createElement("div"); fmtEl.innerHTML = fmtBar; fmtEl.style.cssText = "position:absolute;z-index:5";
    fmtEl.addEventListener("mousedown", (e) => e.preventDefault());
    fmtEl.addEventListener("click", (e) => {
      const c = (e.target as HTMLElement).closest<HTMLElement>("[data-cmd]")?.dataset.cmd; if (!c) return;
      if (c === "link") { const u = prompt("Link address (https://…)"); if (u) document.execCommand("createLink", false, u); }
      else document.execCommand(c);
      touch();
    });
  }
  const blk = el.closest(".blk")!;
  if (fmtEl.parentElement !== blk) blk.appendChild(fmtEl);
  fmtEl.style.left = "10px"; fmtEl.style.bottom = "-36px";
}

function collect() {
  const p = cur!;
  $("blocks").querySelectorAll<HTMLElement>(".blk").forEach((el) => {
    const i = +el.dataset.i!, b = p.blocks[i];
    el.querySelectorAll<HTMLInputElement>("[data-k]").forEach((f) => (b[f.dataset.k!] = f.value));
    if (["p", "tip", "quote"].includes(b.t)) b.html = cleanInline((el.querySelector("[contenteditable]") as HTMLElement).innerHTML);
    if (b.t === "list") { const l = el.querySelector("[data-list]")!; b.items = [...l.querySelectorAll("li")].map((li) => cleanInline(li.innerHTML)).filter((x) => x); }
    if (b.t === "vocab") b.rows = [...el.querySelectorAll("tr[data-r]")].map((tr) => [...tr.querySelectorAll<HTMLInputElement>("[data-c]")].map((x) => x.value.trim()));
    if (b.t === "table") b.rows = [...el.querySelectorAll("tr[data-r]")].map((tr) => [...tr.querySelectorAll<HTMLElement>("[data-c]")].map((x) => cleanInline(x.innerHTML)));
    if (b.t === "faq") b.items = [...el.querySelectorAll<HTMLElement>("[data-q]")].map((q) => ({ q: (q.querySelector("[data-fq]") as HTMLInputElement).value.trim(), a: cleanInline((q.querySelector("[data-fa]") as HTMLElement).innerHTML) }));
    if (b.t === "youtube") { const v = (el.querySelector("[data-yt]") as HTMLInputElement).value; const m = v.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{6,})/); b.id = m ? m[1] : v.trim(); }
  });
}

// block-level actions (buttons inside blocks)
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (!cur || !t.closest("#blocks")) return;
  const insBtn = t.closest<HTMLElement>("[data-insmenu]");
  if (insBtn) {
    const at = +insBtn.dataset.insmenu! + 1;
    const menu = document.createElement("div"); menu.className = "adder";
    menu.innerHTML = `<b>Add here</b>` + ADD.map((k) => `<button type="button" data-addat="${k}">${BLOCKS[k]}</button>`).join("");
    insBtn.parentElement!.classList.add("open"); insBtn.replaceWith(menu);
    menu.addEventListener("click", (ev) => { const k = (ev.target as HTMLElement).closest<HTMLElement>("[data-addat]")?.dataset.addat; if (!k) return; collect(); cur!.blocks.splice(at, 0, fresh(k)); drawBlocks(); touch(); focusBlock(at); });
    return;
  }
  const blk = t.closest<HTMLElement>(".blk"); if (!blk) return;
  const i = +blk.dataset.i!, b = cur.blocks[i];
  const act = t.closest<HTMLElement>("[data-act]")?.dataset.act;
  const redraw = () => { drawBlocks(); touch(); };
  if (act) {
    collect();
    if (act === "up" && i > 0) [cur.blocks[i - 1], cur.blocks[i]] = [cur.blocks[i], cur.blocks[i - 1]];
    if (act === "down" && i < cur.blocks.length - 1) [cur.blocks[i + 1], cur.blocks[i]] = [cur.blocks[i], cur.blocks[i + 1]];
    if (act === "dup") cur.blocks.splice(i + 1, 0, JSON.parse(JSON.stringify(b)));
    if (act === "del") cur.blocks.splice(i, 1);
    return redraw();
  }
  if (t.closest("[data-img]")) return pickImage((u) => { collect(); b.src = u; redraw(); });
  if (t.closest("[data-gadd]")) return pickImage((u) => { collect(); b.images.push({ src: u, alt: "" }); redraw(); });
  const gdel = t.closest<HTMLElement>("[data-gdel]"); if (gdel) { collect(); b.images.splice(+gdel.dataset.gdel!, 1); return redraw(); }
  if (t.closest("[data-radd]")) { collect(); b.rows.push(b.rows[0].map(() => "")); return redraw(); }
  const rdel = t.closest<HTMLElement>("[data-rdel]"); if (rdel) { collect(); b.rows.splice(+rdel.dataset.rdel!, 1); if (!b.rows.length) b.rows.push(["", "", ""]); return redraw(); }
  if (t.closest("[data-cadd]")) { collect(); b.rows.forEach((r: string[]) => r.push("")); return redraw(); }
  if (t.closest("[data-rdelast]")) { collect(); if (b.rows.length > 1) b.rows.pop(); return redraw(); }
  if (t.closest("[data-cdelast]")) { collect(); if (b.rows[0].length > 1) b.rows.forEach((r: string[]) => r.pop()); return redraw(); }
  if (t.closest("[data-qadd]")) { collect(); b.items.push({ q: "", a: "" }); return redraw(); }
  const qdel = t.closest<HTMLElement>("[data-qdel]"); if (qdel) { collect(); b.items.splice(+qdel.dataset.qdel!, 1); return redraw(); }
});
document.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (!cur || !t.closest?.("#blocks")) return;
  const blk = t.closest<HTMLElement>(".blk"); if (!blk) return;
  const b = cur.blocks[+blk.dataset.i!];
  if (t.matches("[data-head]")) { collect(); b.head = t.checked; drawBlocks(); }
  if (t.matches("[data-ord]")) { collect(); b.ordered = t.checked; drawBlocks(); }
  if (t.matches('[data-k="kind"]')) { collect(); drawBlocks(); }
});
// pinyin as you type (unless the pinyin field was edited by hand)
document.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (!t.closest?.("#blocks")) return;
  if (t.matches('.exb [data-k="zh"]')) { const pyIn = t.parentElement!.querySelector<HTMLInputElement>('[data-k="py"]')!; if (!pyIn.dataset.hand) pyIn.value = t.value ? py(t.value) : ""; }
  if (t.matches('.exb [data-k="py"]')) t.dataset.hand = "1";
  if (t.matches('.gridin [data-c="0"]')) { const pyIn = t.closest("tr")!.querySelector<HTMLInputElement>('[data-c="1"]')!; if (!pyIn.dataset.hand) pyIn.value = t.value ? py(t.value).toLowerCase() : ""; }
  if (t.matches('.gridin [data-c="1"]')) t.dataset.hand = "1";
});

async function save(auto = false): Promise<boolean> {
  if (!cur || saving) return false;
  collect();
  const p = cur, val = (id: string) => (($(id) as HTMLInputElement).value || "").trim();
  const status = ($("fStatus").querySelector(".on") as HTMLElement).dataset.s!;
  const when = val("fWhen");
  const row: Post = {
    title: val("fTitle"), subtitle: val("fSub") || null, slug: slugify(val("fSlug") || val("fTitle")), category: val("fCat"),
    tags: val("fTags").split(",").map((s) => s.trim()).filter(Boolean), author: val("fAuthor") || null, status,
    published_at: when ? new Date(when).toISOString() : status === "draft" ? null : new Date().toISOString(),
    cover_url: (p as any)._cover ?? p.cover_url ?? null, cover_alt: val("fCoverAlt") || null,
    seo_title: val("fSeoT") || null, seo_description: val("fSeoD") || null,
    blocks: p.blocks.filter((b: any) => !(b.t === "p" && !b.html)), updated_at: new Date().toISOString(),
  };
  if (!row.title) { if (!auto) toast("Give the article a title first.", true); return false; }
  if (!row.slug) row.slug = slugify(row.title);
  saving = true; $("saved").textContent = "Saving…";
  const q = p.id ? sb.from("site_posts").update(row).eq("id", p.id).select("id").single() : sb.from("site_posts").insert(row).select("id").single();
  const { data, error } = await q;
  saving = false;
  if (error) {
    $("saved").textContent = "Not saved";
    toast(/duplicate key.*slug/.test(error.message) ? "Another article already uses this address. Change it in SEO › Address." : error.message, true);
    return false;
  }
  const wasNew = !p.id;
  Object.assign(p, row, { id: data.id }); delete (p as any)._cover;
  dirty = false; $("saved").textContent = "Saved " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (!auto) toast("Saved");
  if (wasNew) { await loadMeta(); history.replaceState(null, "", "#edit-" + data.id); lastHash = "edit-" + data.id; $("bPub").textContent = "Publish"; }
  $("bPub").textContent = row.status === "published" ? "Update on site" : "Publish";
  info();
  return true;
}
window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

/* ---------------- preview (same look as the website) ---------------- */
function render(b: any): string {
  switch (b.t) {
    case "p": return `<p>${b.html}</p>`;
    case "h2": return `<h2>${esc(b.text)}</h2>`; case "h3": return `<h3>${esc(b.text)}</h3>`;
    case "img": return b.src ? `<figure><img src="${esc(abs(b.src))}" alt="${esc(b.alt)}">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}</figure>` : "";
    case "gallery": return `<div class="gallery">${b.images.map((i: any) => `<img src="${esc(abs(i.src))}" alt="">`).join("")}</div>`;
    case "list": return `<${b.ordered ? "ol" : "ul"}>${b.items.map((x: string) => `<li>${x}</li>`).join("")}</${b.ordered ? "ol" : "ul"}>`;
    case "table": return `<div class="tbl"><table>${b.rows.map((r: string[], k: number) => `<tr>${r.map((c) => (k === 0 && b.head ? `<th>${c}</th>` : `<td>${c}</td>`)).join("")}</tr>`).join("")}</table></div>`;
    case "vocab": return `<div class="tbl vocab"><table><tr><th>Chinese</th><th>Pinyin</th><th>Meaning</th></tr>${b.rows.map((r: string[]) => `<tr><td class="zh">${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("")}</table></div>`;
    case "ex": return `<div class="ex"><div class="z zh">${esc(b.zh)}</div><div class="p">${esc(b.py)}</div><div class="e">${esc(b.en)}</div></div>`;
    case "tip": return `<div class="tip">${b.html}</div>`; case "quote": return `<blockquote>${b.html}</blockquote>`; case "hr": return "<hr>";
    case "faq": return `<section class="faq"><h2>FAQ</h2>${b.items.map((i: any) => `<details open><summary>${esc(i.q)}</summary><div>${i.a}</div></details>`).join("")}</section>`;
    case "widget": return b.src ? `<div class="widget"><iframe src="${esc(b.src)}" style="${esc(b.style)}" scrolling="no"></iframe></div>` : "";
    case "youtube": return b.id ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${esc(b.id)}" allowfullscreen></iframe></div>` : "";
    case "cta": return `<aside class="cta"><img src="/img/mascot-head.png" alt="" width="64" height="64"><div><b>${({ club: "Speak Chinese every week, with real people", bootcamps: "Make a real jump in a few weeks", bootcamp: "The next bootcamp (picked automatically)" } as any)[b.kind] || "Learn Chinese with the Mandarin Zest app"}</b><p>${b.kind === "club" ? "Live speaking sessions with native teachers." : "Flashcards, graded readers, HSK lists and games. Try it free for 7 days."}</p></div><span class="btn">${b.kind === "club" ? "Discover the Club" : "Try the app free"}</span></aside>`;
    case "readnext": { const t = titles.find((x) => x.slug === b.slug); return t ? `<div class="readnext"><span><span class="kick">Read next</span><b>${esc(t.title)}</b></span></div>` : ""; }
    case "html": return b.html;
    default: return "";
  }
}
function preview() {
  const p = cur!;
  const m = document.createElement("div"); m.className = "modal preview";
  m.innerHTML = `<div class="box"><div class="bar"><span class="note">Preview · this is how the article will look</span><span class="grow"></span><button class="btn alt sm" type="button">Close</button></div>
    <div class="crumbs">Blog › ${esc(catName(($("fCat") as HTMLSelectElement).value))}</div>
    <h1 style="font-size:40px;margin:10px 0">${esc(($("fTitle") as HTMLTextAreaElement).value)}</h1>
    ${($("fSub") as HTMLInputElement).value ? `<p class="sub" style="color:var(--mut);font-size:19px">${esc(($("fSub") as HTMLInputElement).value)}</p>` : ""}
    ${(p as any)._cover || p.cover_url ? `<img src="${esc(abs((p as any)._cover || p.cover_url))}" alt="" style="width:100%;max-height:420px;object-fit:cover;border-radius:22px;margin:16px 0">` : ""}
    <div class="prose" style="max-width:720px;margin:20px auto 0">${p.blocks.map(render).join("")}</div></div>`;
  m.addEventListener("click", (e) => { if (e.target === m || (e.target as HTMLElement).closest("button")) m.remove(); });
  document.body.appendChild(m);
}

/* ---------------- images ---------------- */
async function listImages() {
  const { data } = await sb.storage.from("site-images").list("uploads", { limit: 500, sortBy: { column: "created_at", order: "desc" } });
  return (data || []).filter((f) => f.name && !f.name.startsWith(".")).map((f) => ({ name: f.name, url: IMG_BASE + "uploads/" + encodeURIComponent(f.name) }));
}
// resized in the browser (max 1600px wide, WebP) so pages stay fast
async function upload(file: File): Promise<string | null> {
  const img = await createImageBitmap(file).catch(() => null);
  let blob: Blob = file, ext = file.name.split(".").pop() || "jpg";
  if (img) {
    const scale = Math.min(1, 1600 / img.width);
    const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.82));
    if (b) { blob = b; ext = "webp"; }
  }
  const name = `${Date.now().toString(36)}-${slugify(file.name.replace(/\.[^.]+$/, "")) || "image"}.${ext}`;
  const { error } = await sb.storage.from("site-images").upload("uploads/" + name, blob, { contentType: blob.type || "image/" + ext, cacheControl: "31536000" });
  if (error) { toast(error.message, true); return null; }
  return IMG_BASE + "uploads/" + name;
}
function dropZone(el: HTMLElement, done: (urls: string[]) => void) {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.multiple = true; inp.hidden = true; el.appendChild(inp);
  const go = async (files: FileList | null) => {
    if (!files?.length) return;
    el.querySelector("b")!.textContent = "Uploading…";
    const urls = (await Promise.all([...files].map(upload))).filter(Boolean) as string[];
    el.querySelector("b")!.textContent = "Drop images here, or click to choose";
    done(urls);
  };
  el.addEventListener("click", () => inp.click());
  inp.addEventListener("change", () => go(inp.files));
  el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("over"); });
  el.addEventListener("dragleave", () => el.classList.remove("over"));
  el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("over"); go(e.dataTransfer?.files || null); });
}
async function images() {
  view.innerHTML = `<div class="bar"><h1>Images</h1></div>
    <div class="drop" id="drop"><b>Drop images here, or click to choose</b><br><span class="note">They're resized and converted to WebP automatically. Click an image to copy its address.</span></div>
    <div class="imgs" id="imgs"><p class="note">Loading…</p></div>
    <p class="note" style="margin-top:14px">Images from the old Odoo blog are stored with the website itself and stay attached to their articles.</p>`;
  const draw = async () => { const l = await listImages(); $("imgs").innerHTML = l.map((i) => `<div class="im" data-u="${esc(i.url)}"><img src="${esc(i.url)}" alt="" loading="lazy"><span>${esc(i.name)}</span></div>`).join("") || `<p class="note">No uploads yet.</p>`; };
  dropZone($("drop"), () => draw());
  $("imgs").addEventListener("click", async (e) => { const u = (e.target as HTMLElement).closest<HTMLElement>("[data-u]")?.dataset.u; if (u) { try { await navigator.clipboard.writeText(u); toast("Address copied"); } catch { prompt("Image address:", u); } } });
  draw();
}
async function pickImage(done: (url: string) => void) {
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class="box"><div class="bar"><b style="font-size:18px">Choose an image</b><span class="grow"></span><button class="btn alt sm" type="button" data-x>Close</button></div>
    <div class="drop" id="pdrop"><b>Drop images here, or click to choose</b></div><div class="imgs" id="pimgs"><p class="note">Loading…</p></div></div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t === m || t.closest("[data-x]")) return close();
    const u = t.closest<HTMLElement>("[data-u]")?.dataset.u; if (u) { close(); done(u); }
  });
  dropZone(m.querySelector("#pdrop") as HTMLElement, (urls) => { if (urls[0]) { close(); done(urls[0]); } });
  const l = await listImages();
  (m.querySelector("#pimgs") as HTMLElement).innerHTML = l.map((i) => `<div class="im" data-u="${esc(i.url)}"><img src="${esc(i.url)}" alt="" loading="lazy"><span>${esc(i.name)}</span></div>`).join("") || `<p class="note">No images yet: drop one above.</p>`;
}

start();
