// Free PDFs by email (new website only, Dec 2026). The website's PDF forms call this instead of opening a download:
// it sends the PDF (attached, plus a download button) with a short tour of the app, through Resend from news.mandarinzest.com.
// Body: { email, source?, file?, page?, website? (honeypot) }
//   source: what the form sends to the Google Sheet, e.g. "free-pdf | hsk-1", "hsk-levels | all 1-6", "tocfl-levels | level-2"
//   file:   a PDF or ZIP link someone clicked after signing up (the TOCFL tool unlocks every level), sends that one
// The list of PDFs comes from the widgets repo (downloads/free-pdfs.js), so a PDF added there works here too.
// Limits: the same PDF to the same address once per 10 minutes, 12 emails per address and 40 per IP per day.
// Also adds the person to the email list (mk_contacts, source free-pdf) so the email can carry their unsubscribe link.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const FN = `${Deno.env.get("SUPABASE_URL")}/functions/v1`;
const GHP = "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/";
const ASSETS = GHP + "email/";
const FROM = "Mandarin Zest <hello@news.mandarinzest.com>";
const REPLY_TO = "contact@mandarinzest.com";
const ADDRESS = "Mandarin Zest is a brand of Polylocal OÜ, Tallinn, Estonia";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

export type Pdf = { id: string; title: string; file: string; cover: string; after?: string; hsk?: number };
const abs = (u: string) => (/^https?:/.test(u) ? u : GHP + u.replace(/^\.?\//, ""));

// ---------- the PDFs ----------
const TOCFL: [string, string][] = [["novice-1", "Novice 1"], ["novice-2", "Novice 2"], ["level-1", "Level 1"], ["level-2", "Level 2"], ["level-3", "Level 3"], ["level-4", "Level 4"]];
const EXTRA: Pdf[] = [
  { id: "china-checklist", title: "China travel checklist", file: GHP + "downloads/guides/China-Travel-Checklist-Mandarin-Zest.pdf", cover: GHP + "downloads/guides/cover-china-checklist.jpg", after: "Tick things off as you go, and keep the phrase page on your phone for the trip." },
  ...TOCFL.map(([id, name]) => ({ id: "tocfl-" + id, title: `TOCFL ${name} vocabulary list`, file: `${GHP}downloads/tocfl/TOCFL-${name.replace(" ", "-")}-Vocab-List-Mandarin-Zest.pdf`, cover: `${GHP}downloads/tocfl/cover-${id}.jpg` })),
];
const ZIPS: Record<string, string[]> = {
  [GHP + "downloads/hsk/New-HSK-1-to-6-Vocab-Lists-Mandarin-Zest.zip"]: [1, 2, 3, 4, 5, 6].map((n) => "hsk-" + n),
  [GHP + "downloads/tocfl/TOCFL-Novice-1-to-Level-4-Vocab-Lists-Mandarin-Zest.zip"]: TOCFL.map(([id]) => "tocfl-" + id),
};
// reads downloads/free-pdfs.js without running it: each `"id": { ... title: "…", file: "…", cover: "…" }`
export function parseCatalog(js: string): Pdf[] {
  const out: Pdf[] = [];
  const re = /"([a-z0-9-]+)"\s*:\s*\{([\s\S]*?)\n\s*\}/g;
  let m: RegExpExecArray | null;
  const str = (body: string, k: string) => { const x = new RegExp(`\\b${k}\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(body); return x ? x[1].replace(/\\(.)/g, "$1") : ""; };
  while ((m = re.exec(js))) {
    const [, id, body] = m, file = str(body, "file");
    if (!file) continue;
    out.push({ id, title: str(body, "title").replace(/^Get (the |your |our )?/i, "") || id, file: abs(file), cover: abs(str(body, "cover") || str(body, "peek")), after: str(body, "after") || undefined, hsk: /^hsk-(\d)$/.test(id) ? Number(id.slice(4)) : undefined });
  }
  return out;
}
// how each PDF is named in the email (the widget titles are written as headlines); others keep their widget title
const NAMES: Record<string, string> = {
  phrases: "Essential Mandarin Phrases guide", adult: "Adult Vocabulary booklet", slang: "Chinese slang guide", zodiac: "Chinese Zodiac vocabulary guide",
  radicals: "214 Chinese radicals list", huang: "huáng writing guide", "100-characters": "100 most common characters list",
  countries: "Countries of the World list", "hsk-7-9": "New HSK 7-9 vocabulary list",
};
let cache: { at: number; list: Pdf[] } | null = null;
async function catalog() {
  if (cache && Date.now() - cache.at < 10 * 60e3) return cache.list;
  const r = await fetch(GHP + "downloads/free-pdfs.js?v=" + Math.floor(Date.now() / 600e3));
  const list = [...(r.ok ? parseCatalog(await r.text()) : []), ...EXTRA].map((p) => (NAMES[p.id] ? { ...p, title: NAMES[p.id] } : p));
  if (list.length > EXTRA.length) cache = { at: Date.now(), list };
  return list;
}
export function pick(list: Pdf[], source = "", file = ""): Pdf[] {
  const byId = (ids: string[]) => ids.map((i) => list.find((p) => p.id === i)).filter(Boolean) as Pdf[];
  if (file) {
    const f = file.split("?")[0];
    if (ZIPS[f]) return byId(ZIPS[f]);
    const p = list.find((x) => x.file === f);
    return p ? [p] : [];
  }
  const s = source.toLowerCase().split("|").map((x) => x.trim());
  if (s[0] === "free-pdf" && s[1]) return byId([s[1]]);
  if (s[0] === "hsk-levels") return byId([1, 2, 3, 4, 5, 6].map((n) => "hsk-" + n));
  if (s[0] === "hsk-vocab-pdfs" && /^hsk-\d$/.test(s[1] || "")) return byId([s[1]]);
  if (s[0] === "tocfl-levels") return s[1] === "all 6" || !s[1] ? byId(TOCFL.map(([id]) => "tocfl-" + id)) : byId(["tocfl-" + s[1]]);
  return [];
}

// ---- signature: every Mandarin Zest email ends with it (same block in mk-send and pdf-send; change both) ----
const SOCIALS: [string, string, string][] = [
  ["instagram", "Instagram", "https://www.instagram.com/chinese_mandarin_zest/"],
  ["youtube", "YouTube", "https://www.youtube.com/@ChineseMandarinZest"],
  ["substack", "Substack", "https://chinesemandarinzest.substack.com/"],
  ["linkedin", "LinkedIn", "https://www.linkedin.com/company/mandarin-zest/"],
  ["discord", "Discord", "https://discord.gg/DPyDYmDZEh"],
];
function signature(link: (u: string, label: string) => string, assets: string) {
  const F = "font-family:Arial,Helvetica,sans-serif";
  const icons = SOCIALS.map(([k, name, url]) => `<td style="padding:0 6px 0 0"><a href="${link(url, k)}" title="Mandarin Zest on ${name}"><img src="${assets}s-${k}.png" alt="${name}" width="32" height="32" style="display:block;width:32px;height:32px;border:0"></a></td>`).join("");
  return `<tr><td style="padding:24px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf1ea;border-radius:18px"><tr>
      <td width="64" valign="middle" style="padding:14px 0 14px 16px"><a href="${link("https://app.mandarinzest.com/", "sig-app")}"><img src="${assets}mascot-phone.png" alt="" width="52" style="display:block;width:52px;height:auto;border:0"></a></td>
      <td valign="middle" style="padding:14px 16px 14px 12px;${F}"><p style="margin:0 0 2px;font-size:15.5px;font-weight:bold;color:#173f17">Learn Chinese in one app</p>
        <p style="margin:0 0 6px;font-size:13.5px;line-height:1.45;color:#5f6b64">Flashcards, graded readers, HSK textbooks and games. 7 days free, no card needed.</p>
        <a href="${link("https://app.mandarinzest.com/", "sig-app-button")}" style="${F};font-size:14px;font-weight:bold;color:#2b8a3e;text-decoration:none">Try the app free →</a></td>
    </tr></table></td></tr>
    <tr><td style="padding:16px 2px 0">
      <table role="presentation" align="left" cellpadding="0" cellspacing="0" style="margin:0 0 8px"><tr>${icons}</tr></table>
      <table role="presentation" align="right" cellpadding="0" cellspacing="0"><tr><td style="padding:6px 0 0;${F};font-size:14px;font-weight:bold;white-space:nowrap"><a href="${link("https://www.mandarinzest.com/", "sig-website")}" style="color:#173f17;text-decoration:none">mandarinzest.com →</a></td></tr></table>
    </td></tr>`;
}
const SIG_TEXT = ["Learn Chinese in one app, 7 days free: https://app.mandarinzest.com/", "mandarinzest.com", ...SOCIALS.map(([, n, u]) => `${n}: ${u}`)].join("\n");

// ---------- the email ----------
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const utm = (u: string, c: string) => u + (u.includes("?") ? "&" : "?") + `utm_source=pdf-email&utm_medium=email&utm_campaign=free-pdf&utm_content=${c}`;
const INK = "#2f3a33", MUT = "#5f6b64", GREEN = "#173f17", ORANGE = "#ec7a36", F = "font-family:Arial,Helvetica,sans-serif";

export function render(pdfs: Pdf[], o: { attached: boolean; unsub: string }) {
  const one = pdfs.length === 1, p0 = pdfs[0];
  const hsk = pdfs.every((p) => p.hsk) ? pdfs.map((p) => p.hsk!) : null;
  const what = one ? p0.title : hsk ? `HSK ${Math.min(...hsk)} to ${Math.max(...hsk)} vocabulary lists` : pdfs.every((p) => p.id.startsWith("tocfl-")) ? "TOCFL vocabulary lists" : "free PDFs";
  // "the HSK 1 list is here" but "the 20 slang words are here"
  const plural = !one || /[^s]s$/i.test(what.trim().split(/\s+/).pop() || "");
  const subject = plural ? `Your ${what} are here` : `Your ${what} is here`;
  const btn = (href: string, label: string, bg = ORANGE, color = "#ffffff") => `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${bg};border-radius:999px"><a href="${esc(href)}" style="display:inline-block;padding:13px 22px;${F};font-size:15px;font-weight:bold;color:${color};text-decoration:none;white-space:nowrap">${label}</a></td></tr></table>`;
  const pdfRow = (p: Pdf) => `<tr><td width="58" valign="top" style="padding:8px 12px 8px 0"><a href="${esc(utm(p.file, "pdf"))}"><img src="${esc(p.cover)}" alt="" width="52" style="display:block;width:52px;height:auto;border:0;border-radius:4px;box-shadow:0 2px 6px rgba(0,0,0,.18)"></a></td>
      <td valign="middle" style="padding:8px 0;${F};font-size:15px;line-height:1.4;color:${INK}"><b>${esc(p.title)}</b><br><a href="${esc(utm(p.file, "pdf"))}" style="color:#2b8a3e;font-weight:bold;font-size:14px">Download the PDF</a></td></tr>`;

  const hero = `<tr><td style="padding:0 0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf1ea;border-radius:22px"><tr>
    <td valign="top" style="padding:26px 0 22px 26px">
      <p style="margin:0 0 6px;${F};font-size:12px;font-weight:bold;letter-spacing:1.6px;color:#b4561f">YOUR FREE PDF${one ? "" : "S"} · 谢谢！</p>
      <h1 style="margin:0 0 10px;${F};font-size:25px;line-height:1.25;color:${GREEN}">${plural ? `Here are your ${esc(what)}` : `Here's your ${esc(what)}`}</h1>
      <p style="margin:0 0 16px;${F};font-size:15.5px;line-height:1.55;color:${INK}">${o.attached ? (one ? (plural ? "They're in the PDF attached to this email, ready to save or print." : "It's attached to this email, ready to save or print.") : "They're attached to this email, ready to save or print.") : "Download them below, ready to save or print."}${one && p0.after ? " " + esc(p0.after) : ""}</p>
      ${one ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td class="mz-cover" width="64" valign="middle" style="padding-right:14px"><a href="${esc(utm(p0.file, "pdf"))}"><img src="${esc(p0.cover)}" alt="Cover of the PDF" width="60" style="display:block;width:60px;height:auto;border:0;border-radius:4px;box-shadow:0 3px 8px rgba(0,0,0,.2)"></a></td>
        <td valign="middle">${btn(utm(p0.file, "pdf"), "Download the PDF")}</td></tr></table>`
        : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${pdfs.map(pdfRow).join("")}</table>`}
    </td>
    <td width="130" valign="bottom" align="right" style="padding:16px 18px 0 6px"><img src="${ASSETS}mz-gift.png" alt="" width="112" style="display:block;width:112px;height:auto;border:0"></td>
  </tr></table></td></tr>`;

  const first = hsk ? `All the words on your HSK ${hsk.length === 1 ? hsk[0] + " list" : "lists"} are already in the app as flashcards, with audio.` : "Every HSK word is already in the app as a flashcard, with audio, and you can add any word you meet.";
  const features: [string, string, string][] = [
    ["f-flashcards.png", "Flashcards that know when you'll forget", `${first} Each card comes back right before you'd forget it, so 10 minutes a day is enough.`],
    ["f-reader.png", "Stories you can actually read", "Graded readers from HSK 1 to 6. Turn pinyin on or off, and tap any word to see what it means and save it."],
    ["f-textbook.png", "Complete HSK textbooks", "Lessons with audio dialogues, grammar explained simply and exercises, starting from your very first 你好."],
    ["f-writing.png", "Write every character", "Watch the strokes, then write them yourself. The app follows your stroke order and helps when you're stuck."],
  ];
  const feat = (f: [string, string, string], i: number) => {
    const img = `<td width="150" valign="middle" style="padding:${i % 2 ? "0 0 0 18px" : "0 18px 0 0"}"><img src="${ASSETS}${f[0]}" alt="" width="150" style="display:block;width:150px;height:auto;border:0"></td>`;
    const txt = `<td valign="middle" style="${F}"><p style="margin:0 0 6px;font-size:18px;line-height:1.3;font-weight:bold;color:${GREEN}">${f[1]}</p><p style="margin:0;font-size:15px;line-height:1.55;color:${MUT}">${f[2]}</p></td>`;
    return `<tr><td style="padding:0 0 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${i % 2 ? txt + img : img + txt}</tr></table></td></tr>`;
  };
  const app = `<tr><td style="padding:10px 0 4px;text-align:center;${F}"><p style="margin:0 0 4px;font-size:12px;font-weight:bold;letter-spacing:1.6px;color:#2b8a3e">THE MANDARIN ZEST APP</p>
      <h2 style="margin:0 0 8px;font-size:23px;line-height:1.25;color:${GREEN}">Now make it stick</h2>
      <p style="margin:0 auto 24px;max-width:430px;font-size:15.5px;line-height:1.55;color:${MUT}">A PDF is a great start. The app is where the words stay with you, in 10 minutes a day.</p></td></tr>
    ${features.map(feat).join("")}`;
  const cta = `<tr><td style="padding:4px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${GREEN};border-radius:22px"><tr><td align="center" style="padding:26px 24px;${F}">
      <p style="margin:0 0 6px;font-size:22px;line-height:1.3;font-weight:bold;color:#ffffff">Try it all free for 7 days</p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.55;color:#d7ead1">No card needed. After that, Self-Study is from US$10 a month, or join the Club for live speaking sessions from US$39.</p>
      ${`<table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td style="background:${ORANGE};border-radius:999px"><a href="${esc(utm("https://app.mandarinzest.com/", "trial"))}" style="display:inline-block;padding:14px 28px;${F};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">Start my free week</a></td></tr></table>`}
    </td></tr></table></td></tr>`;
  const sign = `<tr><td style="padding:24px 4px 0;${F};font-size:15px;line-height:1.55;color:${INK}"><p style="margin:0 0 12px">Questions about Chinese, or the PDF? Just reply, it comes straight to us.</p><p style="margin:0">加油！<br><b>Antoine &amp; Dorota</b><br><span style="color:${MUT}">Founders of Mandarin Zest</span></p></td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>@media (max-width:480px){.mz-pad{padding-left:20px!important;padding-right:20px!important}.mz-cover{display:none!important}}</style><title>${esc(subject)}</title></head><body style="margin:0;padding:0;background:#fffaf5">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${o.attached ? "It's attached" : "Your download link is inside"}, plus how to make every word stick.&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffaf5"><tr><td align="center" style="padding:22px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
<tr><td style="padding:4px 4px 18px"><a href="${esc(utm("https://www.mandarinzest.com/", "logo"))}"><img src="${ASSETS}logo.png" alt="Mandarin Zest" width="200" style="display:block;border:0;width:200px;height:auto"></a></td></tr>
${hero}${app}${cta}${sign}${signature((u, l) => esc(utm(u, l)), ASSETS)}
<tr><td style="padding:26px 4px 6px;${F};font-size:12.5px;line-height:1.6;color:#8a7b70;border-top:1px solid #efe4da">You get this email because you asked for this PDF on mandarinzest.com. Now and then we'll also send you new free materials and Mandarin Zest news.<br><a href="${esc(o.unsub)}" style="color:#8a7b70">Unsubscribe</a> · ${esc(ADDRESS)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`${plural ? `Here are your ${what}` : `Here's your ${what}`}.`, o.attached ? "It's attached to this email." : "",
    ...pdfs.map((p) => `${p.title}: ${utm(p.file, "pdf")}`), "",
    "NOW MAKE IT STICK: the Mandarin Zest app", ...features.map((f) => `- ${f[1]}. ${f[2]}`), "",
    `Try it all free for 7 days, no card needed: ${utm("https://app.mandarinzest.com/", "trial")}`, "", "加油！ Antoine & Dorota, founders of Mandarin Zest", "",
    SIG_TEXT, "", `Unsubscribe: ${o.unsub}`, ADDRESS].filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");
  return { subject, html, text };
}

// the files a reply covers: the PDFs, plus a ZIP whose PDFs are all in it (pages that start the ZIP download right after the form)
const covered = (pdfs: Pdf[]) => { const ids = new Set(pdfs.map((p) => p.id)); return [...pdfs.map((p) => p.file), ...Object.keys(ZIPS).filter((z) => ZIPS[z].every((i) => ids.has(i)))]; };

// ---------- sending ----------
async function size(u: string) { try { const r = await fetch(u, { method: "HEAD" }); return Number(r.headers.get("content-length") || 0); } catch { return 0; } }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = JSON.parse(await req.text() || "{}");
    if (b.website) return json({ ok: true });
    const email = String(b.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return json({ ok: false, error: "Please check your email address." }, 400);
    const pdfs = pick(await catalog(), String(b.source ?? ""), String(b.file ?? ""));
    if (!pdfs.length) return json({ ok: false, error: "unknown pdf" }, 400);
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 60);
    const key = pdfs.map((p) => p.id).sort().join(",");
    const since = new Date(Date.now() - 864e5).toISOString();
    const [{ count: perEmail }, { count: perIp }, { data: recent }] = await Promise.all([
      db.from("pdf_sends").select("id", { count: "exact", head: true }).eq("email", email).gte("at", since),
      ip ? db.from("pdf_sends").select("id", { count: "exact", head: true }).eq("ip", ip).gte("at", since) : Promise.resolve({ count: 0 }),
      db.from("pdf_sends").select("id").eq("email", email).eq("pdfs", key).gte("at", new Date(Date.now() - 10 * 60e3).toISOString()).limit(1),
    ]);
    if (recent?.length) return json({ ok: true, sent: covered(pdfs), repeat: true });
    if ((perEmail ?? 0) >= 12 || (perIp ?? 0) >= 40) return json({ ok: false, error: "Too many requests today. Please try again tomorrow." }, 429);

    // the email list: they asked for a PDF with the "I agree to receive emails" box ticked
    // mk_signal records the download (and the HSK level it hints at) on the contact. A bundle keeps its bundle name
    // ("hsk-levels | all 1-6" → hsk-all), so asking for every level doesn't read as a beginner.
    const [fsrc, fdet] = String(b.source ?? "").replace(/^email-pdf\s*\|\s*/i, "").split("|").map((x: string) => x.trim().toLowerCase());
    await db.rpc("mk_signal", { p_email: email, p_source: fsrc || "free-pdf", p_detail: fdet || (pdfs.length === 1 ? pdfs[0].id : ""), p_resub: false });
    if (pdfs.length === 1) await db.rpc("mk_signal", { p_email: email, p_source: "free-pdf", p_detail: pdfs[0].id, p_resub: false });
    const { data: me } = await db.from("mk_contacts").select("token").eq("email", email).maybeSingle();
    const token = me?.token;

    const sizes = await Promise.all(pdfs.map((p) => size(p.file)));
    const attach = pdfs.length <= 6 && sizes.every((s) => s > 0) && sizes.reduce((a, s) => a + s, 0) <= 12e6;
    const m = render(pdfs, { attached: attach, unsub: `${FN}/mk-unsub?c=${token}` });
    const body: Record<string, unknown> = {
      from: FROM, to: [email], reply_to: REPLY_TO, subject: m.subject, html: m.html, text: m.text,
      headers: { "List-Unsubscribe": `<${FN}/mk-unsub?c=${token}>, <mailto:${REPLY_TO}?subject=unsubscribe>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      tags: [{ name: "kind", value: "free_pdf" }],
    };
    if (attach) body.attachments = pdfs.map((p) => ({ path: p.file, filename: decodeURIComponent(p.file.split("/").pop()!) }));
    const post = () => fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let r = await post(), res = await r.json().catch(() => ({}));
    // until the Resend key is allowed to send from news.mandarinzest.com: send from mandarinzest.com instead
    if (r.status === 403 && /not authorized to send emails from/i.test(res?.message ?? "")) { body.from = String(body.from).replace("@news.mandarinzest.com", "@mandarinzest.com"); r = await post(); res = await r.json().catch(() => ({})); }
    if (!r.ok) { console.error("resend", r.status, res); return json({ ok: false, error: "We couldn't send the email right now. Please try again in a minute." }, 502); }
    await db.from("pdf_sends").insert({ email, pdfs: key, source: String(b.source ?? b.file ?? "").slice(0, 200), page: String(b.page ?? "").slice(0, 300), ip, attached: attach, resend_id: res.id ?? null });
    return json({ ok: true, sent: covered(pdfs) });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
});
