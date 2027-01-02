// Stats board and contact-form inbox for the website dashboard (Dec 2026).
// Three sources, always labelled on the board:
//  - "Counter": our own cookie-free counter (site_events, filled by the site-hit function), counts every visitor
//  - "Worker": AI crawlers and search engine bots (site_bot_hits, counted by worker/index.ts), never counted as visitors
//  - "GA": Google Analytics 4 through the site-ga function (only visitors who accepted cookies; detailed)
//  - the app database: free trials, paying members, cancellations, contact messages, HSK words map sign-ups
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string };
type Row = { d: string[]; m: number[] };

const nf = new Intl.NumberFormat("en-US");
const n = (x: any) => nf.format(Math.round(Number(x) || 0));
const pct = (x: number) => `${Math.round(x * 100)}%`;
const money = (cents: number) => "US$" + nf.format(Math.round(cents / 100));
const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);
const taipeiToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const addDays = (d: string, k: number) => new Date(Date.parse(d) + k * 864e5).toISOString().slice(0, 10);

const PERIODS: Record<string, string> = { today: "Today", yesterday: "Yesterday", "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days", month: "This month", lastmonth: "Last month", "365": "Last 12 months", custom: "Custom…" };
function range(key: string, cf?: string, ct?: string): [string, string] {
  const t = taipeiToday();
  if (key === "today") return [t, t];
  if (key === "yesterday") { const y = addDays(t, -1); return [y, y]; }
  if (key === "month") return [t.slice(0, 8) + "01", t];
  if (key === "lastmonth") { const first = t.slice(0, 8) + "01"; const end = addDays(first, -1); return [end.slice(0, 8) + "01", end]; }
  if (key === "custom" && cf && ct) return [cf, ct];
  return [addDays(t, -(Number(key) || 30) + 1), t];
}

// time zone -> country (the counter keeps the browser's time zone, never the IP's location)
const TZ: Record<string, string> = {
  "America/New_York": "United States", "America/Chicago": "United States", "America/Denver": "United States", "America/Los_Angeles": "United States", "America/Phoenix": "United States", "America/Anchorage": "United States", "Pacific/Honolulu": "United States", "America/Detroit": "United States", "America/Indiana/Indianapolis": "United States", "America/Boise": "United States",
  "America/Toronto": "Canada", "America/Vancouver": "Canada", "America/Edmonton": "Canada", "America/Winnipeg": "Canada", "America/Halifax": "Canada", "America/Montreal": "Canada", "America/Regina": "Canada",
  "America/Mexico_City": "Mexico", "America/Sao_Paulo": "Brazil", "America/Argentina/Buenos_Aires": "Argentina", "America/Bogota": "Colombia", "America/Lima": "Peru", "America/Santiago": "Chile", "America/Caracas": "Venezuela",
  "Europe/London": "United Kingdom", "Europe/Dublin": "Ireland", "Europe/Paris": "France", "Europe/Brussels": "Belgium", "Europe/Amsterdam": "Netherlands", "Europe/Berlin": "Germany", "Europe/Zurich": "Switzerland", "Europe/Vienna": "Austria", "Europe/Madrid": "Spain", "Europe/Lisbon": "Portugal", "Europe/Rome": "Italy", "Europe/Warsaw": "Poland", "Europe/Prague": "Czechia", "Europe/Budapest": "Hungary", "Europe/Stockholm": "Sweden", "Europe/Oslo": "Norway", "Europe/Copenhagen": "Denmark", "Europe/Helsinki": "Finland", "Europe/Tallinn": "Estonia", "Europe/Riga": "Latvia", "Europe/Vilnius": "Lithuania", "Europe/Athens": "Greece", "Europe/Bucharest": "Romania", "Europe/Sofia": "Bulgaria", "Europe/Kiev": "Ukraine", "Europe/Kyiv": "Ukraine", "Europe/Moscow": "Russia", "Europe/Istanbul": "Turkey", "Europe/Luxembourg": "Luxembourg", "Europe/Belgrade": "Serbia", "Europe/Zagreb": "Croatia", "Europe/Bratislava": "Slovakia", "Europe/Ljubljana": "Slovenia",
  "Asia/Taipei": "Taiwan", "Asia/Shanghai": "China", "Asia/Chongqing": "China", "Asia/Urumqi": "China", "Asia/Hong_Kong": "Hong Kong", "Asia/Macau": "Macau", "Asia/Singapore": "Singapore", "Asia/Kuala_Lumpur": "Malaysia", "Asia/Tokyo": "Japan", "Asia/Seoul": "South Korea", "Asia/Bangkok": "Thailand", "Asia/Ho_Chi_Minh": "Vietnam", "Asia/Saigon": "Vietnam", "Asia/Manila": "Philippines", "Asia/Jakarta": "Indonesia", "Asia/Kolkata": "India", "Asia/Calcutta": "India", "Asia/Dubai": "United Arab Emirates", "Asia/Karachi": "Pakistan", "Asia/Dhaka": "Bangladesh", "Asia/Jerusalem": "Israel", "Asia/Riyadh": "Saudi Arabia", "Asia/Almaty": "Kazakhstan", "Asia/Yangon": "Myanmar", "Asia/Kathmandu": "Nepal", "Asia/Colombo": "Sri Lanka", "Asia/Ulaanbaatar": "Mongolia",
  "Australia/Sydney": "Australia", "Australia/Melbourne": "Australia", "Australia/Brisbane": "Australia", "Australia/Perth": "Australia", "Australia/Adelaide": "Australia", "Pacific/Auckland": "New Zealand",
  "Africa/Johannesburg": "South Africa", "Africa/Lagos": "Nigeria", "Africa/Cairo": "Egypt", "Africa/Nairobi": "Kenya", "Africa/Casablanca": "Morocco",
};
const country = (tz: string) => TZ[tz] || (tz && tz !== "?" ? tz.split("/").pop()!.replace(/_/g, " ") + " (time zone)" : "Unknown");

