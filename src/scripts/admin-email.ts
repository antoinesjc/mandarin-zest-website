// Dashboard › Email: email marketing sent through Resend.
// Campaigns: write an email from blocks, pick who sends it and who gets it, send a test, then send now or schedule it.
// Contacts: our own email list (mk_contacts): imports from Kit (CSV), sign-ups from the website's forms, plus app users.
// Sending, tracking and unsubscribing run on Supabase (mk-send, mk-t, mk-unsub, mk-subscribe).
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string; setDirty: (d: boolean) => void };

export const SENDERS: { k: string; name: string; addr: string; use: string }[] = [
  { k: "antoine", name: "Antoine from Mandarin Zest", addr: "antoine@news.mandarinzest.com", use: "Personal notes, stories, news from Antoine" },
  { k: "dorota", name: "Dorota from Mandarin Zest", addr: "dorota@news.mandarinzest.com", use: "Learning tips, bootcamps, notes from Dorota" },
  { k: "founders", name: "Antoine & Dorota · Mandarin Zest", addr: "hello@news.mandarinzest.com", use: "Big announcements from both of you" },
  { k: "team", name: "Mandarin Zest", addr: "hello@news.mandarinzest.com", use: "Newsletters, product updates, offers" },
  { k: "club", name: "Mandarin Zest Club", addr: "club@news.mandarinzest.com", use: "Speaking Club news and sessions" },
];
const APP_LISTS: [string, string][] = [
  ["app-all", "Everyone in the app"], ["app-paying", "Paying members (Club + Self-Study)"], ["app-club", "Club members"],
  ["app-self", "Self-Study members"], ["app-trial", "On a free trial now"], ["app-ended", "Trial ended, never paid / left"],
];
const SRC: Record<string, string> = {
  kit: "Imported from Kit", "free-pdf": "Free PDF downloads", "subscribe-bar": "Newsletter bar", "hsk-vocab-pdfs": "HSK vocab PDFs", "hsk-levels": "HSK levels PDF",
  "hsk-map": "HSK words map", "tocfl-levels": "TOCFL lists", "start-here": "Start-here form", "writing-sheets": "Writing sheets", "stroke-order": "Stroke order tool",
  calculator: "Study time calculator", "hsk-test": "HSK test", "bootcamp-waitlist": "Bootcamp waitlists", "account-hub": "Account hub", app: "App users (added when emailed)", manual: "Added by hand", website: "Website",
};
const TAGS: Record<string, string> = {
  bootcamp: "Interested in any bootcamp", "bootcamp-seed": "Seed", "bootcamp-sprout": "Sprout", "bootcamp-seedling": "Seedling",
  "taiwanese-mandarin-minibootcamp": "Taiwanese Mandarin", "chinese-pronunciation-bootcamp": "Pronunciation", "former-customers": "Former customers (Kit)",
};
const tagName = (t: string) => TAGS[t] || (t.startsWith("bootcamp-") ? t.slice(9).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : t.replace(/-/g, " "));
// in lists outside the Bootcamps section, say it's a bootcamp
const tagLong = (t: string) => (t !== "bootcamp" && (t.startsWith("bootcamp-") || t.includes("bootcamp")) ? "Bootcamp: " + tagName(t) : tagName(t));
// segments (database: mk_contacts.seg, filled by mk_refresh / mk_signal). Level = the HSK level they study at, estimated
// from an HSK test score, else their word count on the HSK words map, else the lowest vocabulary list they downloaded.
export const SEG: Record<string, string> = {
  "lvl-beg": "Beginners (HSK 1-2)", "lvl-int": "Intermediate (HSK 3-4)", "lvl-adv": "Advanced (HSK 5+)",
  "lvl-1": "HSK 1", "lvl-2": "HSK 2", "lvl-3": "HSK 3", "lvl-4": "HSK 4", "lvl-5": "HSK 5", "lvl-6": "HSK 6", "lvl-7": "HSK 7-9", "lvl-none": "Level unknown",
  "open-active": "Opens most emails (half or more)", "open-some": "Opens some emails", "open-recent": "Opened one of their last 3 emails", "open-never": "Never opened", new: "Not emailed yet",
  "int-taiwan": "Taiwanese Mandarin (TOCFL lists or its bootcamp)",
  "click-any": "Clicked at least once", "click-2": "Clicked in 2+ emails", "click-never": "Never clicked",
  "click-app": "Clicked the app", "click-club": "Clicked the Club", "click-bootcamp": "Clicked a bootcamp", "click-website": "Clicked the website", "click-social": "Clicked our socials", "click-shop": "Clicked the shop",
};
const SEG_GROUPS: [string, string[], string][] = [
  ["Interests", ["int-taiwan"], "Taiwanese Mandarin: downloaded any TOCFL list, or joined the Taiwanese Mandarin bootcamp waitlist."],
  ["Level (estimated)", ["lvl-beg", "lvl-int", "lvl-adv", "lvl-1", "lvl-2", "lvl-3", "lvl-4", "lvl-5", "lvl-6", "lvl-7", "lvl-none"], "From an HSK test score, their word count on the HSK map, or the lowest vocabulary list they downloaded."],
  ["Opens", ["open-active", "open-some", "open-recent", "open-never", "new"], "Opens are a rough signal: Apple Mail opens some emails by itself, and some apps block the tracking image."],
  ["Clicks", ["click-any", "click-2", "click-never", "click-app", "click-club", "click-bootcamp", "click-website", "click-social", "click-shop"], "Mail scanners that click every link are left out."],
];
// shown in the audience picker even at 0, so it's clear the segment exists
const SEG_ALWAYS = ["int-taiwan", "lvl-beg", "lvl-int", "lvl-adv", "open-active", "open-never", "click-any", "click-app", "click-club", "click-bootcamp"];
const PDFN: Record<string, string> = {
  "hsk-all": "All HSK lists (1-6)", "tocfl-all": "All TOCFL lists", "hsk-7-9": "HSK 7-9 list", "dorota-guide": "Dorota's guide", phrases: "Essential phrases", countries: "Countries of the world",
  "100-characters": "100 most common characters", huang: "huáng writing guide", radicals: "214 radicals", slang: "Chinese slang", adult: "Adult vocabulary", zodiac: "Chinese zodiac", "china-checklist": "China travel checklist",
};
export const pdfName = (p: string) => PDFN[p] || (/^hsk-\d$/.test(p) ? "HSK " + p.slice(4) + " list" : /^tocfl-novice-/.test(p) ? "TOCFL Novice " + p.slice(-1) : /^tocfl-level-/.test(p) ? "TOCFL Level " + p.slice(-1) : p.replace(/-/g, " "));
const pdfOrder = (a: string, b: string) => { const k = (p: string) => p === "hsk-all" ? "a0" : p.startsWith("hsk-") ? "a" + p : p === "tocfl-all" ? "b0" : p.startsWith("tocfl-novice") ? "b1" + p : p.startsWith("tocfl-") ? "b2" + p : "c" + p; return k(a) < k(b) ? -1 : 1; };
const STATUS: Record<string, [string, string]> = {
  draft: ["Draft", "#efe6df;color:#6b5a4e"], scheduled: ["Scheduled", "#fff1d6;color:#8a5a00"], sending: ["Sending…", "#e3f0ff;color:#1d4f91"],
  sent: ["Sent", "#e3f3df;color:#1d5e2b"], cancelled: ["Cancelled", "#f6e1e1;color:#8b2c2c"],
};
type Block = { t: string; text?: string; html?: string; src?: string; alt?: string; href?: string; url?: string; label?: string };
// audience: condition lines. Older emails used lists / require / exclude (still read by the report).
type Rule = { f: string; op: string; v: string; tok: string; not: boolean };
type Aud = { mode?: "all" | "any"; rules?: Rule[]; lists?: string[]; exclude?: string[]; require?: string[] };
type Camp = { id: string; name: string; subject: string; preheader: string; sender: string; blocks: Block[]; audience: Aud; status: string; scheduled_at: string | null; sent_at?: string | null; total?: number };