// source names: GA's "(direct) / (none)" etc. made readable
const niceRef = (s: string) => {
  const map: Record<string, string> = { "(direct)": "Direct (typed, bookmarks, apps)", "l.instagram.com": "Instagram", "instagram.com": "Instagram", "lm.facebook.com": "Facebook", "m.facebook.com": "Facebook", "t.co": "X / Twitter", "com.google.android.gm": "Gmail app", "chatgpt.com": "ChatGPT", "perplexity.ai": "Perplexity", "substack.com": "Substack", "chinesemandarinzest.substack.com": "Substack", "antoinesjc.github.io": "Our widgets", "app.mandarinzest.com": "The app", "dictionary.mandarinzest.com": "Dictionary" };
  if (map[s]) return map[s];
  if (/^google\./.test(s) || /\.google\./.test(s)) return "Google search (" + s + ")";
  if (/bing\.com$/.test(s)) return "Bing search";
  if (/duckduckgo/.test(s)) return "DuckDuckGo";
  return s;
};
const niceLead = (s: string) => ({ "subscribe-bar": "Newsletter bar", "hsk-vocab-pdfs": "Free HSK vocabulary PDFs", "bootcamp-waitlist": "Bootcamp waitlist", "start-here": "Start-here guide", "hsk-test": "HSK level test", "writing-sheets": "Writing sheets", "stroke-order": "Stroke order tool", "contact-form": "Contact form", "hsk-map": "HSK words map", calculator: "Calculator", pinyin: "Pinyin tool", zhuyin: "Zhuyin tool" } as Record<string, string>)[s] || s;
const nicePath = (p: string) => (p === "/" ? "Homepage" : p);
const trialSource = (s: string) => ({ "(not answered)": "Not answered (signed up before the question)", skipped: "Skipped the question", friend: "A friend", instagram: "Instagram", google: "Google", website: "Website", email: "Email", tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook", other: "Other" } as Record<string, string>)[s] || s;

/* ---------- small drawing helpers ---------- */
function delta(now: number, prev: number) {
  if (!prev) return now ? `<span class="dl up">new</span>` : "";
  const d = (now - prev) / prev;
  return `<span class="dl ${d >= 0 ? "up" : "down"}">${d >= 0 ? "+" : ""}${Math.round(d * 100)}%</span>`;
}
function tile(label: string, value: string, sub = "", src = "") {
  return `<div class="kpi"><p class="kl">${label}${src ? ` <span class="src">${src}</span>` : ""}</p><p class="kv">${value}</p><p class="ks">${sub}</p></div>`;
}
function bars(esc: Ctx["esc"], rows: { k: string; v: number; sub?: string; href?: string }[], empty = "Nothing yet for this period.") {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const max = Math.max(...rows.map((r) => r.v), 1);
  return `<ol class="hb">${rows.map((r) => `<li><div><div class="hbk"><span class="hbf" style="width:${Math.max(2, (r.v / max) * 100)}%"></span><span class="hbt" title="${esc(r.k)}">${r.href ? `<a href="${esc(r.href)}" target="_blank" rel="noopener">${esc(r.k)}</a>` : esc(r.k)}</span></div>${r.sub ? `<small class="hbs">${esc(r.sub)}</small>` : ""}</div><span class="hbv">${n(r.v)}</span></li>`).join("")}</ol>`;
}
function card(title: string, src: string, body: string, wide = false, note = "") {
  return `<section class="sc${wide ? " wide" : ""}"><header><h2>${title}</h2>${src ? `<span class="src">${src}</span>` : ""}</header>${body}${note ? `<p class="note">${note}</p>` : ""}</section>`;
}
// line chart (SVG): series = [{ name, color, dash?, values }]
function lineChart(labels: string[], series: { name: string; color: string; dash?: string; values: number[] }[], W = 620) {
  const H = 250, L = 38, B = 26, T = 10;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const nice = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1);
  const top = Math.ceil(max / nice) * nice || 1;
  const x = (i: number) => L + (labels.length < 2 ? (W - L) / 2 : (i * (W - L - 8)) / (labels.length - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${L}" x2="${W}" y1="${y(top * f)}" y2="${y(top * f)}" class="gl"/><text x="${L - 6}" y="${y(top * f) + 4}" class="ax" text-anchor="end">${n(top * f)}</text>`).join("");
  const step = Math.ceil(labels.length / 8);
  const xl = labels.map((l, i) => (i % step === 0 || (i === labels.length - 1 && i % step >= step / 2) ? `<text x="${x(i)}" y="${H - 6}" class="ax" text-anchor="middle">${l}</text>` : "")).join("");
  const lines = series.map((s) => `<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""} points="${s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/>`).join("");
  const hov = labels.map((l, i) => `<rect x="${x(i) - (W - L) / labels.length / 2}" y="${T}" width="${(W - L) / labels.length}" height="${H - T - B}" fill="transparent"><title>${l}\n${series.map((s) => `${s.name}: ${n(s.values[i])}`).join("\n")}</title></rect>`).join("");
  const legend = `<div class="lg">${series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join("")}</div>`;
  return `${legend}<svg viewBox="0 0 ${W} ${H}" class="lc" role="img" aria-label="${series.map((s) => `${s.name}: ${n(s.values.reduce((a, b) => a + b, 0))} in total`).join(", ")}">${grid}${xl}${lines}${hov}</svg>`;
}
// line chart with two scales: series a on the left axis, series b on the right axis (each in its own colour)
function dualChart(labels: string[], a: { name: string; color: string; values: number[] }, b: { name: string; color: string; dash?: string; values: number[] }, W = 1240) {
  const H = 250, L = 46, R = 58, B = 26, T = 10;
  const niceTop = (vals: number[]) => { const max = Math.max(1, ...vals); const p = Math.pow(10, Math.floor(Math.log10(max))); const nice = p * (max / p > 5 ? 2 : max / p > 2 ? 1 : 0.5); return Math.ceil(max / nice) * nice || 1; };
  const ta = niceTop(a.values), tb = niceTop(b.values);
  const x = (i: number) => L + (labels.length < 2 ? (W - L - R) / 2 : (i * (W - L - R)) / (labels.length - 1));
  const ya = (v: number) => T + (H - T - B) * (1 - v / ta), yb = (v: number) => T + (H - T - B) * (1 - v / tb);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${L}" x2="${W - R}" y1="${ya(ta * f)}" y2="${ya(ta * f)}" class="gl"/><text x="${L - 6}" y="${ya(ta * f) + 4}" class="ax" text-anchor="end" fill="${a.color}" style="fill:${a.color}">${n(ta * f)}</text><text x="${W - R + 6}" y="${yb(tb * f) + 4}" class="ax" text-anchor="start" style="fill:${b.color}">${n(tb * f)}</text>`).join("");
  const step = Math.ceil(labels.length / 8);
  const xl = labels.map((l, i) => (i % step === 0 || (i === labels.length - 1 && i % step >= step / 2) ? `<text x="${x(i)}" y="${H - 6}" class="ax" text-anchor="middle">${l}</text>` : "")).join("");
  const line = (v: number[], y: (v: number) => number, color: string, dash = "") => `<polyline fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${v.map((q, i) => `${x(i)},${y(q)}`).join(" ")}"/>`;
  const hov = labels.map((l, i) => `<rect x="${x(i) - (W - L - R) / labels.length / 2}" y="${T}" width="${(W - L - R) / labels.length}" height="${H - T - B}" fill="transparent"><title>${l}\n${a.name}: ${n(a.values[i])}\n${b.name}: ${n(b.values[i])}</title></rect>`).join("");
  const legend = `<div class="lg"><span><i style="background:${a.color}"></i>${a.name} (left scale)</span><span><i style="background:${b.color}"></i>${b.name} (right scale)</span></div>`;
  return `${legend}<svg viewBox="0 0 ${W} ${H}" class="lc" role="img" aria-label="${a.name}: ${n(a.values.reduce((p, q) => p + q, 0))} in total, ${b.name}: ${n(b.values.reduce((p, q) => p + q, 0))} in total">${grid}${xl}${line(b.values, yb, b.color, b.dash)}${line(a.values, ya, a.color)}${hov}</svg>`;
}
const fmtDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

// CRM sub-tabs (31 Dec 2026): People and the contact form's Messages
export function crmTabs(on: "people" | "messages") {
  return `<div class="subtabs" role="tablist"><button role="tab" data-go="crm" aria-selected="${on === "people"}">People</button><button role="tab" data-go="crm-messages" aria-selected="${on === "messages"}">Messages</button></div>`;
}

/* ---------- the stats view ---------- */
type Tab = "web" | "app" | "mem" | "list";
let state: { key: string; from: string; to: string; tab: Tab } = { key: "30", from: "", to: "", tab: "web" };
export async function statsView(ctx: Ctx, tab?: Tab) {
  const { sb, view, esc } = ctx;
  if (tab) state.tab = tab;
  const [from, to] = range(state.key, state.from, state.to);
  view.innerHTML = `
    <div class="bar"><h1>${state.tab === "web" ? "Website stats" : "Members"}</h1><span class="grow"></span>
      <select id="per" aria-label="Period">${Object.entries(PERIODS).map(([k, v]) => `<option value="${k}" ${k === state.key ? "selected" : ""}>${v}</option>`).join("")}</select>
      <span id="cust" ${state.key === "custom" ? "" : "hidden"}><input type="date" id="cf" value="${from}" aria-label="From"> → <input type="date" id="ct" value="${to}" aria-label="To"></span>
      <button class="btn alt sm" id="rf" type="button">Refresh</button></div>
    <p class="period">${from === to ? fmtDay(from) + " " + from.slice(0, 4) + " · compared with the day before" : `${fmtDay(from)} – ${fmtDay(to)} ${from.slice(0, 4) !== to.slice(0, 4) ? "" : from.slice(0, 4)} · compared with the ${Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1} days before`} · Taiwan time</p>
    <div id="sb"><p class="note">Loading the numbers…</p></div>`;
  const per = view.querySelector<HTMLSelectElement>("#per")!;
  per.onchange = () => { state.key = per.value; if (per.value !== "custom") statsView(ctx); else (view.querySelector("#cust") as HTMLElement).hidden = false; };
  const cf = view.querySelector<HTMLInputElement>("#cf")!, ct = view.querySelector<HTMLInputElement>("#ct")!;
  const custom = () => { if (cf.value && ct.value && cf.value <= ct.value) { state = { ...state, key: "custom", from: cf.value, to: ct.value }; statsView(ctx); } };
  cf.onchange = custom; ct.onchange = custom;
  view.querySelector<HTMLButtonElement>("#rf")!.onclick = () => statsView(ctx);

  const [db, gaRes, gscRes, seoRes, blRes, botRes] = await Promise.all([
    sb.rpc("site_stats", { p_from: from, p_to: to }),
    sb.functions.invoke("site-ga", { body: { from, to } }).catch((e: any) => ({ data: { ok: false, error: String(e) } })),
    sb.functions.invoke("site-gsc", { body: { from, to } }).catch((e: any) => ({ data: { ok: false, error: String(e) } })),
    sb.from("site_seo_snapshot").select("*").order("checked_on", { ascending: false }).limit(1),
    sb.from("site_backlinks").select("*"),
    sb.rpc("site_bot_stats", { p_from: from, p_to: to }),
  ]);
  const box = view.querySelector("#sb")!;
  if (db.error) { box.innerHTML = `<p class="msg">${esc(db.error.message)}</p>`; return; }
  const s = db.data.site, tr = db.data.trials, mb = db.data.members, ot = db.data.other;
  const g = gaRes.data && gaRes.data.ok && gaRes.data.configured ? gaRes.data : null;
  const gaNote = !gaRes.data?.ok ? `Google Analytics couldn't be read: ${esc(gaRes.data?.error || gaRes.error?.message || "unknown error")}` : !gaRes.data.configured ? "notset" : "";
  const counterSince = s.first_day ? fmtDay(s.first_day) : null;

  // ---- KPIs
  const gLeads = g ? (g.events.find((r: Row) => r.d[0] === "generate_lead")?.m[0] || 0) : 0;
  const members = mb.plans as any[];
  const paying = members.reduce((a, p) => a + p.n, 0);
  const club = members.filter((p) => p.tier === "club").reduce((a, p) => a + p.n, 0);
  const canceling = members.reduce((a, p) => a + (p.canceling || 0), 0);
  const webKpis = [
    tile("Leads", n(s.leads), `${delta(s.leads, s.prev_leads)}${g ? ` · GA: ${n(gLeads)}` : ""}`, "Counter"),
    tile("Clicks to the app", n(s.app_clicks), delta(s.app_clicks, s.prev_app_clicks), "Counter"),
    tile("Free trials", n(tr.n), `${delta(tr.n, tr.prev)} · ${n(tr.paid)} now pay`, "App"),
    tile("Visitors", n(s.visitors), `${delta(s.visitors, s.prev_visitors)} · ${n(s.views)} page views`, "Counter"),
    g ? tile("Visitors", n(g.totals.users), `${delta(g.totals.users, g.prev.users)} · ${n(g.totals.newUsers)} new`, "GA") : "",
  ].join("");
  const appKpis = [
    tile("Free trials", n(tr.n), delta(tr.n, tr.prev), "App"),
    tile("Trial → paying", tr.n ? pct(tr.paid / tr.n) : "–", `${n(tr.paid)} of ${n(tr.n)} trials now pay`, "App"),
    tile("Paying members", n(paying), `${club} Club · ${paying - club} Self-Study${canceling ? ` · ${canceling} cancelling` : ""}`, "Stripe"),
    tile("Monthly revenue", money(mb.mrr_cents), "yearly plans ÷ 12, cancelling members left out", "Stripe"),
    tile("Cancellations", n(mb.cancellations), "in this period", "Stripe"),
  ].join("");

  // ---- daily chart
  const daily = s.daily as any[];
  const labels = daily.map((d) => fmtDay(d.day));
  const gaDaily: Record<string, number> = {};
  if (g) g.daily.forEach((r: Row) => (gaDaily[`${r.d[0].slice(0, 4)}-${r.d[0].slice(4, 6)}-${r.d[0].slice(6)}`] = r.m[0]));
  const series = [
    ...(g ? [{ name: "Visitors (GA)", color: "#2b8a3e", values: daily.map((d) => gaDaily[d.day] || 0) }] : []),
    { name: "Visitors (counter)", color: "#257de0", dash: "8 5", values: daily.map((d) => d.visitors) },
  ];
  const series2 = [{ name: "Leads (forms)", color: "#ec7a36", values: daily.map((d) => d.leads) }, { name: "Clicks to the app", color: "#8a5cc2", dash: "8 5", values: daily.map((d) => d.app_clicks || 0) }];
  const series3 = [{ name: "Free trials", color: "#8a5cc2", values: daily.map((d) => d.trials) }];

  // ---- funnel
  const top = g ? g.totals.users : s.visitors;
  const steps = [
    ["Visitors", top, g ? "GA" : "Counter"],
    ["Clicked to the app", s.app_clicks, "Counter"],
    ["Started a free trial", tr.n, "App"],
    ["Pays now", tr.paid, "Stripe"],
  ] as [string, number, string][];
  const funnel = `<div class="fn">${steps.map(([k, v, src], i) => `<div class="fr"><span class="fk">${k} <span class="src">${src}</span></span><div class="fb"><span style="width:${top ? Math.max(1.5, Math.min(100, (v / top) * 100)) : 0}%"></span></div><span class="fv">${n(v)}${i ? `<small>${top ? (v / top * 100).toFixed(v / top < 0.1 ? 1 : 0) : 0}% of visitors${steps[i - 1][1] && i > 1 ? ` · ${pct(v / steps[i - 1][1])} of the step above` : ""}</small>` : ""}</span></div>`).join("")}
    <div class="fr fside"><span class="fk">Left their email (a form) <span class="src">Counter</span></span><div class="fb"><span style="width:${top ? Math.max(1.5, Math.min(100, (s.leads / top) * 100)) : 0}%;background:var(--green)"></span></div><span class="fv">${n(s.leads)}<small>${top ? (s.leads / top * 100).toFixed(s.leads / top < 0.1 ? 1 : 0) : 0}% of visitors</small></span></div></div>`;

  // ---- GA blocks
  const gaRows = (rows: Row[], fmt?: (r: Row) => { k: string; v: number; sub?: string; href?: string }) => rows.map(fmt || ((r) => ({ k: r.d[0], v: r.m[0] })));
  const gaCards = g ? [
    card("Where visitors come from", "GA", bars(esc, gaRows(g.channels, (r) => ({ k: r.d[0], v: r.m[0], sub: `${n(r.m[1])} sessions · ${pct(r.m[2])} engaged${r.m[3] ? ` · ${n(r.m[3])} key events` : ""}` })))),
    card("Source / medium", "GA", bars(esc, gaRows(g.sources, (r) => ({ k: r.d[0], v: r.m[0], sub: `${n(r.m[1])} sessions${r.m[2] ? ` · ${n(r.m[2])} key events` : ""}` }))), false, "Instagram, Substack and ad links tagged with utm_source show here by name."),
    card("Most viewed pages", "GA", bars(esc, gaRows(g.pages, (r) => ({ k: r.d[1] && r.d[1] !== "(not set)" ? r.d[1].replace(/\s*[|·–-]\s*Mandarin Zest.*$/i, "") : r.d[0], v: r.m[0], sub: `${n(r.m[1])} visitors · ${dur(r.m[1] ? r.m[2] / r.m[1] : 0)} each`, href: "https://www.mandarinzest.com" + r.d[0] }))), true),
    card("Landing pages (first page of a visit)", "GA", bars(esc, gaRows(g.landing, (r) => ({ k: nicePath(r.d[0]), v: r.m[0], sub: `sessions · ${n(r.m[1])} visitors${r.m[2] ? ` · ${n(r.m[2])} key events` : ""}` })))),
    card("Countries", "GA", bars(esc, gaRows(g.countries))),
    card("Cities", "GA", bars(esc, gaRows(g.cities))),
    card("Devices", "GA", bars(esc, gaRows(g.devices, (r) => ({ k: r.d[0][0].toUpperCase() + r.d[0].slice(1), v: r.m[0] })))),
    card("All tracked events", "GA", bars(esc, gaRows(g.events, (r) => ({ k: r.d[0], v: r.m[0], sub: `${n(r.m[1])} people` }))), false, "generate_lead = a form, begin_checkout = went to payment, purchase = paid, hsk_test_complete = finished the HSK test."),
  ].join("") : "";
  const gaLeadsCard = g?.leads ? card("Leads by form", "GA", bars(esc, gaRows(g.leads, (r) => ({ k: niceLead(r.d[0]), v: r.m[0] })))) : "";

  const gaHeader = g
    ? `<div class="gabar"><span><b>Google Analytics</b> · ${n(g.totals.views)} page views · ${dur(g.totals.avgSession)} per session · ${pct(g.totals.engagement)} of sessions engaged${g.realtime ? ` · <b class="live">${n(g.realtime.users)} on the site right now</b>` : ""}</span></div>`
    : gaNote === "notset"
      ? `<div class="gaset"><b>Google Analytics isn't connected yet.</b> Until it is, the board uses the cookie-free counter and the app's data. To connect it:<ol>
          <li>In <a href="https://console.cloud.google.com/" target="_blank" rel="noopener">Google Cloud Console</a> (company account), create a project and turn on the <b>Google Analytics Data API</b>.</li>
          <li>Create a <b>service account</b> in that project, then add a <b>JSON key</b> to it (it downloads a file).</li>
          <li>In <a href="https://analytics.google.com/" target="_blank" rel="noopener">Google Analytics</a> → Admin → Property access management, add the service account's email as a <b>Viewer</b>.</li>
          <li>In <a href="https://supabase.com/dashboard/project/eypehvhcqzhwssydvrhn/functions/secrets" target="_blank" rel="noopener">Supabase → Edge Functions → Secrets</a>, add <code>GA_SERVICE_ACCOUNT</code> with the whole JSON file as the value.</li></ol></div>`
      : `<div class="gaset err">${gaNote}</div>`;

  // ---- Google Search Console (site-gsc): how people find the site on Google
  const sc = gscRes.data || {};
  const scOk = sc.ok && sc.totals;
  const posTxt = (v: number) => (v ? v.toFixed(1) : "–"), pct1 = (x: number) => `${(x * 100).toFixed(1)}%`;
  const gscSection = scOk ? `
      <h3 class="sh">Google Search <span class="shs">Search Console · ${esc(String(sc.site).replace(/^sc-domain:/, ""))} · ${fmtDay(sc.from)} – ${fmtDay(sc.to)} (Google's numbers arrive 2 to 3 days late)</span></h3>
      <div class="kpis">
        ${tile("Clicks from Google", n(sc.totals.clicks), delta(sc.totals.clicks, sc.prev.clicks), "GSC")}
        ${tile("Times shown in Google", n(sc.totals.impressions), delta(sc.totals.impressions, sc.prev.impressions), "GSC")}
        ${tile("Click rate", pct1(sc.totals.ctr), `was ${pct1(sc.prev.ctr)}`, "GSC")}
        ${tile("Average position", posTxt(sc.totals.position), `was ${posTxt(sc.prev.position)} · lower is better`, "GSC")}
      </div>
      ${card("Clicks and times shown per day", "GSC", dualChart((sc.daily as any[]).map((r) => r.k.slice(5)), { name: "Clicks", color: "#ec7a36", values: (sc.daily as any[]).map((r) => r.clicks) }, { name: "Times shown", color: "#2b6a33", dash: "5 4", values: (sc.daily as any[]).map((r) => r.impressions) }), true)}
      <div class="grid">
        ${card("What people search on Google", "GSC", bars(esc, (sc.queries as any[]).map((r) => ({ k: r.k, v: r.clicks, sub: `${n(r.impressions)} times shown · position ${posTxt(r.position)}` }))), false, "Searches that showed the site, by clicks. Google hides very rare searches.")}
        ${card("Pages people land on from Google", "GSC", bars(esc, (sc.pages as any[]).map((r) => ({ k: nicePath(r.k.replace(/^https?:\/\/[^/]+/, "") || "/"), v: r.clicks, sub: `${n(r.impressions)} times shown · position ${posTxt(r.position)}`, href: r.k }))))}
        ${card("Countries", "GSC", bars(esc, (sc.countries as any[]).map((r) => ({ k: r.k.toUpperCase(), v: r.clicks, sub: `${n(r.impressions)} times shown` }))))}
        ${card("Devices", "GSC", bars(esc, (sc.devices as any[]).map((r) => ({ k: r.k[0] + r.k.slice(1).toLowerCase(), v: r.clicks, sub: `${n(r.impressions)} times shown` }))))}
      </div>`
    : sc.ok && sc.configured && sc.step ? `<div class="gaset"><b>Google Search Console isn't connected yet.</b> ${sc.step === "api"
        ? `Turn on the <b>Google Search Console API</b> in the Google Cloud project <b>${esc(sc.project || "")}</b> (<a href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com?project=${encodeURIComponent(sc.project || "")}" target="_blank" rel="noopener">open it</a>), then refresh.<br><span class="note">${esc(sc.error || "")}</span>`
        : `In <a href="https://search.google.com/search-console/users" target="_blank" rel="noopener">Search Console → Settings → Users and permissions</a>, add <code>${esc(sc.email)}</code> with <b>Restricted</b> access, then refresh.`}</div>`
    : !sc.ok && sc.error && sc.error !== "admins only" ? `<div class="gaset err">Google Search Console couldn't be read: ${esc(sc.error)}</div>` : "";

  // ---- links to the site (site_seo_snapshot + site_backlinks: a check by hand, Ahrefs + Search Console's Links report)
  const seo = (seoRes as any).data?.[0], bl = ((blRes as any).data || []) as any[];
  const blRow = (r: any) => ({ k: r.domain, v: r.linking_pages || 0, href: "https://" + r.domain,
    sub: [r.dr != null ? `DR ${r.dr}` : "", r.linking_pages ? `${n(r.linking_pages)} linking page${r.linking_pages === 1 ? "" : "s"}` : "", r.note || "", r.target ? `→ ${r.target}` : ""].filter(Boolean).join(" · ") });
  const byDr = (a: any, b: any) => (b.dr ?? -1) - (a.dr ?? -1) || (b.linking_pages || 0) - (a.linking_pages || 0);
  const linksSection = seo ? `
      <h3 class="sh">Links to the site <span class="shs">checked on ${fmtDay(seo.checked_on)} ${seo.checked_on.slice(0, 4)} · Ahrefs and Google's Links report · not live, ask Claude to check again</span></h3>
      <div class="kpis">
        ${tile("Domain Rating", String(seo.dr), "Ahrefs, out of 100", "Ahrefs")}
        ${tile("Sites linking, Google", n(seo.google_sites), `${n(seo.google_links)} links in total`, "GSC")}
        ${tile("Sites linking, Ahrefs", n(seo.ahrefs_sites), `${n(seo.ahrefs_backlinks)} backlinks · mostly spam`, "Ahrefs")}
        ${tile("Independent sites", n(bl.filter((r) => r.kind === "independent").length), `${bl.filter((r) => r.kind === "independent" && (r.dr || 0) >= 30).length} with DR 30 or more`, "")}
      </div>
      <div class="grid two">
        ${card("Independent sites linking to us", "", bars(esc, bl.filter((r) => r.kind === "independent").sort(byDr).map(blRow)), false, "Sorted by the site's own Domain Rating: links from strong sites count most. Spam directories (.shop, .store, .xyz) are left out.")}
        ${card("Our own channels", "", bars(esc, bl.filter((r) => r.kind === "own").sort((a, b) => (b.linking_pages || 0) - (a.linking_pages || 0)).map(blRow)), false, seo.note || "")}
      </div>` : "";

  // ---- AI crawlers and search bots (site_bot_hits, counted by the website's Worker; never counted as visitors)
  const bt = (botRes as any).data;
  const botSection = bt ? `
      <h3 class="sh">AI crawlers and search bots <span class="shs">counted apart from visitors · requests to pages${bt.first_day ? ` · counting since ${fmtDay(bt.first_day)}` : ""}</span></h3>
      <div class="kpis">
        ${tile("AI crawler visits", n(bt.ai), delta(bt.ai, bt.prev_ai), "Worker")}
        ${tile("AI tools reading us", n((bt.bots as any[]).filter((r) => r.cat === "ai").length), "ChatGPT, Claude, Perplexity…", "Worker")}
        ${tile("Search engine bot visits", n(bt.search), "Google, Bing, Apple…", "Worker")}
      </div>
      ${bt.ai || bt.search ? `<div class="grid">
        ${from === to ? "" : card("AI crawler and search bot visits per day", "Worker", lineChart((bt.daily as any[]).map((d) => fmtDay(d.day)), [{ name: "AI crawlers", color: "#8a5cc2", values: (bt.daily as any[]).map((d) => d.ai) }, { name: "Search bots", color: "#257de0", dash: "8 5", values: (bt.daily as any[]).map((d) => d.search) }]), true)}
        ${card("Which AI tools", "Worker", bars(esc, (bt.bots as any[]).filter((r) => r.cat === "ai").map((r) => ({ k: r.k, v: r.n, sub: `${n(r.pages)} page${r.pages === 1 ? "" : "s"}` }))), false, "“user” = someone asked that AI a question and it opened our page live. The others collect pages for training or search.")}
        ${card("Pages AI tools read most", "Worker", bars(esc, (bt.pages as any[]).map((r) => ({ k: nicePath(r.k), v: r.n, href: r.k }))))}
        ${card("Search engines", "Worker", bars(esc, (bt.bots as any[]).filter((r) => r.cat === "search").map((r) => ({ k: r.k, v: r.n, sub: `${n(r.pages)} page${r.pages === 1 ? "" : "s"}` }))))}
      </div>` : `<p class="empty">No bot visits counted yet in this period.</p>`}` : "";

  // ---- counter blocks
  const tzAgg: Record<string, number> = {};
  (s.tz as any[]).forEach((r) => { const c = country(r.k); tzAgg[c] = (tzAgg[c] || 0) + r.n; });
  const C = {
    refs: card("Where visitors come from", "Counter", bars(esc, (s.refs as any[]).map((r) => ({ k: niceRef(r.k), v: r.n })))),
    utm: card("Campaign links (utm)", "Counter", bars(esc, (s.utm as any[]).map((r) => ({ k: r.k, v: r.n })), "No tagged links yet. Add ?utm_source=instagram&utm_medium=bio to a link to see it here.")),
    pages: card("Most viewed pages", "Counter", bars(esc, (s.pages as any[]).map((r) => ({ k: nicePath(r.k), v: r.n, sub: `${n(r.u)} visitors`, href: r.k }))), true),
    leadsBy: card("Leads by form", "Counter", bars(esc, (s.leads_by as any[]).map((r) => ({ k: niceLead(r.k), v: r.n })))),
    leadPages: card("Pages that bring leads", "Counter", bars(esc, (s.lead_pages as any[]).map((r) => ({ k: nicePath(r.k), v: r.n })))),
    appPages: card("Pages that send people to the app", "Counter", bars(esc, (s.app_pages as any[]).map((r) => ({ k: nicePath(r.k), v: r.n })))),
    countries: card("Countries", "Counter", bars(esc, Object.entries(tzAgg).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => ({ k, v }))), false, "From the visitor's time zone, not their IP."),
    devices: card("Devices", "Counter", bars(esc, (s.devices as any[]).map((r) => ({ k: r.k[0].toUpperCase() + r.k.slice(1), v: r.n })))),
    events: card("Other actions", "Counter", bars(esc, (s.events as any[]).map((r) => ({ k: r.k.replace(/^app_click: /, "App link: ").replace(/^lead: /, "Lead: ").replace(/^checkout: /, "Went to payment: ").replace(/^purchase: /, "Paid: ").replace(/^event: /, ""), v: r.n })))),
  };
  const counterCards = [C.countries, C.devices, C.events].join("");

  // ---- app / business blocks
  const plans = members.map((p) => ({ k: `${p.tier === "club" ? "Club" : p.tier === "self" ? "Self-Study" : p.tier} ${p.plan}`, v: p.n, sub: `${money(p.cents)}${p.plan === "yearly" ? "/year" : "/month"}${p.canceling ? ` · ${p.canceling} cancelling` : ""}` }));
  const cancels = (mb.cancel_list as any[]).length
    ? `<ul class="cxl">${(mb.cancel_list as any[]).map((c) => `<li><b>${esc(c.tier === "club" ? "Club" : "Self-Study")} ${esc(c.plan || "")}</b> · ${fmtDay(String(c.canceled_at).slice(0, 10))}${c.reason ? `<br><span>“${esc(c.reason)}”</span>` : ""}</li>`).join("")}</ul>`
    : `<p class="empty">No cancellations in this period.</p>`;
  const appCards = [
    card("Free trials: where they heard of us", "App", bars(esc, (tr.sources as any[]).map((r) => ({ k: trialSource(r.k), v: r.n, sub: r.paid ? `${r.paid} now pay` : "" })))),
    card("Free trials: page they came from", "App", bars(esc, (tr.refs as any[]).map((r) => ({ k: String(r.k).startsWith("link:") ? "Tagged link: " + String(r.k).slice(5) : niceRef(String(r.k).replace(/^site:/, "")), v: r.n })))),
    card("Paying members by plan", "Stripe", bars(esc, plans), false, "Friends with free Self-Study access aren't in Stripe, so they aren't counted."),
    card("Cancellations and reasons", "Stripe", cancels),
    card("Other sign-ups", "App", bars(esc, [
      { k: "Contact form messages", v: ot.messages, href: "#crm-messages" },
      { k: "HSK words map accounts", v: ot.hskmap },
      { k: "Bootcamp seats bought in the app", v: ot.bootcamp_app },
    ].filter((r) => r.v || r.k.startsWith("Contact")))),
  ].join("");

  box.innerHTML = `
    ${state.tab === "web" ? "" : `<div class="subtabs" role="tablist">
      <button role="tab" data-tab="mem" aria-selected="${state.tab === "mem"}">Membership</button>
      <button role="tab" data-tab="list" aria-selected="${state.tab === "list"}">Members</button>
      <button role="tab" data-tab="app" aria-selected="${state.tab === "app"}">App &amp; revenue</button>
    </div>`}
    <div data-pane="web" ${state.tab === "web" ? "" : "hidden"}>
      <div class="kpis">${webKpis}</div>
      ${card("From visitor to paying member", "", funnel, true, "Each step counts what happened in this period, so a trial can come from a visit in an earlier period.")}
      <h3 class="sh">Leads and sign-ups <span class="shs">forms, clicks to the app and free trials</span></h3>
      ${from === to ? "" : card("Leads and clicks to the app per day", "Counter", lineChart(labels, series2), true)}
      <div class="grid">
        ${C.leadsBy}${C.leadPages}${C.appPages}
        ${card("Free trials: where they heard of us", "App", bars(esc, (tr.sources as any[]).map((r) => ({ k: trialSource(r.k), v: r.n, sub: r.paid ? `${r.paid} now pay` : "" }))))}
        ${card("Free trials: page they came from", "App", bars(esc, (tr.refs as any[]).map((r) => ({ k: String(r.k).startsWith("link:") ? "Tagged link: " + String(r.k).slice(5) : niceRef(String(r.k).replace(/^site:/, "")), v: r.n }))))}
        ${gaLeadsCard}
      </div>
      <h3 class="sh">Traffic <span class="shs">who visits and where they come from${counterSince ? ` · counter since ${counterSince}` : ""}</span></h3>
      ${gaHeader}
      ${from === to ? "" : card("Visitors per day", "", lineChart(labels, series), true)}
      ${s.views ? `<div class="grid">${C.refs}${C.utm}${C.pages}</div>` : `<p class="empty big">No visits counted yet in this period.</p>`}
      ${gscSection}
      ${g ? `<h3 class="sh">Google Analytics <span class="shs">visitors who accepted cookies</span></h3><div class="grid">${gaCards}</div>` : ""}
      ${s.views ? `<h3 class="sh">More from the cookie-free counter <span class="shs">every visitor, no cookies</span></h3><div class="grid">${counterCards}</div>` : ""}
      ${linksSection}
      ${botSection}
    </div>
    <div data-pane="app" ${state.tab === "app" ? "" : "hidden"}>
      <div class="kpis">${appKpis}</div>
      ${card("Free trials per day", "App", lineChart(labels, series3, 1240), true)}
      <div class="grid">${appCards}</div>
    </div>
    <div data-pane="mem" ${state.tab === "mem" ? "" : "hidden"}><div id="mem"><p class="note">Loading the Stripe numbers…</p></div></div>
    <div data-pane="list" ${state.tab === "list" ? "" : "hidden"}><div id="mlist"><p class="note">Loading the members…</p></div></div>`;
  const memBox = box.querySelector<HTMLElement>("#mem")!;
  let memLoaded = false;
  const showMem = () => { if (!memLoaded) { memLoaded = true; memView(ctx, memBox); } };
  const listBox = box.querySelector<HTMLElement>("#mlist")!;
  let listLoaded = false;
  const showList = () => { if (!listLoaded) { listLoaded = true; memList(ctx, listBox); } };
  if (state.tab === "mem") showMem();
  if (state.tab === "list") showList();
  box.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((t) => (t.onclick = () => {
    state.tab = t.dataset.tab as Tab;
    box.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
    box.querySelectorAll<HTMLElement>("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== state.tab));
    if (state.tab === "mem") showMem();
    if (state.tab === "list") showList();
    history.replaceState(null, "", state.tab === "app" ? "#members-app" : state.tab === "list" ? "#members-list" : "#members");
  }));
}

/* ---------- contact form inbox ---------- */
const TOPIC: Record<string, string> = { general: "General question", app: "App, plan or billing", club: "Club and live sessions", bootcamps: "Bootcamps", partners: "Press, schools, partnerships", work: "Working with us", data: "Data and privacy" };
export async function messagesView(ctx: Ctx) {
  const { sb, view, esc } = ctx;
  view.innerHTML = `<div class="bar"><h1>CRM</h1><span class="grow"></span><span class="note">From the contact form. They also arrive at contact@mandarinzest.com.</span></div>${crmTabs("messages")}<div id="ml"><p class="note">Loading…</p></div>`;
  view.querySelectorAll<HTMLElement>("[data-go]").forEach((b) => (b.onclick = () => (location.hash = b.dataset.go!)));
  const { data, error } = await sb.from("site_messages").select("*").order("created_at", { ascending: false }).limit(200);
  const box = view.querySelector("#ml")!;
  if (error) { box.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  if (!data?.length) { box.innerHTML = `<p class="empty big">No messages yet.</p>`; return; }
  box.innerHTML = `<div class="msgs">${data.map((m: any) => `
    <article class="mi">
      <header><b>${esc(m.name || m.email)}</b> <span>${esc(m.email)}</span><span class="pill">${esc(TOPIC[m.topic] || m.topic || "")}</span>
        <time>${new Date(m.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Taipei" })}</time></header>
      <p>${esc(m.body).replace(/\n/g, "<br>")}</p>
      <footer><a class="btn sm alt" href="mailto:${esc(m.email)}?subject=${encodeURIComponent("Re: your message to Mandarin Zest")}" target="_blank" rel="noopener">Reply by email</a>${m.sent ? "" : `<span class="warn">The email copy didn't send</span>`}</footer>
    </article>`).join("")}</div>`;
}

/* ---------- membership (Stripe), via the site-stripe function ---------- */
const usd = (v: number, dp = 0) => "US$" + (Math.round(v * 10 ** dp) / 10 ** dp).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const monthName = (m: string, long = false) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" });
const growth = (now: number, prev: number) => (!prev ? (now ? `<span class="dl up">new</span>` : "") : `<span class="dl ${now >= prev ? "up" : "down"}">${now >= prev ? "+" : ""}${Math.round(((now - prev) / prev) * 100)}%</span>`);
// stacked bars (SVG): series = [{ name, color, values }]
function stackBars(labels: string[], series: { name: string; color: string; values: number[] }[], fmt = (v: number) => n(v), opt: { proj?: number; foot?: string[] } = {}) {
  const W = 630, H = opt.foot ? 268 : 250, L = 58, B = opt.foot ? 44 : 26, T = 14;
  const tot = labels.map((_, i) => series.reduce((a, s) => a + s.values[i], 0));
  const max = Math.max(1, ...tot);
  const p10 = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / p10) * p10;
  const y = (v: number) => T + (H - T - B) * (1 - v / top), bw = Math.min(46, ((W - L) / labels.length) * 0.6);
  const x = (i: number) => L + ((W - L) / labels.length) * (i + 0.5);
  const grid = [0, 0.5, 1].map((f) => `<line x1="${L}" x2="${W}" y1="${y(top * f)}" y2="${y(top * f)}" class="gl"/><text x="${L - 6}" y="${y(top * f) + 4}" class="ax" text-anchor="end">${fmt(top * f)}</text>`).join("");
  const bars = labels.map((l, i) => {
    let acc = 0;
    const pj = i === opt.proj;
    const segs = series.map((s) => { const v = s.values[i]; if (!v) return ""; const y1 = y(acc + v), y0 = y(acc); acc += v; return `<rect x="${x(i) - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(0, y0 - y1 - 1.5)}" rx="3" fill="${s.color}"${pj ? ` fill-opacity=".35" stroke="${s.color}" stroke-width="1.5" stroke-dasharray="4 3"` : ""}><title>${l}: ${s.name} ${pj ? "about " : ""}${fmt(v)}</title></rect>`; }).join("");
    return `${segs}<text x="${x(i)}" y="${y(tot[i]) - 5}" class="ax" text-anchor="middle" style="font-weight:800;fill:${pj ? "#8a7b70" : "#173f17"}">${tot[i] ? (pj ? "~" : "") + fmt(tot[i]) : ""}</text><text x="${x(i)}" y="${H - (opt.foot ? 24 : 6)}" class="ax" text-anchor="middle"${pj ? ' style="font-style:italic"' : ""}>${l}</text>${opt.foot?.[i] ? `<text x="${x(i)}" y="${H - 7}" class="ax" text-anchor="middle" style="fill:#b4401a;font-weight:700">${opt.foot[i]}</text>` : ""}`;
  }).join("");
  const legend = `<div class="lg">${series.map((s) => `<span><i style="background:${s.color};height:10px;width:10px"></i>${s.name}</span>`).join("")}</div>`;
  return `${legend}<svg viewBox="0 0 ${W} ${H}" class="lc" role="img" aria-label="${labels.map((l, i) => `${l}: ${fmt(tot[i])}`).join(", ")}">${grid}${bars}</svg>`;
}

const shortDay = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Taipei" });

// next month's monthly revenue: today's, minus members who cancelled and are leaving, plus what new members brought in on
// average (last 3 months, or since the plan launched), minus the usual share of cancellations (average of the last 3 months)
function project(M: any[], members: any[]) {
  const recent = M.slice(-3);
  const rates = recent.map((r) => { const i = M.indexOf(r), p = M[i - 1]; const base = p ? p.mrr.club + p.mrr.self : 0; return base ? ((r.cancelled_mrr?.club ?? 0) + (r.cancelled_mrr?.self ?? 0)) / base : null; }).filter((x) => x !== null) as number[];
  const rate = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : 0;
  const now = M[M.length - 1];
  const [y, m] = now.month.split("-").map(Number), month = `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, "0")}`;
  const lo: number[] = [], hi: number[] = [];
  const tier = (t: "club" | "self") => {
    const first = M.findIndex((r) => r.new[t] > 0);
    const use = first < 0 ? [] : M.slice(Math.max(first, M.length - 3));
    const avg = (f: (r: any) => number) => (use.length ? use.reduce((a, r) => a + f(r), 0) / use.length : 0);
    const added = avg((r) => r.new_mrr?.[t] ?? 0), joins = avg((r) => r.new[t]);
    const out = members.filter((x) => x.active && x.canceling && x.tier === t);
    const leaving = out.reduce((a, x) => a + (x.mrr || 0), 0);
    const base = Math.max(0, now.mrr[t] - leaving);
    const lost = base * rate;
    lo.push(base + Math.min(...use.map((r) => r.new_mrr?.[t] ?? 0), added) - base * Math.max(rate, ...rates));
    hi.push(base + Math.max(...use.map((r) => r.new_mrr?.[t] ?? 0), added) - base * Math.min(rate, ...rates));
    const members_ = Math.max(0, Math.round(now.members[t] - out.length + joins - (now.members[t] - out.length) * rate));
    return { mrr: Math.round((base + added - lost) * 100) / 100, leaving, added, lost, months: use.length, members: members_ };
  };
  const club = tier("club"), self = tier("self");
  return { month, rate, club, self, low: Math.max(0, lo[0] + lo[1]), high: hi[0] + hi[1] };
}

export async function memView(ctx: Ctx, el: HTMLElement, fresh = false) {
  const { sb, esc } = ctx;
  if (fresh) el.innerHTML = `<p class="note">Asking Stripe for the latest numbers (about half a minute)…</p>`;
  const { data, error } = await sb.functions.invoke("site-stripe", { body: { fresh } });
  if (error || !data?.ok) { el.innerHTML = `<p class="msg">Couldn't read Stripe: ${esc(data?.error || error?.message || "unknown error")}</p>`; return; }
  const M = data.months as any[], now = M[M.length - 1], prev = M[M.length - 2] || { mrr: { club: 0, self: 0 }, members: { club: 0, self: 0 } };
  const mrr = (r: any) => r.mrr.club + r.mrr.self, mem = (r: any) => r.members.club + r.members.self;
  const startMembers = mem(prev), lost = now.cancelled.club + now.cancelled.self, joined = now.new.club + now.new.self;
  const churn = startMembers ? lost / startMembers : 0;
  const leaving = (data.members as any[]).filter((m) => m.active && m.canceling);
  const collected = (r: any) => Object.values(r.collected_usd || {}).reduce((a: number, b: any) => a + Number(b), 0) as number;
  const kpis = [
    tile("Monthly revenue now", usd(mrr(now)), `${growth(mrr(now), mrr(prev))} vs end of ${monthName(prev.month || now.month)}`, "Stripe"),
    tile("Club", usd(now.mrr.club), `${now.members.club} members · ${now.plans["club-yearly"]} yearly`, "Stripe"),
    tile("Self-Study", usd(now.mrr.self), `${now.members.self} members · ${now.plans["self-yearly"]} yearly`, "Stripe"),
    tile("Yearly run rate", usd(mrr(now) * 12), "monthly revenue × 12", "Stripe"),
    tile("Per member", usd(mem(now) ? mrr(now) / mem(now) : 0, 2), "average a month", "Stripe"),
    tile(`New in ${monthName(now.month)}`, n(joined), `${now.new.club} Club · ${now.new.self} Self-Study`, "Stripe"),
    tile(`Left in ${monthName(now.month)}`, n(lost), `${startMembers ? `${pct(churn)} of ${startMembers} members` : ""}${leaving.length ? ` · ${leaving.length} still have access until ${leaving.map((m) => shortDay(m.ends)).join(", ")}` : ""}`, "Stripe"),
    tile(`Collected in ${monthName(now.month)}`, usd(collected(now)), "all payments, after refunds", "Stripe"),
  ].join("");
  const labels = M.map((r) => monthName(r.month) + (r.partial ? "*" : ""));
  const pr = project(M, data.members as any[]);
  const nextLabel = monthName(pr.month) + " (proj.)";
  const mrrChart = stackBars([...labels, nextLabel], [{ name: "Club", color: "#2b8a3e", values: [...M.map((r) => r.mrr.club), pr.club.mrr] }, { name: "Self-Study", color: "#ec7a36", values: [...M.map((r) => r.mrr.self), pr.self.mrr] }], (v) => usd(v), { proj: M.length });
  const newChart = stackBars(labels, [{ name: "New Club members", color: "#2b8a3e", values: M.map((r) => r.new.club) }, { name: "New Self-Study members", color: "#ec7a36", values: M.map((r) => r.new.self) }], (v) => n(v),
    { foot: M.map((r) => { const l = r.cancelled.club + r.cancelled.self; return l ? `${l} left` : ""; }) });
  const projBox = `<div class="proj">
      <div><p class="kl">Projected monthly revenue, end of ${monthName(pr.month, true)}</p><p class="kv">~${usd(pr.club.mrr + pr.self.mrr)}</p>
        <p class="ks">${growth(pr.club.mrr + pr.self.mrr, mrr(now))} vs now · likely between ${usd(pr.low)} and ${usd(pr.high)}</p></div>
      <table><tr><th></th><th>Club</th><th>Self-Study</th></tr>
        <tr><td>Monthly revenue now</td><td>${usd(now.mrr.club)}</td><td>${usd(now.mrr.self)}</td></tr>
        <tr><td>− members who cancelled and are leaving</td><td>−${usd(pr.club.leaving)}</td><td>${pr.self.leaving ? "−" + usd(pr.self.leaving) : "–"}</td></tr>
        <tr><td>+ new members (average of ${pr.club.months} months / ${pr.self.months} month${pr.self.months === 1 ? "" : "s"})</td><td>+${usd(pr.club.added)}</td><td>+${usd(pr.self.added)}</td></tr>
        <tr><td>− more cancellations (${pct(pr.rate)} a month on average)</td><td>−${usd(pr.club.lost)}</td><td>−${usd(pr.self.lost)}</td></tr>
        <tr class="t"><td>Projected for ${monthName(pr.month, true)}</td><td>~${usd(pr.club.mrr)} <small>${pr.club.members} members</small></td><td>~${usd(pr.self.mrr)} <small>${pr.self.members} members</small></td></tr></table>
    </div>`;
  const memChart = stackBars(labels, [{ name: "Club", color: "#2b8a3e", values: M.map((r) => r.members.club) }, { name: "Self-Study", color: "#ec7a36", values: M.map((r) => r.members.self) }]);
  const kinds = [...new Set(M.flatMap((r) => Object.keys(r.collected_usd || {})))];
  const KC: Record<string, string> = { Club: "#2b8a3e", "Self-Study": "#ec7a36", Bootcamps: "#8a5cc2", "Trial sessions and classes": "#257de0", "Library books": "#f2a541", "Writing sheets": "#5e9e57", "Shop (Odoo PDFs)": "#b9aca2", Other: "#d8cfc7" };
  const colChart = stackBars(labels, kinds.map((k) => ({ name: k, color: KC[k] || "#ccc", values: M.map((r) => (r.collected_usd || {})[k] || 0) })), (v) => usd(v));
  const rows = M.map((r, i) => { const p = M[i - 1]; return `<tr><td>${monthName(r.month, true)}${r.partial ? " <small>(so far)</small>" : ""}</td>
      <td>${r.new.club}</td><td>${r.new.self}</td><td>${r.new_mrr ? "+" + usd(r.new_mrr.club + r.new_mrr.self) : ""}</td><td>${r.cancelled.club + r.cancelled.self || ""}</td><td>${r.cancelled_mrr && r.cancelled_mrr.club + r.cancelled_mrr.self ? "−" + usd(r.cancelled_mrr.club + r.cancelled_mrr.self) : ""}</td>
      <td>${r.members.club}</td><td>${r.members.self}</td><td>${usd(r.mrr.club)}</td><td>${usd(r.mrr.self)}</td><td><b>${usd(mrr(r))}</b></td>
      <td>${p ? growth(mrr(r), mrr(p)) : ""}</td><td>${usd(collected(r))}</td></tr>`; }).reverse().join("");
  el.innerHTML = `
    <div class="kpis">${kpis}</div>
    ${card(`Monthly revenue (MRR) at the end of each month, and ${monthName(pr.month, true)} projected`, "Stripe", `<div class="projw"><div>${mrrChart}</div>${projBox}</div>`, true,
      `The projection starts from today's monthly revenue, removes the members who already cancelled, adds what new members brought in on average over the last ${pr.club.months} months (Self-Study: since it launched), and removes the usual share of cancellations. A rough guide, not a promise: one big month moves it a lot.`)}
    <div class="grid two">${card("New members each month", "Stripe", newChart, false, "In red: members who cancelled that month. Plans paid once count when they run out.")}${card("Paying members at the end of each month", "Stripe", memChart)}</div>
    ${card("Month by month", "Stripe", `<div class="mtab"><table><thead><tr><th>Month</th><th>New Club</th><th>New Self-Study</th><th>New revenue</th><th>Left</th><th>Lost revenue</th><th>Club</th><th>Self-Study</th><th>Club MRR</th><th>Self-Study MRR</th><th>MRR</th><th>Growth</th><th>Collected</th></tr></thead><tbody>${rows}</tbody></table></div>`, true,
      "MRR = what the memberships bring in a month: yearly plans count for a twelfth. Old one-time yearly Club payments count for a twelfth for the 12 months they cover. Collected = every payment that month (memberships, bootcamps, sessions, books, shop), after refunds. Euros are converted to US$ at today's rate.")}
    ${card("Money collected each month, by what it was for", "Stripe", colChart, true)}
    <p class="note">From Stripe, updated every hour (last: ${new Date(data.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Taipei" })} Taiwan time). <button type="button" class="btn alt sm" id="mFresh">Update now</button></p>`;
  el.querySelector<HTMLButtonElement>("#mFresh")!.onclick = () => memView(ctx, el, true);
}

/* ---------- Members › list (31 Dec 2026): who pays for what, how much, and friends with free access ---------- */
const amt = (cur: string, v: number) => `${cur === "EUR" ? "€" : cur === "USD" ? "US$" : cur + " "}${Number.isInteger(v) ? v : v.toFixed(2)}`;
export async function memList(ctx: Ctx, el: HTMLElement) {
  const { sb, esc } = ctx;
  const { data, error } = await sb.functions.invoke("site-stripe", { body: {} });
  if (error || !data?.ok) { el.innerHTML = `<p class="msg">Couldn't read Stripe: ${esc(data?.error || error?.message || "unknown error")}</p>`; return; }
  type R = { email: string; name: string; tier: string; plan: string; free?: boolean; once?: boolean; active: boolean; canceling?: boolean; ends?: string; until?: string; since?: string;
    pay?: number | null; price?: number; currency?: string; paid?: Record<string, number>; note?: string; mrr?: number;
    codes?: { code: string; pct?: number; off?: number; cur?: string; now?: boolean }[] };
  const rows: R[] = [
    ...(data.members as any[]).map((m) => ({ ...m, once: m.source === "one-time" })),
    ...((data.free || []) as any[]).map((m) => ({ ...m, plan: "", free: true, active: true })),
  ];
  const on = rows.filter((r) => r.active);
  const cnt = (f: (r: R) => boolean) => on.filter(f).length;
  const F: [string, string, (r: R) => boolean][] = [
    ["all", `All · ${on.length}`, () => true],
    ["club", `Club · ${cnt((r) => r.tier === "club")}`, (r) => r.tier === "club"],
    ["self", `Self-Study · ${cnt((r) => r.tier === "self")}`, (r) => r.tier === "self"],
    ["yearly", `Yearly · ${cnt((r) => !r.free && r.plan === "yearly")}`, (r) => !r.free && r.plan === "yearly"],
    ["monthly", `Monthly · ${cnt((r) => !r.free && r.plan === "monthly")}`, (r) => !r.free && r.plan === "monthly"],
    ["free", `Free · ${cnt((r) => !!r.free)}`, (r) => !!r.free],
    ["code", `Used a code · ${cnt((r) => !!r.codes?.length)}`, (r) => !!r.codes?.length],
  ];
  let f = "all", left = false;
  const tag = (t: string, cls: string, title = "") => `<span class="mtag ${cls}"${title ? ` title="${esc(title)}"` : ""}>${t}</span>`;
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
  const row = (r: R) => {
    const tags = [r.tier === "club" ? tag("Club", "club") : tag("Self-Study", "self"),
      r.free ? tag("Free", "free", r.note || "Free access given in the app's member list") : r.once ? tag("Yearly, paid once", "per") : tag(r.plan === "yearly" ? "Yearly" : "Monthly", "per"),
      ...(r.codes || []).map((c) => tag(`${esc(c.code)} −${c.pct ? c.pct + "%" : amt(c.cur || r.currency || "USD", c.off || 0)}`, "code", c.now ? "Discount code, still running" : "Discount code used when they joined"))].join(" ");
    const per = r.plan === "yearly" ? "year" : "month";
    const pays = r.free ? `<span class="small">Free</span>` : r.pay != null && r.active
      ? `<b>${amt(r.currency || "USD", r.pay)}</b> <small>/ ${per}</small>${r.price && r.pay < r.price - 0.005 ? `<br><small>discount, normally ${amt(r.currency || "USD", r.price)}</small>` : ""}`
      : r.once ? `<small>${amt(r.currency || "USD", r.price || 0)} once</small>` : "–";
    const paid = Object.entries(r.paid || {}).map(([c, v]) => amt(c, v)).join(" + ");
    const status = r.free ? `<span class="okc">Free access</span>` : !r.active ? `Ended${r.until ? " " + shortDay(r.until) : ""}` : r.canceling ? `<span class="warn">Leaving${r.ends ? " " + shortDay(r.ends) : ""}</span>` : `<span class="okc">Active</span>`;
    return `<tr class="${r.active ? "" : "off"}"><td><b>${esc(r.name || "")}</b><br><small>${esc(r.email)}</small></td><td>${tags}</td><td>${pays}</td><td>${r.free ? "–" : paid || "–"}</td><td><small>${r.free ? "" : day(r.since)}</small></td><td>${status}</td></tr>`;
  };
  const draw = () => {
    const pick = F.find(([k]) => k === f)![2];
    const list = rows.filter((r) => (left || r.active) && pick(r));
    el.querySelector("#mlb")!.innerHTML = list.map(row).join("") || `<tr><td colspan="6"><p class="empty">Nobody here.</p></td></tr>`;
    el.querySelectorAll<HTMLButtonElement>("[data-mf]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mf === f)));
  };
  el.innerHTML = `
    <div class="mfilt" role="group" aria-label="Show">${F.map(([k, l]) => `<button type="button" data-mf="${k}" aria-pressed="${k === f}">${l}</button>`).join("")}
      <label class="mleft"><input type="checkbox" id="mLeft"> Show people who left too</label></div>
    <div class="mtab"><table class="mlist"><thead><tr><th>Member</th><th>Plan</th><th>Pays now</th><th>Paid so far</th><th>Since</th><th>Status</th></tr></thead><tbody id="mlb"></tbody></table></div>
    <p class="note">From Stripe, updated every hour. "Paid so far" counts membership payments since July 2026, after refunds, in the currency they paid in. Free = friends given access in the app's member list (hosts and admins aren't listed).</p>`;
  el.querySelectorAll<HTMLButtonElement>("[data-mf]").forEach((b) => (b.onclick = () => { f = b.dataset.mf!; draw(); }));
  el.querySelector<HTMLInputElement>("#mLeft")!.onchange = (e) => { left = (e.target as HTMLInputElement).checked; draw(); };
  draw();
}