const n = (x: number) => (x ?? 0).toLocaleString("en-US");
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "–");
const when = (s?: string | null) => (s ? new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const tile = (l: string, v: string, s = "") => `<div class="kpi"><p class="kl">${l}</p><p class="kv">${v}</p><p class="ks">${s}</p></div>`;
// past emails, for conditions like "received Christmas 2026 but didn't open it" (filled from mk_sent_camps)
let CAMPS: { id: string; name: string; got: number; opened: number; clicked: number }[] = [];
const CAMP_OPTS: [string, string, (x: { got: number; opened: number; clicked: number }) => number | null][] = [
  ["camp-got", "Received it", (x) => x.got], ["camp-opened", "Opened it", (x) => x.opened], ["camp-clicked", "Clicked in it", (x) => x.clicked],
  ["camp-notopened", "Received it, didn't open", (x) => x.got - x.opened], ["camp-notclicked", "Received it, didn't click", (x) => x.got - x.clicked], ["camp-notgot", "Never received it", () => null],
];
const campTok = (k: string) => { const [t, id] = k.split(":"); const o = CAMP_OPTS.find((x) => x[0] === t); const cn = CAMPS.find((x) => x.id === id)?.name || "an earlier email"; return o ? `“${cn}”: ${o[1].toLowerCase()}` : k; };
const listName = (k: string) => k.startsWith("camp-") ? campTok(k) : k === "all" ? "Email list (everyone subscribed)" : k.startsWith("seg:") ? SEG[k.slice(4)] || k.slice(4) : k === "pdf:any" ? "Downloaded any PDF" : k.startsWith("pdf:") ? "Downloaded: " + pdfName(k.slice(4)) : k.startsWith("tag:") ? tagLong(k.slice(4)) : k.startsWith("src:") ? SRC[k.slice(4)] || k.slice(4) : APP_LISTS.find((x) => x[0] === k)?.[1] || k;

// the condition lines: [what] [is / isn't] [which]. For past emails the verb carries the token prefix.
type Op = { k: string; label: string; not: boolean; pre?: string };
const FIELDS: { k: string; label: string; ops: Op[] }[] = [
  { k: "list", label: "List", ops: [{ k: "is", label: "is on", not: false }, { k: "not", label: "isn't on", not: true }] },
  { k: "tag", label: "Tag", ops: [{ k: "is", label: "has", not: false }, { k: "not", label: "doesn't have", not: true }] },
  { k: "level", label: "Level", ops: [{ k: "is", label: "is", not: false }, { k: "not", label: "isn't", not: true }] },
  { k: "pdf", label: "Downloaded", ops: [{ k: "is", label: "downloaded", not: false }, { k: "not", label: "didn't download", not: true }] },
  { k: "seg", label: "Segment", ops: [{ k: "is", label: "is in", not: false }, { k: "not", label: "isn't in", not: true }] },
  { k: "email", label: "Past email", ops: [
    { k: "opened", label: "opened", not: false, pre: "camp-opened" }, { k: "notopened", label: "didn't open", not: false, pre: "camp-notopened" },
    { k: "clicked", label: "clicked in", not: false, pre: "camp-clicked" }, { k: "notclicked", label: "didn't click in", not: false, pre: "camp-notclicked" },
    { k: "got", label: "received", not: false, pre: "camp-got" }, { k: "notgot", label: "didn't receive", not: true, pre: "camp-got" }] },
];
const fieldOf = (tok: string) => tok.startsWith("tag:") ? "tag" : tok.startsWith("seg:lvl-") ? "level" : tok.startsWith("pdf:") ? "pdf" : tok.startsWith("seg:") ? "seg" : tok.startsWith("camp-") ? "email" : "list";
const tokOf = (f: string, op: string, v: string) => { const o = FIELDS.find((x) => x.k === f)?.ops.find((x) => x.k === op); return { tok: o?.pre ? `${o.pre}:${v}` : v, not: !!o?.not }; };
const valName = (f: string, v: string) => f === "email" ? `“${CAMPS.find((x) => x.id === v)?.name || "an earlier email"}”` : f === "tag" ? tagLong(v.slice(4)) : f === "pdf" ? (v === "pdf:any" ? "any PDF" : pdfName(v.slice(4))) : listName(v);
const ruleText = (r: Rule) => { const F = FIELDS.find((x) => x.k === r.f); const o = F?.ops.find((x) => x.k === r.op); return `${F?.label || ""} ${o?.label || ""} ${valName(r.f, r.v)}`.trim(); };
// old lists / require / exclude → lines (so earlier drafts open in the new editor)
function toRules(a: Aud): Aud {
  if (a?.rules) return { mode: a.mode === "any" ? "any" : "all", rules: a.rules };
  const line = (tok: string, not: boolean): Rule => {
    const f = fieldOf(tok);
    if (f !== "email") return { f, op: not ? "not" : "is", v: tok, tok, not };
    const [pre, v] = tok.split(":"); const op = (pre.replace("camp-", "") === "got" && not) ? "notgot" : pre.replace("camp-", "");
    return { f, op, v, ...tokOf(f, op, v) };
  };
  const lists = a?.lists ?? ["all"], req = a?.require ?? [], ex = a?.exclude ?? [];
  if (lists.length > 1 && !req.length && !ex.length) return { mode: "any", rules: lists.map((t) => line(t, false)) };
  return { mode: "all", rules: [...lists.slice(0, 1).map((t) => line(t, false)), ...req.map((t) => line(t, false)), ...ex.map((t) => line(t, true))] };
}
const audText = (a: Aud) => {
  if (!a?.rules) return `to ${(a?.lists || []).map(listName).join(", ")}${a?.require?.length ? ` · only if also ${a.require.map(listName).join(" and ")}` : ""}${a?.exclude?.length ? ` · leaving out ${a.exclude.map(listName).join(", ")}` : ""}`;
  return `to people matching ${a.mode === "any" ? "any" : "all"} of: ${a.rules.map(ruleText).join(a.mode === "any" ? " / " : " + ")}`;
};

async function fn(c: Ctx, body: Record<string, unknown>) {
  const { data, error } = await c.sb.functions.invoke("mk-send", { body });
  if (error) {
    let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch { /* keep */ }
    throw new Error(msg);
  }
  if (!data?.ok) throw new Error(data?.error || "Something went wrong");
  return data;
}

function tabs(on: "camp" | "contacts" | "auto") {
  return `<div class="subtabs" role="tablist"><button role="tab" data-go="email" aria-selected="${on === "camp"}">Campaigns</button><button role="tab" data-go="email-auto" aria-selected="${on === "auto"}">Automations</button><button role="tab" data-go="email-contacts" aria-selected="${on === "contacts"}">Contacts</button></div>`;
}
function wireTabs(view: HTMLElement) {
  view.querySelectorAll<HTMLElement>("[data-go]").forEach((b) => (b.onclick = () => (location.hash = b.dataset.go!)));
}

export async function emailView(c: Ctx, h: string) {
  if (h === "email-contacts") return contacts(c);
  if (h === "email-auto") return automations(c);
  if (h === "email-new") return newCampaign(c);
  if (h.startsWith("email-")) return campaign(c, h.slice(6));
  return campaigns(c);
}

/* ---------------- campaign list ---------------- */
async function campaigns(c: Ctx) {
  const { sb, view, esc } = c;
  view.innerHTML = `<div class="bar"><h1>Email</h1><span class="grow"></span><a class="btn" href="#email-new">+ New email</a></div>${tabs("camp")}<div id="cl"><p class="note">Loading…</p></div>`;
  wireTabs(view);
  const [{ data, error }, lists, { data: past }] = await Promise.all([sb.rpc("mk_campaign_stats"), sb.rpc("mk_lists"), sb.rpc("mk_sent_camps")]);
  CAMPS = past || [];
  const box = view.querySelector("#cl")!;
  if (error) { box.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  const L = lists.data || {}, rows = (data || []) as any[];
  const sent = rows.filter((r) => r.status === "sent" || r.status === "sending");
  const tot = sent.reduce((a, r) => ({ s: a.s + Number(r.sent), o: a.o + Number(r.opened), k: a.k + Number(r.clicked), u: a.u + Number(r.unsubscribed) }), { s: 0, o: 0, k: 0, u: 0 });
  box.innerHTML = `
    <div class="kpis">
      ${tile("On the email list", n(L.all), `${n(L.unsubscribed)} unsubscribed${L.bounced ? ` · ${n(L.bounced)} bounced` : ""}`)}
      ${tile("App users you can email", n(L.app?.["app-all"]), `${n(L.app?.["app-paying"])} paying · ${n(L.app?.["app-trial"])} on a trial`)}
      ${tile("Emails sent", n(tot.s), `${sent.length} campaign${sent.length === 1 ? "" : "s"}`)}
      ${tile("Opened", pct(tot.o, tot.s), "of emails sent (Apple Mail can count opens that weren't)")}
      ${tile("Clicked", pct(tot.k, tot.s), `${n(tot.u)} unsubscribed after an email`)}
    </div>
    <section class="sc"><div class="mtab"><table class="mkl">
      <tr><th>Email</th><th>From</th><th>Status</th><th>Sent to</th><th>Opened</th><th>Clicked</th><th>Unsub.</th></tr>
      ${rows.map((r) => {
        const st = STATUS[r.status] || [r.status, ""];
        const s = Number(r.sent);
        return `<tr data-id="${esc(r.id)}"><td><b>${esc(r.subject || "(no subject yet)")}</b><br><small>${esc(r.name)} · ${esc(r.status === "scheduled" ? "for " + when(r.scheduled_at) : r.sent_at ? when(r.sent_at) : "edited " + when(r.updated_at))}</small></td>
          <td><small>${esc(SENDERS.find((x) => x.k === r.sender)?.name || r.sender)}</small></td>
          <td><span class="pill" style="background:${st[1]}">${st[0]}</span></td>
          <td>${r.status === "draft" || r.status === "scheduled" ? "<small>–</small>" : n(s) + (Number(r.total) > s ? ` <small>/ ${n(r.total)}</small>` : "")}</td>
          <td>${s ? `${pct(r.opened, s)} <small>${n(r.opened)}</small>` : ""}</td><td>${s ? `${pct(r.clicked, s)} <small>${n(r.clicked)}</small>` : ""}</td><td>${s ? n(r.unsubscribed) : ""}</td></tr>`;
      }).join("") || `<tr><td colspan="7"><p class="empty">No emails yet. Click “New email” to write the first one.</p></td></tr>`}
    </table></div></section>`;
  box.querySelectorAll<HTMLElement>("tr[data-id]").forEach((tr) => (tr.onclick = () => (location.hash = "email-" + tr.dataset.id)));
}

async function newCampaign(c: Ctx, from?: Camp, aud?: Aud) {
  const { data: u } = await c.sb.auth.getUser();
  const base = from
    ? { name: from.name + " (copy)", subject: from.subject, preheader: from.preheader, sender: from.sender, blocks: from.blocks, audience: from.audience }
    : { name: "New email " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" }), blocks: [{ t: "p", html: "Hi {{first_name}}," }, { t: "p", html: "" }, { t: "sign", text: "Talk soon," }], audience: aud || { mode: "all", rules: [{ f: "list", op: "is", v: "all", tok: "all", not: false }] } };
  const { data, error } = await c.sb.from("mk_campaigns").insert({ ...base, created_by: u?.user?.id ?? null }).select("id").single();
  if (error) { c.toast(error.message, true); location.hash = "email"; return; }
  history.replaceState(null, "", "#email-" + data.id);
  campaign(c, data.id);
}

/* ---------------- one campaign ---------------- */
let timer: any = 0;
async function campaign(c: Ctx, id: string) {
  const { sb, view, esc } = c;
  clearInterval(timer);
  view.innerHTML = `<p class="note">Loading…</p>`;
  const [{ data: camp, error }, { data: L }, { data: past }] = await Promise.all([sb.from("mk_campaigns").select("*").eq("id", id).single(), sb.rpc("mk_lists"), sb.rpc("mk_sent_camps")]);
  CAMPS = (past || []).filter((x: any) => x.id !== id);
  if (error || !camp) { view.innerHTML = `<p class="msg">Email not found.</p>`; return; }
  if (["sending", "sent", "cancelled"].includes(camp.status)) return report(c, camp);
  editor(c, camp as Camp, L || {});
}

function blockHTML(c: Ctx, b: Block, i: number, sender: string) {
  const { esc } = c;
  const tools = `<span class="mkt"><button type="button" data-up="${i}" title="Move up">↑</button><button type="button" data-down="${i}" title="Move down">↓</button><button type="button" data-del="${i}" title="Remove">✕</button></span>`;
  const lab = (t: string) => `<div class="lab">${t}${tools}</div>`;
  switch (b.t) {
    case "h": return lab("Heading") + `<input data-k="text" value="${esc(b.text)}" placeholder="Heading" class="mkh">`;
    case "h3": return lab("Subheading") + `<input data-k="text" value="${esc(b.text)}" placeholder="Subheading" class="mkh3">`;
    case "p": return lab(`Text <span class="mkfmt"><button type="button" data-cmd="bold"><b>B</b></button><button type="button" data-cmd="italic"><i>I</i></button><button type="button" data-cmd="link">Link</button><button type="button" data-cmd="insertUnorderedList">• List</button><button type="button" data-cmd="first">+ First name</button></span>`) +
      `<div class="ce-p mkp" contenteditable="true" data-ph="Write here…">${b.html || ""}</div>`;
    case "img": return lab("Image") + `<div class="mkimg">${b.src ? `<img src="${esc(b.src)}" alt="">` : `<div class="pick">No image yet</div>`}
      <div class="g2"><div class="fld"><label>Image <span class="hint">JPEG or PNG, resized for email</span></label><div class="mini"><button type="button" data-upl="${i}">Upload an image</button></div></div>
      <div class="fld"><label>Or its address</label><input data-k="src" value="${esc(b.src)}" placeholder="https://…"></div>
      <div class="fld"><label>Description <span class="hint">for screen readers</span></label><input data-k="alt" value="${esc(b.alt)}"></div>
      <div class="fld"><label>Link <span class="hint">optional</span></label><input data-k="href" value="${esc(b.href)}" placeholder="https://…"></div></div></div>`;
    case "btn": return lab("Button") + `<div class="g2"><div class="fld"><label>Text</label><input data-k="label" value="${esc(b.label)}" placeholder="Try the app free"></div><div class="fld"><label>Link</label><input data-k="url" value="${esc(b.url)}" placeholder="https://app.mandarinzest.com/"></div></div>`;
    case "app": return lab("App card") + `<p class="note" style="margin:0">A card for the Mandarin Zest app with a “Try the app free” button.</p>`;
    case "hr": return lab("Divider") + `<hr style="border:0;border-top:2px dotted #f0c7a6;margin:6px 0">`;
    case "sign": return lab("Signature") + `<div class="g2"><div class="fld"><label>Closing line</label><input data-k="text" value="${esc(b.text)}" placeholder="Talk soon,"></div><div class="fld"><label>Signed</label><input disabled value="${esc({ antoine: "Antoine 杰安", dorota: "Dorota 東方洛", founders: "Antoine & Dorota", team: "The Mandarin Zest team", club: "The Mandarin Zest Club team" }[sender] || "")}"></div></div>`;
  }
  return "";
}

function editor(c: Ctx, camp: Camp, L: any) {
  const { sb, view, esc, toast } = c;
  let saved = JSON.stringify(camp), count = -1, prevT: any = 0, cntT: any = 0, saveT: any = 0;
  const srcs = Object.keys(L.sources || {}).sort((a, b) => (L.sources[b] - L.sources[a]));
  // bootcamp tags get their own section, like app users; other tags stay under "Tags"
  const isCamp = (t: string) => t === "bootcamp" || t.startsWith("bootcamp-") || t.includes("bootcamp");
  const tagsAll = Object.keys(L.tags || {}).sort((a, b) => (a === "bootcamp" ? -1 : b === "bootcamp" ? 1 : L.tags[b] - L.tags[a]));
  const camps = tagsAll.filter(isCamp), tagsL = tagsAll.filter((t) => !isCamp(t));
  const pdfsL = Object.keys(L.pdfs || {}).sort(pdfOrder);
  camp.audience = toRules(camp.audience);
  // values for each kind of line: [token, label, count]
  const VALS: Record<string, [string, string, number | null][]> = {
    list: [["all", "Email list (everyone subscribed)", L.all], ...srcs.map((x) => ["src:" + x, SRC[x] || x, L.sources[x]] as [string, string, number]), ...APP_LISTS.map(([k, l]) => [k, "App: " + l, L.app?.[k] ?? 0] as [string, string, number])],
    tag: [...camps, ...tagsL].map((t) => ["tag:" + t, tagLong(t), L.tags[t]] as [string, string, number]),
    level: SEG_GROUPS[1][1].map((k) => ["seg:" + k, SEG[k], L.segs?.[k] ?? 0] as [string, string, number]),
    pdf: [["pdf:any", "any PDF", L.pdf_any ?? 0], ...pdfsL.map((p) => ["pdf:" + p, pdfName(p), L.pdfs[p]] as [string, string, number])],
    seg: [...SEG_GROUPS[0][1], ...SEG_GROUPS[2][1], ...SEG_GROUPS[3][1]].map((k) => ["seg:" + k, SEG[k], L.segs?.[k] ?? 0] as [string, string, number]),
    email: CAMPS.map((x) => [x.id, x.name, x.got] as [string, string, number]),
  };
  const fieldsHere = FIELDS.filter((F) => VALS[F.k]?.length);
  const sel = (r: string, items: [string, string][], on: string) => `<select data-r="${r}">${items.map(([k, l]) => `<option value="${esc(k)}" ${k === on ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const drawRules = () => {
    const a = camp.audience, box = view.querySelector("#rules") as HTMLElement; if (!box) return;
    box.innerHTML = (a.rules || []).map((r, i) => {
      const F = FIELDS.find((x) => x.k === r.f) || FIELDS[0];
      const vals = VALS[F.k] || [];
      return `<div class="mkrule" data-i="${i}"><span class="mkj">${i ? (a.mode === "any" ? "or" : "and") : "Who"}</span>
        ${sel("f", fieldsHere.map((x) => [x.k, x.label]), F.k)}${sel("op", F.ops.map((o) => [o.k, o.label]), r.op)}
        ${sel("v", vals.map(([k, l, nn]) => [k, nn == null ? l : `${l} (${n(nn)})`]), r.v)}
        <button type="button" class="mkrx" data-r="x" title="Remove this condition" aria-label="Remove">×</button></div>`;
    }).join("") || `<p class="empty">No conditions yet: add one to choose who gets this email.</p>`;
  };
  const setRule = (i: number, part: Partial<Rule>) => {
    const r = { ...camp.audience.rules![i], ...part };
    const F = FIELDS.find((x) => x.k === r.f)!;
    if (part.f) { r.op = F.ops[0].k; r.v = VALS[F.k]?.[0]?.[0] ?? ""; }
    Object.assign(r, tokOf(r.f, r.op, r.v));
    camp.audience.rules![i] = r;
  };
  const localNow = () => { const d = new Date(Date.now() + 36e5); d.setMinutes(0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

  view.innerHTML = `<div class="mkroot">
    <div class="bar"><a class="btn alt sm" href="#email">← All emails</a><h1 style="font-size:22px">${esc(camp.status === "scheduled" ? "Scheduled email" : "Write an email")}</h1><span class="grow"></span>
      <span class="note" id="svd"></span><button class="btn alt sm" id="dup" type="button">Duplicate</button><button class="btn alt sm" id="delc" type="button">Delete</button></div>
    ${camp.status === "scheduled" ? `<div class="mksched">Scheduled for <b>${esc(when(camp.scheduled_at))}</b>. You can still edit it: the latest saved version goes out. <button class="btn alt sm" id="unsch" type="button">Cancel the schedule</button></div>` : ""}
    <div class="mked">
      <div class="mkl1">
        <section class="sc"><div class="g2">
          <div class="fld wide"><label>Subject <span class="hint" id="sjn"></span></label><input id="subject" value="${esc(camp.subject)}" placeholder="What the inbox shows first" maxlength="150"></div>
          <div class="fld wide"><label>Preview text <span class="hint">the grey line after the subject in the inbox</span></label><input id="preheader" value="${esc(camp.preheader)}" placeholder="Optional, one short sentence" maxlength="200"></div>
          <div class="fld"><label>From</label><select id="sender">${SENDERS.map((s) => `<option value="${s.k}" ${s.k === camp.sender ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select><p class="note" id="sndr" style="margin:4px 0 0"></p></div>
          <div class="fld"><label>Name <span class="hint">only you see it</span></label><input id="cname" value="${esc(camp.name)}"></div>
        </div></section>
        <section class="sc"><header><h2>Content</h2><span class="note">Type <b>{{first_name}}</b> for the person's first name (“there” when we don't know it)</span></header>
          <div id="blocks"></div>
          <p class="note" style="margin:4px 0 10px">Every email ends with the Mandarin Zest signature by itself: the app, mandarinzest.com and the Instagram, YouTube, Substack, LinkedIn and Discord icons. No need to add them.</p>
          <div class="adder"><b>Add</b>${[["p", "Text"], ["h", "Heading"], ["h3", "Subheading"], ["img", "Image"], ["btn", "Button"], ["app", "App card"], ["hr", "Divider"], ["sign", "Signature"]].map(([t, l]) => `<button type="button" data-add="${t}">${l}</button>`).join("")}</div>
        </section>
        <section class="sc"><header><h2>Who gets it</h2><span class="mkcount" id="cnt">…</span></header>
          <p class="mkmode">Send to people who match <select id="mode"><option value="all" ${camp.audience.mode !== "any" ? "selected" : ""}>all of these conditions</option><option value="any" ${camp.audience.mode === "any" ? "selected" : ""}>any of these conditions</option></select></p>
          <div id="rules" class="mkrules"></div>
          <button type="button" class="btn alt sm" id="addrule">+ Add condition</button>
          <p class="note">Example: “Tag has Former customers” and “Past email didn't open Christmas 2026”. “Didn't open” and “didn't click” only count people who received that email. People who unsubscribed or bounced never get emails, and each person gets the email once.</p>
        </section>
        <section class="sc"><header><h2>Send</h2></header>
          <div class="mksend">
            <div class="fld"><label>Send a test to <span class="hint">up to 5 addresses, separated by commas</span></label><div style="display:flex;gap:8px"><input id="testto" placeholder="Your email"><button class="btn alt" id="test" type="button">Send test</button></div></div>
            <div class="mkgo"><button class="btn green" id="now" type="button">Send now</button>
              <span>or schedule for</span><input type="datetime-local" id="at" value="${camp.scheduled_at ? new Date(new Date(camp.scheduled_at).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : localNow()}"><button class="btn alt" id="sch" type="button">Schedule</button></div>
            <p class="note">Times are in your computer's time zone (${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}). Replies go to contact@mandarinzest.com.</p>
          </div>
        </section>
      </div>
      <div class="mkr"><div class="mkpv"><div class="mkpvh"><span id="pfrom"></span><b id="psubj"></b><span id="ppre"></span></div><iframe id="pv" title="Preview"></iframe></div>
        <p class="note">Preview, with your name as the first name. Tracking and the unsubscribe link are added when it's sent.</p></div>
    </div></div>`;
  const root = view.querySelector(".mkroot") as HTMLElement; // listeners go on this, not on #view (it stays between pages)
  const $ = (s: string) => view.querySelector(s) as HTMLElement;
  const inp = (s: string) => view.querySelector(s) as HTMLInputElement;
  const sndr = () => { const s = SENDERS.find((x) => x.k === camp.sender)!; $("#sndr").textContent = `${s.addr} · ${s.use}`; };
  const sj = () => { const l = inp("#subject").value.length; $("#sjn").textContent = l > 60 ? `${l} characters: phones cut it after about 40 to 60` : ""; };
  sndr(); sj();

  const draw = () => {
    $("#blocks").innerHTML = camp.blocks.map((b, i) => `<div class="blk" data-i="${i}">${blockHTML(c, b, i, camp.sender)}</div>`).join("") || `<p class="note">Add a block below.</p>`;
  };
  const collect = () => {
    camp.subject = inp("#subject").value; camp.preheader = inp("#preheader").value; camp.name = inp("#cname").value || "Untitled email";
    camp.sender = (view.querySelector("#sender") as HTMLSelectElement).value;
    view.querySelectorAll<HTMLElement>("#blocks .blk").forEach((el) => {
      const b = camp.blocks[Number(el.dataset.i)];
      el.querySelectorAll<HTMLInputElement>("input[data-k]").forEach((x) => ((b as any)[x.dataset.k!] = x.value.trim()));
      const ce = el.querySelector<HTMLElement>("[contenteditable]"); if (ce) b.html = ce.innerHTML.replace(/<br>$/, "");
    });
  };
  const save = async (quiet = true) => {
    collect();
    const now = JSON.stringify(camp);
    if (now === saved) return true;
    const { error } = await sb.from("mk_campaigns").update({ name: camp.name, subject: camp.subject, preheader: camp.preheader, sender: camp.sender, blocks: camp.blocks, audience: camp.audience, updated_at: new Date().toISOString() }).eq("id", camp.id);
    if (error) { toast(error.message, true); return false; }
    saved = now; c.setDirty(false); $("#svd").textContent = "Saved " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (!quiet) toast("Saved");
    return true;
  };
  const preview = () => {
    clearTimeout(prevT);
    prevT = setTimeout(async () => {
      collect();
      try {
        const r = await fn(c, { action: "preview", draft: camp });
        (view.querySelector("#pv") as HTMLIFrameElement).srcdoc = r.html.replace("<head>", '<head><base target="_blank">');
        $("#pfrom").textContent = r.from.replace(/<.*>/, "").trim(); $("#psubj").textContent = r.subject || "(no subject)"; $("#ppre").textContent = camp.preheader;
      } catch (e) { $("#psubj").textContent = "Preview failed: " + (e as Error).message; }
    }, 600);
  };
  const recount = () => {
    clearTimeout(cntT);
    cntT = setTimeout(async () => {
      collect();
      $("#cnt").textContent = "counting…";
      try { count = (await fn(c, { action: "count", audience: camp.audience })).count; $("#cnt").textContent = `${n(count)} ${count === 1 ? "person" : "people"}`; }
      catch (e) { $("#cnt").textContent = (e as Error).message; }
    }, 400);
  };
  const changed = () => { c.setDirty(true); $("#svd").textContent = "Not saved yet"; clearTimeout(saveT); saveT = setTimeout(() => save(), 2000); preview(); };

  draw(); drawRules(); preview(); recount();
  ($("#mode") as HTMLSelectElement).onchange = (e) => { camp.audience.mode = (e.target as HTMLSelectElement).value as "all" | "any"; drawRules(); recount(); changed(); };
  ($("#addrule") as HTMLElement).onclick = () => {
    const last = camp.audience.rules?.[camp.audience.rules.length - 1];
    const f = last?.f === "list" ? "tag" : last?.f || "list", F = FIELDS.find((x) => x.k === f)!;
    const v = VALS[f]?.[0]?.[0] ?? ""; camp.audience.rules = [...(camp.audience.rules || []), { f, op: F.ops[0].k, v, ...tokOf(f, F.ops[0].k, v) }];
    drawRules(); recount(); changed();
  };
  (view.querySelector("#rules") as HTMLElement).addEventListener("change", (e) => {
    const t = e.target as HTMLSelectElement, row = t.closest<HTMLElement>(".mkrule"); if (!row) return;
    setRule(Number(row.dataset.i), { [t.dataset.r!]: t.value } as Partial<Rule>); drawRules(); recount(); changed();
  });
  (view.querySelector("#rules") as HTMLElement).addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-r=x]"); if (!b) return;
    camp.audience.rules!.splice(Number(b.closest<HTMLElement>(".mkrule")!.dataset.i), 1); drawRules(); recount(); changed();
  });
  root.addEventListener("input", (e) => {
    const t = e.target as HTMLElement;
    if (t.id === "subject") sj();
    changed();
  });
  root.addEventListener("change", (e) => {
    const t = e.target as HTMLElement;
    if (t.id === "sender") { collect(); sndr(); draw(); changed(); }
    if (t.matches("input[data-k=src]")) { collect(); draw(); }
  });
  root.addEventListener("mousedown", (e) => { if ((e.target as HTMLElement).closest("[data-cmd]")) e.preventDefault(); });
  root.addEventListener("click", async (e) => {
    const t = e.target as HTMLElement, btn = t.closest<HTMLElement>("button");
    if (!btn) return;
    const d = btn.dataset;
    if (d.add) { collect(); camp.blocks.push(d.add === "btn" ? { t: "btn", label: "Try the app free", url: "https://app.mandarinzest.com/" } : d.add === "sign" ? { t: "sign", text: "Talk soon," } : { t: d.add }); draw(); changed(); return; }
    if (d.del || d.up || d.down) {
      collect();
      const i = Number(d.del ?? d.up ?? d.down), j = d.up ? i - 1 : i + 1;
      if (d.del) camp.blocks.splice(i, 1);
      else if (j >= 0 && j < camp.blocks.length) [camp.blocks[i], camp.blocks[j]] = [camp.blocks[j], camp.blocks[i]];
      draw(); changed(); return;
    }
    if (d.cmd) {
      const ce = btn.closest(".blk")?.querySelector<HTMLElement>("[contenteditable]"); if (!ce) return;
      if (document.activeElement !== ce) ce.focus();
      if (d.cmd === "link") { const u = prompt("Link address (https://…)"); if (u && /^(https?:\/\/|mailto:)/i.test(u.trim())) document.execCommand("createLink", false, u.trim()); }
      else if (d.cmd === "first") document.execCommand("insertText", false, "{{first_name}}");
      else document.execCommand(d.cmd);
      changed(); return;
    }
    if (d.upl) { const url = await uploadEmailImage(c); if (url) { collect(); camp.blocks[Number(d.upl)].src = url; draw(); changed(); } return; }
    if (btn.id === "test") {
      if (!(await save())) return;
      btn.setAttribute("disabled", ""); btn.textContent = "Sending…";
      try { const r = await fn(c, { action: "test", campaign: camp.id, to: inp("#testto").value.split(/[,;\s]+/).filter(Boolean) }); toast("Test sent to " + r.sent.join(", ")); }
      catch (er) { toast((er as Error).message, true); }
      btn.removeAttribute("disabled"); btn.textContent = "Send test"; return;
    }
    if (btn.id === "now" || btn.id === "sch") {
      if (!(await save())) return;
      if (!camp.subject.trim()) { toast("Add a subject first", true); return; }
      if (count <= 0) { toast("Nobody would get this email: pick who gets it", true); return; }
      const at = btn.id === "sch" ? new Date(inp("#at").value) : null;
      if (at && (isNaN(+at) || +at < Date.now() + 6e4)) { toast("Pick a time in the future", true); return; }
      const who = `${n(count)} ${count === 1 ? "person" : "people"}`;
      if (!confirm(at ? `Schedule “${camp.subject}” for ${when(at.toISOString())}, to about ${who}?` : `Send “${camp.subject}” to ${who} now, from ${SENDERS.find((s) => s.k === camp.sender)!.name}?\n\nThis can't be undone once it's sent.`)) return;
      btn.setAttribute("disabled", "");
      try {
        await fn(c, { action: "start", campaign: camp.id, at: at ? at.toISOString() : undefined });
        toast(at ? "Scheduled" : "Sending started"); c.setDirty(false); campaign(c, camp.id);
      } catch (er) { toast((er as Error).message, true); btn.removeAttribute("disabled"); }
      return;
    }
    if (btn.id === "unsch") {
      const { error } = await sb.from("mk_campaigns").update({ status: "draft", scheduled_at: null }).eq("id", camp.id).eq("status", "scheduled");
      if (error) toast(error.message, true); else { toast("Back to draft"); campaign(c, camp.id); }
      return;
    }
    if (btn.id === "dup") { await save(); return newCampaign(c, camp); }
    if (btn.id === "delc") {
      if (!confirm("Delete this draft? This can't be undone.")) return;
      const { error } = await sb.from("mk_campaigns").delete().eq("id", camp.id).in("status", ["draft", "scheduled"]);
      if (error) toast(error.message, true); else { c.setDirty(false); location.hash = "email"; }
    }
  });
}

// email images: JPEG (or PNG when transparent), max 1200 px wide. WebP doesn't show in Outlook.
async function uploadEmailImage(c: Ctx): Promise<string | null> {
  const file = await new Promise<File | null>((res) => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => res(i.files?.[0] || null); i.click(); });
  if (!file) return null;
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) { c.toast("That file isn't an image", true); return null; }
  const scale = Math.min(1, 1200 / img.width), cv = document.createElement("canvas");
  cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
  const g = cv.getContext("2d")!; g.drawImage(img, 0, 0, cv.width, cv.height);
  const px = g.getImageData(0, 0, cv.width, cv.height).data; let alpha = false;
  for (let k = 3; k < px.length; k += 4 * 7) if (px[k] < 250) { alpha = true; break; }
  const type = alpha ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, type, 0.86));
  if (!blob) return null;
  const name = `email/${Date.now().toString(36)}-${file.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "image"}.${alpha ? "png" : "jpg"}`;
  c.toast("Uploading…");
  const { error } = await c.sb.storage.from("site-images").upload(name, blob, { contentType: type, cacheControl: "31536000" });
  if (error) { c.toast(error.message, true); return null; }
  return c.sb.storage.from("site-images").getPublicUrl(name).data.publicUrl;
}

/* ---------------- report (sending / sent) ---------------- */
async function report(c: Ctx, camp: any) {
  const { sb, view, esc } = c;
  const [{ data: rows }, { data: lk }, pv] = await Promise.all([
    sb.rpc("mk_campaign_stats"), sb.rpc("mk_link_clicks", { p_campaign: camp.id }), fn(c, { action: "preview", draft: camp }).catch(() => null),
  ]);
  const r = (rows || []).find((x: any) => x.id === camp.id) || {};
  const s = Number(r.sent || 0), total = Number(r.total || 0), st = STATUS[camp.status];
  const links: string[] = lk?.links || [], clicks = lk?.clicks || {};
  const linkRows = links.map((u, i) => ({ u, k: Number(clicks[i] || 0) })).sort((a, b) => b.k - a.k);
  view.innerHTML = `
    <div class="bar"><a class="btn alt sm" href="#email">← All emails</a><h1 style="font-size:22px">${esc(camp.subject)}</h1><span class="pill" style="background:${st[1]}">${st[0]}</span><span class="grow"></span>
      ${camp.status === "sending" ? `<button class="btn alt sm" id="stop" type="button">Stop sending</button>` : ""}<button class="btn alt sm" id="dup" type="button">Duplicate as a new email</button></div>
    <p class="period">${esc(camp.name)} · from ${esc(SENDERS.find((x) => x.k === camp.sender)?.name || camp.sender)} · ${esc(audText(camp.audience))}${camp.sent_at ? ` · sent ${esc(when(camp.sent_at))}` : camp.started_at ? ` · started ${esc(when(camp.started_at))}` : ""}</p>
    ${camp.status === "sending" ? `<div class="mkprog"><span style="width:${total ? (s / total) * 100 : 0}%"></span></div><p class="note">${n(s)} of ${n(total)} sent. About 400 go out every minute; this page updates by itself.</p>` : ""}
    <div class="kpis">
      ${tile("Sent", n(s), total > s && camp.status !== "sending" ? `${n(total - s)} not sent (${n(r.failed)} failed)` : "")}
      ${tile("Opened", pct(r.opened, s), `${n(r.opened)} people`)}
      ${tile("Clicked", pct(r.clicked, s), `${n(r.clicked)} people · ${pct(r.clicked, r.opened)} of openers`)}
      ${tile("Unsubscribed", n(r.unsubscribed), pct(r.unsubscribed, s))}
    </div>
    <div class="mked"><div class="mkl1">
      <section class="sc"><header><h2>Clicks per link</h2></header>${linkRows.length ? `<div class="mtab"><table><tr><th>Link</th><th>People</th></tr>${linkRows.map((x) => `<tr><td><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.u.replace(/^https?:\/\//, "").replace(/[?&]utm_[^&]+/g, "").replace(/\?$/, "").slice(0, 70))}</a></td><td>${n(x.k)}</td></tr>`).join("")}</table></div>` : `<p class="empty">No links yet.</p>`}
        <p class="note">Opens are counted when the email's images load, so some apps count more or fewer than the real number. Clicks are reliable.</p></section>
      <section class="sc"><header><h2>Recipients</h2><input id="rq" placeholder="Search an email" style="max-width:220px"></header><div id="rl" class="mtab"><p class="note">Loading…</p></div></section>
    </div><div class="mkr"><div class="mkpv"><iframe id="pv" title="The email"></iframe></div></div></div>`;
  if (pv) (view.querySelector("#pv") as HTMLIFrameElement).srcdoc = pv.html.replace("<head>", '<head><base target="_blank">');
  const loadR = async (q = "") => {
    let qq = sb.from("mk_sends").select("email,status,sent_at,opened_at,clicked_at,error").eq("campaign_id", camp.id).order("clicked_at", { ascending: false, nullsFirst: false }).order("opened_at", { ascending: false, nullsFirst: false }).limit(200);
    if (q) qq = qq.ilike("email", `%${q}%`);
    const { data } = await qq;
    (view.querySelector("#rl") as HTMLElement).innerHTML = `<table><tr><th>Email</th><th>Status</th><th>Opened</th><th>Clicked</th></tr>${(data || []).map((x: any) => `<tr><td>${esc(x.email)}</td><td><small title="${esc(x.error || "")}">${esc(x.status)}</small></td><td>${x.opened_at ? "✓" : ""}</td><td>${x.clicked_at ? "✓" : ""}</td></tr>`).join("")}</table>`;
  };
  loadR();
  let qT: any; (view.querySelector("#rq") as HTMLInputElement).oninput = (e) => { clearTimeout(qT); qT = setTimeout(() => loadR((e.target as HTMLInputElement).value.trim()), 300); };
  (view.querySelector("#dup") as HTMLElement).onclick = () => newCampaign(c, camp);
  const stop = view.querySelector("#stop") as HTMLElement | null;
  if (stop) stop.onclick = async () => { if (!confirm("Stop sending? People who haven't got it yet won't get it.")) return; try { await fn(c, { action: "cancel", campaign: camp.id }); campaign(c, camp.id); } catch (e) { c.toast((e as Error).message, true); } };
  clearInterval(timer);
  if (camp.status === "sending") timer = setInterval(() => { if (location.hash === "#email-" + camp.id) campaign(c, camp.id); else clearInterval(timer); }, 15000);
}

/* ---------------- contacts ---------------- */
function parseCSV(t: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], f = "", q = false;
  t = t.replace(/^\uFEFF/, "");
  const semi = !t.slice(0, t.indexOf("\n") > 0 ? t.indexOf("\n") : 500).includes(",");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === "," || (semi && ch === ";")) { row.push(f); f = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(f); f = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else f += ch;
  }
  row.push(f); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

// one card of the Segments overview: [token, label, count] rows, bars as a share of `of`
function segCard(title: string, rows: [string, string, number][], of: number, note: string, top: [string, string, number][] = [], foot = "") {
  const e = (x: any) => String(x ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
  const max = Math.max(1, ...rows.map((r) => r[2]), ...top.map((r) => r[2]));
  const line = (r: [string, string, number], big = false) => `<button type="button" class="segr${big ? " big" : ""}" data-seg="${e(r[0])}"><span class="sk">${e(r[1])}</span><span class="sb"><i style="width:${r[2] ? Math.max(2, (r[2] / max) * 100) : 0}%"></i></span><span class="sv">${n(r[2])}<small>${of ? pct(r[2], of) : ""}</small></span></button>`;
  // a toggle: closed by default, the headline (first big row, else first row) on the title; open state remembered
  const head = (top[0] || rows[0]);
  const key = "mk-seg-open:" + title;
  let open = false; try { open = localStorage.getItem(key) === "1"; } catch { /* private mode */ }
  return `<details class="segc" data-key="${e(key)}"${open ? " open" : ""}><summary><h3>${e(title)}</h3>${head ? `<span class="segh">${e(head[1])} <b>${n(head[2])}</b></span>` : ""}</summary>
    ${top.length ? top.map((r) => line(r, true)).join("") + `<div class="segsp"></div>` : ""}${rows.map((r) => line(r)).join("")}${foot ? `<p class="note">${e(foot)}</p>` : ""}<p class="note">${e(note)}</p></details>`;
}
// under a person's email: their level, downloads and what they clicked
function about(p: any) {
  const e = (x: any) => String(x ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
  const bits = [
    p.level ? `<b class="lvl" title="${e(p.level_from)}">${p.level === 7 ? "HSK 7-9" : "HSK " + p.level}</b>` : "",
    p.pdfs?.length ? "PDFs: " + e(p.pdfs.slice().sort(pdfOrder).map(pdfName).join(", ")) : "",
    p.clicked?.length ? "Clicked: " + e(p.clicked.filter((k: string) => k !== "other").join(", ")) : "",
  ].filter(Boolean);
  return bits.length ? `<br><small class="segme">${bits.join(" · ")}</small>` : "";
}

async function contacts(c: Ctx) {
  const { sb, view, esc, toast } = c;
  view.innerHTML = `<div class="bar"><h1>Email</h1><span class="grow"></span><button class="btn alt sm" id="exp" type="button">Download CSV</button><button class="btn" id="imp" type="button">Import from Kit (CSV)</button></div>${tabs("contacts")}<div id="cs"><p class="note">Loading…</p></div>`;
  wireTabs(view);
  const { data: L } = await sb.rpc("mk_lists");
  const srcs = Object.entries((L?.sources || {}) as Record<string, number>).sort((a, b) => b[1] - a[1]);
  const tgs = Object.entries((L?.tags || {}) as Record<string, number>).sort((a, b) => (a[0] === "bootcamp" ? -1 : b[0] === "bootcamp" ? 1 : b[1] - a[1]));
  const box = view.querySelector("#cs") as HTMLElement;
  box.innerHTML = `
    <div class="kpis">${tile("Subscribed", n(L?.all), "on the email list")}${tile("Unsubscribed", n(L?.unsubscribed))}${tile("Bounced or spam", n(L?.bounced), "never emailed again")}${tile("App users", n(L?.app?.["app-all"]), "can be emailed from Campaigns")}</div>
    <section class="sc"><header><h2>Where they came from</h2></header>${srcs.length ? `<div class="chips">${srcs.map(([k, v]) => `<span class="chip" data-src="${esc(k)}">${esc(SRC[k] || k)} · ${n(v)}</span>`).join("")}</div>` : `<p class="empty">Nobody yet. Import your Kit list, and new sign-ups from the website's forms appear here by themselves.</p>`}
      ${tgs.length ? `<h2 style="margin:14px 0 8px">Tags</h2><div class="chips">${tgs.map(([k, v]) => `<span class="chip" data-tag="${esc(k)}">${esc(tagLong(k))} · ${n(v)}</span>`).join("")}</div>` : ""}</section>
    <section class="sc"><header><h2>Segments</h2><span class="note">${n(L?.emailed)} of ${n(L?.all)} subscribed people have had an email from this board. Click a line to see who's in it.</span></header>
      <div class="segw">${segCard("Level (estimated)", SEG_GROUPS[1][1].filter((k) => k !== "lvl-none" && !/^lvl-(beg|int|adv)$/.test(k)).map((k) => ["seg:" + k, SEG[k], L?.segs?.[k] ?? 0]), L?.all, SEG_GROUPS[1][2],
          [["seg:lvl-beg", SEG["lvl-beg"], L?.segs?.["lvl-beg"] ?? 0], ["seg:lvl-int", SEG["lvl-int"], L?.segs?.["lvl-int"] ?? 0], ["seg:lvl-adv", SEG["lvl-adv"], L?.segs?.["lvl-adv"] ?? 0]], `${n(L?.segs?.["lvl-none"])} without a level yet (mostly the Kit list).`)}
        ${segCard("Interests", [["seg:int-taiwan", "Taiwanese Mandarin", L?.segs?.["int-taiwan"] ?? 0]], L?.all, SEG_GROUPS[0][2])}
        ${segCard("Downloaded", [["pdf:any", "Any PDF", L?.pdf_any ?? 0], ...Object.keys(L?.pdfs || {}).sort(pdfOrder).map((p) => ["pdf:" + p, pdfName(p), L.pdfs[p]] as [string, string, number])], L?.all, "Every free PDF they asked for, on the old and the new website.")}
        ${segCard("Opens", SEG_GROUPS[2][1].map((k) => ["seg:" + k, SEG[k], L?.segs?.[k] ?? 0]), L?.emailed, SEG_GROUPS[2][2] + " Percentages are of people emailed.")}
        ${segCard("Clicks", SEG_GROUPS[3][1].map((k) => ["seg:" + k, SEG[k], L?.segs?.[k] ?? 0]), L?.emailed, SEG_GROUPS[3][2] + " Old welcome-email clicks (Free Guide sheet) count too.")}</div></section>
    <section class="sc"><header><h2>People</h2></header>
      <div class="pfilt"><input id="q" placeholder="Search a name or email">
      <select id="fs"><option value="">Everyone</option><option value="subscribed">Subscribed</option><option value="unsubscribed">Unsubscribed</option><option value="bounced">Bounced / spam</option></select>
      <select id="fsrc"><option value="">All sources</option>${srcs.map(([k]) => `<option value="${esc(k)}">${esc(SRC[k] || k)}</option>`).join("")}</select>
      <select id="ftag"><option value="">All tags</option>${tgs.map(([k]) => `<option value="${esc(k)}">${esc(tagLong(k))}</option>`).join("")}</select>
      <select id="fseg"><option value="">All segments</option>${SEG_GROUPS.map(([g, ks]) => `<optgroup label="${esc(g)}">${ks.map((k) => `<option value="seg:${k}">${esc(SEG[k])}</option>`).join("")}</optgroup>`).join("")}
        <optgroup label="Downloaded"><option value="pdf:any">Any PDF</option>${Object.keys(L?.pdfs || {}).sort(pdfOrder).map((p) => `<option value="pdf:${esc(p)}">${esc(pdfName(p))}</option>`).join("")}</optgroup></select></div>
      <div class="pcount"><span id="pn"></span><span class="grow"></span><button class="btn sm" type="button" id="pmail" title="Start a new email to everyone subscribed who matches these filters">Email these people →</button></div>
      <form id="add" class="mkadd"><input name="email" type="email" required placeholder="Add someone: email"><input name="first" placeholder="First name"><button class="btn alt sm" type="submit">Add</button></form>
      <div id="pl" class="mtab"><p class="note">Loading…</p></div></section>`;
  const q = box.querySelector("#q") as HTMLInputElement, fs = box.querySelector("#fs") as HTMLSelectElement, fsrc = box.querySelector("#fsrc") as HTMLSelectElement, ftag = box.querySelector("#ftag") as HTMLSelectElement, fseg = box.querySelector("#fseg") as HTMLSelectElement;
  // sort (31 Dec 2026): click Joined, Emails, Opened or Clicked to rank everyone by it (most first; click again for least first)
  let sort = "created_at", asc = false;
  const COLS: [string, string][] = [["created_at", "Joined"], ["sent_n", "Emails"], ["open_n", "Opened"], ["click_n", "Clicked"]];
  const head = () => COLS.map(([k, l]) => `<th><button type="button" class="thsort ${sort === k ? "on" : ""}" data-sort="${k}" title="Sort by ${l.toLowerCase()}">${l}${sort === k ? (asc ? " ▲" : " ▼") : ""}</button></th>`).join("");
  const load = async () => {
    let qq = sb.from("mk_contacts").select("email,name,first_name,sources,tags,status,created_at,sent_n,open_n,click_n,level,level_from,pdfs,clicked", { count: "exact" }).order(sort, { ascending: asc, nullsFirst: false });
    if (sort === "open_n") qq = qq.order("click_n", { ascending: asc, nullsFirst: false });
    if (sort === "click_n") qq = qq.order("open_n", { ascending: asc, nullsFirst: false });
    if (sort !== "created_at") qq = qq.order("created_at", { ascending: false });
    qq = qq.limit(200);
    const s = q.value.trim().replace(/[%,()]/g, "");
    if (s) qq = qq.or(`email.ilike.%${s}%,name.ilike.%${s}%,first_name.ilike.%${s}%`);
    if (fs.value === "bounced") qq = qq.in("status", ["bounced", "complained"]); else if (fs.value) qq = qq.eq("status", fs.value);
    if (fsrc.value) qq = qq.contains("sources", [fsrc.value]);
    if (ftag.value) qq = qq.contains("tags", [ftag.value]);
    const sg = fseg.value;
    if (sg === "pdf:any") qq = qq.neq("pdfs", "{}"); else if (sg.startsWith("pdf:")) qq = qq.contains("pdfs", [sg.slice(4)]); else if (sg) qq = qq.contains("seg", [sg.slice(4)]);
    const { data, count, error } = await qq;
    const pl = box.querySelector("#pl") as HTMLElement;
    // how many match, and the button to email them (1 Jan 2027)
    const filtered = !!(s || fs.value || fsrc.value || ftag.value || sg);
    box.querySelector("#pn")!.innerHTML = error ? "" : `<b>${n(count || 0)}</b> ${count === 1 ? "person" : "people"}${filtered ? " match these filters" : " in all"}`;
    const pm = box.querySelector("#pmail") as HTMLButtonElement;
    pm.hidden = !filtered || !!s || fs.value === "unsubscribed" || fs.value === "bounced";
    if (error) { pl.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
    pl.innerHTML = `<table class="mlist"><tr><th>Person</th><th>From</th>${head()}<th></th></tr>
      ${(data || []).map((p: any) => `<tr class="${p.status === "subscribed" ? "" : "off"}"><td><b>${esc(p.first_name || p.name || "")}</b> ${esc(p.email)}${p.tags?.length ? `<br><small>${esc(p.tags.map(tagLong).join(", "))}</small>` : ""}${about(p)}</td>
        <td><small>${esc((p.sources || []).map((x: string) => SRC[x] || x).join(", "))}</small></td><td><small>${esc(new Date(p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" }))}</small></td>
        <td>${n(p.sent_n)}</td><td>${n(p.open_n)}</td><td>${n(p.click_n)}</td>
        <td>${p.status === "subscribed" ? `<button class="btn alt sm" data-un="${esc(p.email)}">Unsubscribe</button>` : p.status === "unsubscribed" ? `<button class="btn alt sm" data-re="${esc(p.email)}" title="Only if they asked to come back">Resubscribe</button>` : `<small>${esc(p.status)}</small>`}</td></tr>`).join("") || `<tr><td colspan="7"><p class="empty">Nobody matches.</p></td></tr>`}</table>
      ${(count || 0) > 200 ? `<p class="note">Showing ${sort === "created_at" && !asc ? "the newest" : "the first"} 200 of ${n(count || 0)}${sort === "created_at" ? "" : ` (by ${COLS.find(([k]) => k === sort)![1].toLowerCase()})`}. Search to find someone.</p>` : ""}`;
  };
  (box.querySelector("#pmail") as HTMLButtonElement).onclick = () => {
    // the filters become the email's audience (only subscribed people ever get emails)
    const rules: Rule[] = [{ f: "list", op: "is", v: "all", tok: "all", not: false }];
    if (fsrc.value) rules.push({ f: "list", op: "is", v: "src:" + fsrc.value, tok: "src:" + fsrc.value, not: false });
    if (ftag.value) rules.push({ f: "tag", op: "is", v: "tag:" + ftag.value, tok: "tag:" + ftag.value, not: false });
    if (fseg.value) rules.push({ f: fieldOf(fseg.value), op: "is", v: fseg.value, tok: fseg.value, not: false });
    newCampaign(c, undefined, { mode: "all", rules });
  };
  let t: any; q.oninput = () => { clearTimeout(t); t = setTimeout(load, 300); }; fs.onchange = load; fsrc.onchange = load; ftag.onchange = load; fseg.onchange = load;
  box.querySelectorAll<HTMLDetailsElement>("details.segc").forEach((d) => d.addEventListener("toggle", () => { try { localStorage.setItem(d.dataset.key!, d.open ? "1" : "0"); } catch { /* private mode */ } }));
  box.querySelectorAll<HTMLElement>("[data-seg]").forEach((r) => (r.onclick = () => { fseg.value = r.dataset.seg!; fs.value = "subscribed"; load(); box.querySelector("#pl")?.scrollIntoView({ behavior: "smooth", block: "start" }); }));
  box.querySelectorAll<HTMLElement>("[data-src]").forEach((ch) => (ch.onclick = () => { fsrc.value = ch.dataset.src!; load(); }));
  box.querySelectorAll<HTMLElement>("[data-tag]").forEach((ch) => (ch.onclick = () => { ftag.value = ch.dataset.tag!; load(); }));
  load();
  box.addEventListener("click", async (e) => {
    const so = (e.target as HTMLElement).closest<HTMLElement>("[data-sort]");
    if (so) { const k = so.dataset.sort!; if (k === sort) asc = !asc; else { sort = k; asc = false; } load(); return; }
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-un],[data-re]"); if (!b) return;
    const un = !!b.dataset.un, em = b.dataset.un || b.dataset.re!;
    if (!un && !confirm(`Resubscribe ${em}? Only do this if they asked to get emails again.`)) return;
    const { error } = await sb.from("mk_contacts").update({ status: un ? "unsubscribed" : "subscribed", unsub_at: un ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("email", em);
    if (error) toast(error.message, true); else { toast(un ? "Unsubscribed" : "Subscribed again"); load(); }
  });
  (box.querySelector("#add") as HTMLFormElement).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement), em = String(fd.get("email")).trim(), first = String(fd.get("first")).trim();
    const { data, error } = await sb.rpc("mk_import", { p_rows: [{ email: em, first_name: first, name: first }], p_source: "manual", p_tags: [] });
    if (error) toast(error.message, true); else { toast(data.added ? "Added" : "Already on the list (updated)"); (e.target as HTMLFormElement).reset(); load(); }
  };
  (view.querySelector("#imp") as HTMLElement).onclick = () => importKit(c, () => contacts(c));
  (view.querySelector("#exp") as HTMLElement).onclick = async () => {
    const all: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await sb.from("mk_contacts").select("email,first_name,name,status,sources,tags,created_at,level,pdfs,clicked,sent_n,open_n,click_n").order("created_at").range(from, from + 999);
      all.push(...(data || [])); if (!data || data.length < 1000) break;
    }
    const cell = (v: any) => `"${String(Array.isArray(v) ? v.join(", ") : v ?? "").replace(/"/g, '""')}"`;
    const csv = ["email,first_name,name,status,sources,tags,joined,hsk_level,pdfs,emails,opened,clicked,clicked_on", ...all.map((p) => [p.email, p.first_name, p.name, p.status, p.sources, p.tags, p.created_at?.slice(0, 10), p.level ?? "", p.pdfs, p.sent_n, p.open_n, p.click_n, p.clicked].map(cell).join(","))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" })); a.download = "mandarin-zest-email-list.csv"; a.click();
  };
}

function importKit(c: Ctx, done: () => void) {
  const { esc, sb, toast } = c;
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class="box" style="max-width:640px"><div class="bar"><b style="font-size:18px">Import your Kit list</b><span class="grow"></span><button class="btn alt sm" type="button" data-x>Close</button></div>
    <ol class="note" style="margin:0 0 12px;padding-left:18px;line-height:1.6"><li>In Kit, open <b>Subscribers</b>, select all, and choose <b>Export</b> (Kit emails you a CSV file).</li><li>Drop that file here. People who unsubscribed or bounced in Kit come in as unsubscribed, so they never get our emails.</li></ol>
    <div class="drop" id="kd"><b>Drop the CSV file here, or click to choose</b></div><div id="kr"></div></div>`;
  document.body.appendChild(m);
  m.addEventListener("click", (e) => { const t = e.target as HTMLElement; if (t === m || t.closest("[data-x]")) m.remove(); });
  const drop = m.querySelector("#kd") as HTMLElement, out = m.querySelector("#kr") as HTMLElement;
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".csv,text/csv"; inp.hidden = true; drop.appendChild(inp);
  const go = async (f?: File | null) => {
    if (!f) return;
    const rows = parseCSV(await f.text());
    if (rows.length < 2) { out.innerHTML = `<p class="msg">This file looks empty.</p>`; return; }
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const col = (re: RegExp) => head.findIndex((h) => re.test(h));
    const ce = col(/^(email|e-mail|email[ _]address|email_address|subscriber email)$/) >= 0 ? col(/^(email|e-mail|email[ _]address|email_address|subscriber email)$/) : col(/mail/);
    const cf = col(/^(first[ _]?name|firstname|prénom)$/), cn = col(/^(name|full[ _]name)$/), ct = col(/^tags?$/), cs = col(/^(status|subscriber state)$/) >= 0 ? col(/^(status|subscriber state)$/) : col(/^state$/); // Kit also has a "state" column for the region
    if (ce < 0) { out.innerHTML = `<p class="msg">No email column found. Columns in this file: ${esc(head.join(", "))}</p>`; return; }
    const people: any[] = []; let unsub = 0, unconf = 0;
    for (const r of rows.slice(1)) {
      const email = (r[ce] || "").trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
      const st = cs >= 0 ? (r[cs] || "").trim().toLowerCase() : "active";
      if (/inactive|unconfirm|pending/.test(st)) { unconf++; continue; }
      const off = /cancel|unsub|bounce|complain|cold|spam/.test(st);
      if (off) unsub++;
      // Kit's tags are comma-separated, and its automatic "Imported October 16th, 2026 at 10:22 PM" tags contain commas too: drop those
      const tags = ct >= 0 ? (r[ct] || "").replace(/Imported [A-Z][a-z]+ \d{1,2}(st|nd|rd|th)?, \d{4} at \d{1,2}:\d{2} [AP]M,?/g, "").split(",").map((t) => t.trim()).filter(Boolean).map((t) => t.toLowerCase().replace(/\s+/g, "-")).join(",") : "";
      const nm = (cf >= 0 ? r[cf] : cn >= 0 ? r[cn] : "").replace(/\s*\|\s*/g, " ").trim();
      people.push({ email, first_name: nm.split(/\s+/)[0] || "", name: nm, tags, unsub: off });
    }
    out.innerHTML = `<div class="sc" style="margin-top:12px"><p style="margin:0 0 8px"><b>${n(people.length)}</b> people found${unsub ? `, of whom <b>${n(unsub)}</b> unsubscribed or bounced in Kit (they'll stay unsubscribed)` : ""}.${unconf ? ` ${n(unconf)} never confirmed their sign-up in Kit and are skipped.` : ""}</p>
      <p class="note" style="margin:0 0 10px">Columns used: email “${esc(head[ce])}”${cf >= 0 ? `, first name “${esc(head[cf])}”` : ""}${ct >= 0 ? `, tags “${esc(head[ct])}”` : ""}${cs >= 0 ? `, status “${esc(head[cs])}”` : ""}.</p>
      <div class="fld"><label>Add a tag to all of them <span class="hint">optional</span></label><input id="ktag" placeholder="e.g. kit-2026"></div>
      <div style="margin-top:12px"><button class="btn" id="kgo" type="button">Import ${n(people.length)} people</button></div><p class="note" id="kst"></p></div>`;
    (out.querySelector("#kgo") as HTMLElement).onclick = async (e) => {
      const b = e.target as HTMLButtonElement; b.disabled = true;
      const tag = (out.querySelector("#ktag") as HTMLInputElement).value.trim();
      let added = 0, updated = 0;
      for (let i = 0; i < people.length; i += 500) {
        (out.querySelector("#kst") as HTMLElement).textContent = `Importing… ${n(Math.min(i + 500, people.length))} / ${n(people.length)}`;
        const { data, error } = await sb.rpc("mk_import", { p_rows: people.slice(i, i + 500), p_source: "kit", p_tags: tag ? [tag] : [] });
        if (error) { toast(error.message, true); b.disabled = false; return; }
        added += data.added; updated += data.updated;
      }
      toast(`Imported: ${n(added)} new, ${n(updated)} already there`);
      m.remove(); done();
    };
  };
  drop.addEventListener("click", (e) => { if (e.target !== inp) inp.click(); });
  inp.onchange = () => go(inp.files?.[0]);
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); go(e.dataTransfer?.files?.[0]); });
}


/* ---------------- automations: every automatic email, as a map ---------------- */
// Only the emails that keep running once the new website is live (the old site's Google-Sheet welcome email is left out).
// Counts: public.mk_auto_stats() (tables each sender stamps). Where the email is set up: the "lives" line, for whoever edits it.
type Auto = { k: string; name: string; when: string; who: string; rule?: string; subject: string; from: string; how: "email" | "fallback"; stat?: string; statNote?: string; lives: string };
const AUTO_GROUPS: { k: string; name: string; zh: string; tint: string; ink: string; note: string; items: Auto[] }[] = [
  { k: "pdf", name: "Free PDF sign-ups", zh: "下載", tint: "#fdeee5", ink: "#9a3f12", note: "Someone asks for a free PDF on the website.", items: [
    { k: "pdf", name: "Your PDF by email", when: "Right away", who: "Anyone who asks for a free PDF on the website", rule: "The same PDF to the same address once per 10 minutes; at most 12 a day per address. They join the email list (source: free PDF).", subject: "Your [PDF name] is here", from: "Mandarin Zest <hello@news.mandarinzest.com>", how: "email", stat: "pdf", lives: "Website · Supabase function pdf-send" },
  ] },
  { k: "trial", name: "7-day app trial", zh: "試用", tint: "#ecebfb", ink: "#3c3489", note: "Someone starts a free trial in the app. Each email points to one thing to do.", items: [
    { k: "nologin", name: "Haven't signed in yet", when: "24 h after starting", who: "People who started a trial but never signed in (often the code went to spam)", rule: "Once per trial.", subject: "Your free week of Mandarin is waiting for you 🍊", from: "Antoine from Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "nologin", lives: "App · trial-nologin" },
    { k: "d1", name: "Day 1 · your words are waiting", when: "Day 1", who: "Only people who didn't come back after their first day", rule: "Points to the flashcards.", subject: "“Your words are waiting for you (2 minutes)”, or “10 words today? It takes 4 minutes” if they haven't saved words yet", from: "Antoine from Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "d1", lives: "App · trial-journey" },
    { k: "d3", name: "Day 3 · read a story", when: "Day 3", who: "Only people who didn't use the app in the last 24 hours", rule: "Points to the Library.", subject: "Read a story in Chinese today 📖", from: "Antoine from Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "d3", lives: "App · trial-journey" },
    { k: "d5", name: "Day 5 · a real lesson", when: "Day 5", who: "Everyone still on the trial", rule: "Points to the University, plus one live session for US$2.50.", subject: "Try a real lesson (and a live class for US$2.50)", from: "Antoine from Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "d5", lives: "App · trial-journey" },
    { k: "ending", name: "Day 6 · your trial ends tomorrow", when: "About 24 h before the end", who: "Everyone on the trial", rule: "Starts with what they did (words, days), then the two plans, yearly first. Invites a reply.", subject: "Your free trial ends tomorrow: what's next? 🍊", from: "Antoine from Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "ending", lives: "App · trial-ending" },
    { k: "comeback", name: "Day 21 · come back", when: "About 2 weeks after the trial ended", who: "Only people who never paid", rule: "Code MZFRIENDS: 50% off the first month of Self-Study. Once per trial.", subject: "A little gift to get back to your Mandarin 🍊", from: "Antoine from Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "comeback", lives: "App · trial-comeback" },
  ] },
  { k: "class", name: "US$2.50 live class", zh: "體驗", tint: "#e3f4ec", ink: "#085041", note: "Someone pays for one trial session from the app.", items: [
    { k: "booked", name: "You're booked", when: "Within 5 minutes of paying", who: "Everyone who paid for a trial session", rule: "Adds them to the session in the Club calendar and sends the Meet link, in their own time zone.", subject: "You're booked: [session], [day and time]", from: "Mandarin Zest Club <club@mandarinzest.com>", how: "email", statNote: "Counted in the Trial bookings sheet", lives: "Google Apps Script · trial-bookings" },
    { k: "thanks", name: "謝謝 for joining", when: "About 1 h after the session", who: "Everyone who booked that session", rule: "Invites them to join the Club.", subject: "谢谢 for joining us today, [name]!", from: "Mandarin Zest Club <club@mandarinzest.com>", how: "email", statNote: "Counted in the Trial bookings sheet", lives: "Google Apps Script · trial-bookings" },
  ] },
  { k: "members", name: "Members", zh: "會員", tint: "#e5effa", ink: "#0c447c", note: "Club and Self-Study members, and people on a trial, while they use the app.", items: [
    { k: "code", name: "Sign-in code", when: "Every time they sign in", who: "Members and people on a trial", rule: "A 6-digit code. A new email starts its free trial here.", subject: "Set in Supabase's sign-in email template", from: "Set in Supabase (Auth email settings)", how: "email", statNote: "Not counted", lives: "Supabase Auth email template (started by the app's send-code)" },
    { k: "sessions", name: "Session reminders", when: "1 h before · notes out · cancelled · moved", who: "Members who said “I'm in” (hosts get their own reminder)", rule: "An app notification first. Email only when they can't get notifications, and never if they turned emails off.", subject: "Starts in 1 hour: [session]", from: "Mandarin Zest Club <club@mandarinzest.com>", how: "fallback", stat: "sessions", lives: "App · sync (notify)" },
    { k: "letters", name: "New letter at the Post Office", when: "When a letter arrives", who: "The person it's for", rule: "App notification, or email when the app can't notify them and they allow email. The letter itself is never in the email.", subject: "✉️ A letter from [name]", from: "Mandarin Zest Club <club@mandarinzest.com>", how: "fallback", stat: "letters", statNote: "app notifications and emails", lives: "App · letter-notify" },
    { k: "hongbao", name: "Hongbao received", when: "When someone sends one", who: "The member who got it", rule: "App notification, email as a fallback.", subject: "🧧 You received a hongbao!", from: "Mandarin Zest Club <club@mandarinzest.com>", how: "fallback", stat: "hongbao", statNote: "app notifications and emails", lives: "App · hongbao-notify" },
    { k: "cancel", name: "Sad to see you go", when: "The day after cancelling", who: "Members who cancel their plan", rule: "One email per cancellation, with a short “why?” feedback link.", subject: "Sad to see you go, [name]", from: "Antoine & Dorota · Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "cancel", lives: "App · daily Stripe check (cancel)" },
  ] },
  { k: "alerts", name: "Alerts to you", zh: "通知", tint: "#efefef", ink: "#444444", note: "Emails to the team at contact@mandarinzest.com.", items: [
    { k: "bootcamp", name: "Bootcamp request", when: "Within 5 minutes", who: "contact@mandarinzest.com", rule: "A member tapped “Request to join” on a bootcamp. Reply goes straight to them.", subject: "Bootcamp request: [name] → [bootcamp]", from: "Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "bootcamp", lives: "App · bootcamp-notify" },
    { k: "issues", name: "Login problem", when: "Right away", who: "contact@mandarinzest.com", rule: "Someone used “Report a technical issue” on the sign-in page, with what we know about their account.", subject: "🛠 Login issue: [kind] ([email])", from: "Mandarin Zest <club@mandarinzest.com>", how: "email", stat: "issues", lives: "App · report-issue" },
    { k: "booking-alert", name: "Trial booking problem", when: "When something fails", who: "You", rule: "A paid trial booking couldn't be added to the calendar, or someone booked twice.", subject: "[Mandarin Zest] …", from: "Mandarin Zest alerts <club@mandarinzest.com>", how: "email", statNote: "Not counted", lives: "Google Apps Script · trial-bookings" },
  ] },
];

// preview copies made by scripts/email-previews.mjs (sample learner: Alex); emails without one show a note
const AUTO_PREVIEWS = new Set(["pdf", "nologin", "d1", "d3", "d5", "ending", "comeback", "booked", "thanks", "sessions", "letters", "hongbao", "cancel"]);
async function automations(c: Ctx) {
  const { sb, view, esc } = c;
  view.innerHTML = `<div class="bar"><h1>Email</h1></div>${tabs("auto")}<div id="au"><p class="note">Loading…</p></div>`;
  wireTabs(view);
  const { data: S, error } = await sb.rpc("mk_auto_stats");
  const box = view.querySelector("#au") as HTMLElement;
  if (error) { box.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  const all = AUTO_GROUPS.flatMap((g) => g.items);
  const cnt = (a: Auto) => (a.stat && S?.[a.stat] ? S[a.stat] : null) as { d30: number; all: number } | null;
  const sent30 = all.filter((a) => a.how === "email" && cnt(a)).reduce((t, a) => t + cnt(a)!.d30, 0) + (S?.sessions?.d30 ?? 0);
  const trialSteps: [string, number][] = [["Started a trial", S?.trials?.d30 ?? 0], ["Day 1 sent", S?.d1?.d30 ?? 0], ["Day 3 sent", S?.d3?.d30 ?? 0], ["Day 5 sent", S?.d5?.d30 ?? 0], ["Day 6 sent", S?.ending?.d30 ?? 0], ["Day 21 sent", S?.comeback?.d30 ?? 0]];
  const leaf = (g: (typeof AUTO_GROUPS)[number], a: Auto) => {
    const k = cnt(a);
    return `<button type="button" class="auleaf" data-a="${esc(a.k)}" aria-pressed="false" style="--ink:${g.ink}">
      <span class="audot ${a.how}" title="${a.how === "email" ? "Always an email" : "Email only when the app can't notify them"}"></span>
      <span class="aut"><b>${esc(a.name)}</b><small>${esc(a.when)}</small></span>
      <span class="aun">${k ? `${n(k.d30)}<small>30 days</small>` : `<small>${esc(a.statNote || "")}</small>`}</span></button>`;
  };
  box.innerHTML = `
    <div class="kpis">${tile("Automatic emails", String(all.length), "running now, kept with the new website")}${tile("Emails sent, last 30 days", n(sent30), "where we count them")}${tile("Trials started, last 30 days", n(S?.trials?.d30), "each one starts the trial emails")}</div>
    <section class="sc aumap">
      <div class="auroot"><span class="zh">郵件</span> Automatic emails</div>
      <div class="austem"></div>
      <div class="aubranches">${AUTO_GROUPS.map((g) => `<div class="aubr" style="--tint:${g.tint};--ink:${g.ink}">
        <div class="auhead"><span class="zh">${g.zh}</span><b>${esc(g.name)}</b><small>${esc(g.note)}</small></div>
        <div class="auleaves">${g.items.map((a) => leaf(g, a)).join("")}</div></div>`).join("")}</div>
      <p class="aulegend"><span><i class="audot email"></i>Always an email</span><span><i class="audot fallback"></i>App notification first, email only when the app can't reach them</span><span>Click an email for the details.</span></p>
    </section>
    <section class="sc" id="audetail"><p class="empty">Click an email on the map to see who gets it, when, and how many went out.</p></section>
    <section class="sc"><header><h2>Trial emails, last 30 days</h2><span class="note">Day 1 and Day 3 only go to people who drifted away, so fewer is good news.</span></header>
      <div class="aufunnel">${trialSteps.map(([l, v], i) => `<div class="aufs"><b>${n(v)}</b><small>${esc(l)}</small>${i ? `<span>${trialSteps[0][1] ? Math.round((v / trialSteps[0][1]) * 100) : 0}%</span>` : ""}</div>`).join("")}</div></section>`;
  const detail = box.querySelector("#audetail") as HTMLElement;
  box.querySelectorAll<HTMLElement>(".auleaf").forEach((b) => (b.onclick = () => {
    box.querySelectorAll(".auleaf").forEach((x) => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true");
    const g = AUTO_GROUPS.find((x) => x.items.some((a) => a.k === b.dataset.a))!, a = g.items.find((x) => x.k === b.dataset.a)!, k = cnt(a);
    const pv = AUTO_PREVIEWS.has(a.k) ? `/admin/email-previews/${a.k}.html` : "";
    detail.innerHTML = `<header><h2>${esc(a.name)}</h2><span class="aupill" style="background:${g.tint};color:${g.ink}">${esc(g.name)}</span><span class="aupill on">On</span></header>
      <div class="audw"><div class="audl">
        <div><dt>Who gets it</dt><dd>${esc(a.who)}</dd></div><div><dt>When</dt><dd>${esc(a.when)}</dd></div>
        <div><dt>Subject</dt><dd>${esc(a.subject)}</dd></div><div><dt>From</dt><dd>${esc(a.from)}</dd></div>
        <div><dt>How</dt><dd>${a.how === "email" ? "Always an email" : "An app notification first; an email only when the app can't reach them"}</dd></div>
        <div><dt>Sent</dt><dd>${k ? `<b>${n(k.d30)}</b> in the last 30 days · ${n(k.all)} in total${a.statNote ? ` (${esc(a.statNote)})` : ""}` : esc(a.statNote || "Not counted")}</dd></div>
        ${a.rule ? `<div class="wide"><dt>Rules</dt><dd>${esc(a.rule)}</dd></div>` : ""}
        <div class="wide"><dt>Set up in</dt><dd><code>${esc(a.lives)}</code> <span class="note">(ask Claude to change the wording or timing)</span></dd></div>
      </div>
      <div class="aupv">${pv ? `<div class="aupvbar"><span>Preview · sample learner “Alex”</span><a href="${pv}" target="_blank" rel="noopener">Open full size ↗</a></div>
        <iframe src="${pv}" title="Preview of ${esc(a.name)}" sandbox="allow-popups allow-popups-to-escape-sandbox" loading="lazy"></iframe>`
        : `<p class="empty">${a.k === "code" ? "This email is Supabase's sign-in template, so there's no preview here." : "A short plain alert to the team, so there's no preview."}</p>`}</div></div>`;
    detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }));
}
