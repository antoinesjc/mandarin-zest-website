// Email marketing (website dashboard → Email, 25 Dec 2026): builds the branded email from a campaign's blocks and sends it
// through Resend (batch API, 100 per call). Admins (JWT) call it from the dashboard; the 1-minute pg_cron job calls it with
// x-sync-secret to send queued emails and start scheduled campaigns.
// Body: {action: "preview" | "test" | "start" | "cancel" | "count", campaign?: id, draft?: {...}, to?: [emails], audience?: {...}}
// Every email: personal unsubscribe link + List-Unsubscribe headers (one click), an open pixel and click tracking (mk-t),
// utm tags on mandarinzest.com links. Unsubscribed, bounced and complained contacts are never sent to.
import { createClient } from "npm:@supabase/supabase-js@2";

// an address Resend will accept: no spaces, one @, no dot at the start or end of the name part, no "..", a real domain
const okEmail = (e: string) => /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/.test(String(e || ""));
const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const FN = `${URL_}/functions/v1`;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const REPLY_TO = "contact@mandarinzest.com";
// marketing goes out from news.mandarinzest.com so its reputation stays apart from the app's sign-in emails (mandarinzest.com)
export const SENDERS: Record<string, { from: string; sign: string }> = {
  antoine: { from: "Antoine from Mandarin Zest <antoine@news.mandarinzest.com>", sign: "Antoine 杰安" },
  dorota: { from: "Dorota from Mandarin Zest <dorota@news.mandarinzest.com>", sign: "Dorota 東方洛" },
  founders: { from: "Antoine & Dorota · Mandarin Zest <hello@news.mandarinzest.com>", sign: "Antoine & Dorota" },
  team: { from: "Mandarin Zest <hello@news.mandarinzest.com>", sign: "The Mandarin Zest team" },
  club: { from: "Mandarin Zest Club <club@news.mandarinzest.com>", sign: "The Mandarin Zest Club team" },
};
const ASSETS = "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/email";
const ADDRESS = "Mandarin Zest is a brand of Polylocal OÜ, Tallinn, Estonia";
// deno-lint-ignore no-explicit-any
type O = Record<string, any>;
type Block = { t: string; text?: string; html?: string; src?: string; alt?: string; href?: string; url?: string; label?: string };

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const okUrl = (u: string) => /^(https?:\/\/|mailto:)/i.test(u);
// rich text from the editor: keep b/strong/i/em/u/br/a[href]/ul/ol/li only
function clean(html: string) {
  return String(html ?? "")
    .replace(/<\s*(script|style|iframe|object)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi, (_m, close, tag, attrs) => {
      tag = tag.toLowerCase();
      if (!["b", "strong", "i", "em", "u", "br", "a", "ul", "ol", "li", "p", "div", "span"].includes(tag)) return "";
      if (tag === "div" || tag === "p") return close ? "<br>" : "";
      if (tag === "span") return "";
      if (close) return `</${tag}>`;
      if (tag === "a") { const h = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs); const href = (h?.[2] ?? h?.[3] ?? "").replace(/&amp;/g, "&"); return okUrl(href) ? `<a href="${esc(href)}">` : "<a>"; }
      return `<${tag}>`;
    }).replace(/(<br>\s*){3,}/g, "<br><br>");
}
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "campaign";
function utm(u: string, campaign: string) {
  try {
    const x = new URL(u);
    if (!/(^|\.)mandarinzest\.com$/.test(x.hostname)) return u;
    if (!x.searchParams.has("utm_source")) { x.searchParams.set("utm_source", "email"); x.searchParams.set("utm_medium", "email"); x.searchParams.set("utm_campaign", slug(campaign)); }
    return x.toString();
  } catch { return u; }
}

// blocks → email HTML. links: the list the click tracker resolves (index → url); tok "" = no tracking (tests and previews)
export function render(c: O, person: { name?: string | null; email: string }, opt: { tok: string; unsub: string; track: boolean }) {
  // a real first name only: "john.smith88" (an app nickname made from the email) becomes "there"
  const w = String(person.name || "").trim().split(/\s+/)[0] || "";
  const first = /^[\p{L}'’-]{2,}$/u.test(w) ? w[0].toUpperCase() + w.slice(1) : "there";
  const fill = (s: string) => s.replace(/\{\{\s*first_name\s*\}\}/gi, esc(first)).replace(/\{\{\s*name\s*\}\}/gi, esc(person.name || first));
  const links: string[] = [];
  const link = (u: string) => {
    const full = utm(u, c.name || c.subject || "");
    if (!opt.track || /^mailto:/i.test(full)) return full;
    let i = links.indexOf(full); if (i < 0) { links.push(full); i = links.length - 1; }
    return `${FN}/mk-t?t=${opt.tok}&k=c&l=${i}`;
  };
  const S = SENDERS[c.sender] ?? SENDERS.antoine;
  const P = "margin:0 0 16px;font:16px/1.65 Arial,Helvetica,sans-serif;color:#2f3a33";
  const body = (c.blocks as Block[] ?? []).map((b) => {
    if (b.t === "h") return `<h2 style="margin:6px 0 12px;font:bold 23px/1.3 Arial,Helvetica,sans-serif;color:#173f17">${fill(esc(b.text))}</h2>`;
    if (b.t === "h3") return `<h3 style="margin:4px 0 10px;font:bold 18px/1.35 Arial,Helvetica,sans-serif;color:#173f17">${fill(esc(b.text))}</h3>`;
    if (b.t === "p") return `<div style="${P}">${fill(clean(b.html ?? "")).replace(/<a href="([^"]*)">/g, (_m, h) => `<a href="${esc(link(h.replace(/&amp;/g, "&")))}" style="color:#2b8a3e;font-weight:bold">`)
      .replace(/<(ul|ol)>/g, '<$1 style="margin:8px 0 0;padding-left:22px">').replace(/<li>/g, '<li style="margin:0 0 6px;font:16px/1.6 Arial,Helvetica,sans-serif;color:#2f3a33">')}</div>`;
    if (b.t === "img" && b.src && okUrl(b.src)) {
      const img = `<img src="${esc(b.src)}" alt="${esc(b.alt)}" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:14px">`;
      return `<div style="margin:4px 0 18px">${b.href && okUrl(b.href) ? `<a href="${esc(link(b.href))}">${img}</a>` : img}</div>`;
    }
    if (b.t === "btn" && b.url && okUrl(b.url)) return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 22px"><tr><td style="background:#ec7a36;border-radius:999px"><a href="${esc(link(b.url))}" style="display:inline-block;padding:14px 26px;font:bold 16px Arial,Helvetica,sans-serif;color:#ffffff;text-decoration:none">${esc(b.label || "Open")}</a></td></tr></table>`;
    if (b.t === "hr") return `<hr style="border:0;border-top:1px solid #efe4da;margin:22px 0">`;
    if (b.t === "app") return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 22px;background:#fdf1ea;border:1px solid #f6d7c4;border-radius:16px"><tr>
      <td width="110" style="padding:16px 0 16px 16px;vertical-align:middle"><img src="${ASSETS}/mascot-phone.png" alt="" width="94" style="display:block;border:0"></td>
      <td style="padding:16px 18px;vertical-align:middle"><p style="margin:0 0 4px;font:bold 18px/1.3 Arial,Helvetica,sans-serif;color:#173f17">Learn Chinese in one app</p>
      <p style="margin:0 0 12px;font:14.5px/1.5 Arial,Helvetica,sans-serif;color:#5f6b64">Flashcards, HSK textbooks, graded readers, grammar and games. 7 days free, no card needed.</p>
      <a href="${esc(link("https://app.mandarinzest.com/"))}" style="display:inline-block;background:#2b8a3e;color:#fff;font:bold 14.5px Arial,Helvetica,sans-serif;padding:10px 18px;border-radius:999px;text-decoration:none">Try the app free</a></td></tr></table>`;
    if (b.t === "sign") return `<p style="${P}">${esc(b.text || "")}${b.text ? "<br>" : ""}<b>${esc(S.sign)}</b></p>`;
    return "";
  }).join("\n");
  const pixel = opt.track ? `<img src="${FN}/mk-t?t=${opt.tok}&k=o" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">` : "";
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>@media (max-width:480px){.mz-pad{padding-left:20px!important;padding-right:20px!important}.mz-cover{display:none!important}}</style><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#fffaf5">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(fill(c.preheader || ""))}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffaf5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #efe4da;border-radius:20px">
<tr><td class="mz-pad" style="padding:22px 32px 14px;border-bottom:1px solid #f3ebe4"><a href="${esc(link("https://www.mandarinzest.com/"))}"><img src="${ASSETS}/logo.png" alt="Mandarin Zest" width="220" style="display:block;border:0;width:220px;height:auto"></a></td></tr>
<tr><td class="mz-pad" style="padding:26px 32px 12px">${body}</td></tr>
<tr><td class="mz-pad" style="padding:0 32px 26px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${signature((u, l) => esc(link(u)), ASSETS + "/")}</table></td></tr>
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px"><tr><td class="mz-pad" style="padding:18px 32px;font:12.5px/1.6 Arial,Helvetica,sans-serif;color:#8a7b70;text-align:center">
You get this email because you signed up at Mandarin Zest or use the Mandarin Zest app.<br>
<a href="${esc(opt.unsub)}" style="color:#8a7b70">Unsubscribe</a> · <a href="${esc(link("https://www.mandarinzest.com/"))}" style="color:#8a7b70">mandarinzest.com</a><br>${esc(ADDRESS)}
</td></tr></table>${pixel}
</td></tr></table></body></html>`;
  const text = [(c.blocks as Block[] ?? []).map((b) => b.t === "h" || b.t === "h3" ? fill(b.text || "").toUpperCase()
    : b.t === "p" ? fill(clean(b.html || "")).replace(/<a href="([^"]*)">([^<]*)<\/a>/g, "$2 ($1)").replace(/<br>/g, "\n").replace(/<li>/g, "\n• ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    : b.t === "btn" ? `${b.label}: ${utm(b.url || "", c.name || "")}` : b.t === "app" ? "Learn Chinese in one app: https://app.mandarinzest.com/" : b.t === "sign" ? `${b.text || ""}\n${S.sign}` : b.t === "hr" ? "---" : "").filter(Boolean).join("\n\n"),
    `---\n${SIG_TEXT}`, `Unsubscribe: ${opt.unsub}\n${ADDRESS}`].join("\n\n");
  return { html, text, links, from: S.from, subject: fill(c.subject || "") };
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

async function resend(path: string, body: unknown) {
  const post = (b: unknown) => fetch(`https://api.resend.com/${path}`, { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify(b) });
  let r = await post(body), j = await r.json().catch(() => ({}));
  // until the Resend key is allowed to send from news.mandarinzest.com: send from mandarinzest.com instead
  if (r.status === 403 && /not authorized to send emails from/i.test(j?.message ?? "")) {
    const swap = (m: Record<string, unknown>) => ({ ...m, from: String(m.from).replace("@news.mandarinzest.com", "@mandarinzest.com") });
    r = await post(Array.isArray(body) ? body.map(swap) : swap(body as Record<string, unknown>)); j = await r.json().catch(() => ({}));
  }
  if (!r.ok) throw new Error(`Resend ${r.status}: ${j?.message ?? JSON.stringify(j).slice(0, 200)}`);
  return j;
}
const unsubUrl = (token: string, tok = "") => `${FN}/mk-unsub?c=${token}${tok ? `&s=${tok}` : ""}`;

// everyone in the audience. New emails: { mode: "all" | "any", rules: [{ tok, not }] } (the board's condition lines).
// Older ones: anyone in `lists`, who also matches every `require`, minus `exclude`.
// (the database answers 1,000 rows at a time, so read it in pages)
type Aud = { mode?: string; rules?: { tok: string; not?: boolean }[]; lists?: string[]; exclude?: string[]; require?: string[] };
async function audience(a: Aud | null | undefined) {
  const out: { email: string; name: string | null }[] = [];
  const rules = (a?.rules ?? []).filter((r) => r?.tok).map((r) => ({ tok: r.tok, not: !!r.not }));
  for (let from = 0; ; from += 1000) {
    const q = a?.rules
      ? db.rpc("mk_audience_rules", { p_mode: a.mode === "any" ? "any" : "all", p_rules: rules })
      : db.rpc("mk_audience", { p_lists: a?.lists ?? ["all"], p_exclude: a?.exclude ?? [], p_require: a?.require ?? [] });
    const { data, error } = await q.range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// the audience → mk_sends rows (app users join the contacts first, with source "app")
async function materialize(c: O) {
  const rows = await audience(c.audience);
  for (let i = 0; i < rows.length; i += 500) {
    const part = rows.slice(i, i + 500);
    await db.from("mk_contacts").upsert(part.map((p) => ({ email: p.email, name: p.name, sources: ["app"] })), { onConflict: "email", ignoreDuplicates: true });
    await db.from("mk_sends").upsert(part.map((p) => ({ campaign_id: c.id, email: p.email, name: p.name })), { onConflict: "campaign_id,email", ignoreDuplicates: true });
  }
  const { count } = await db.from("mk_sends").select("id", { count: "exact", head: true }).eq("campaign_id", c.id);
  await db.from("mk_campaigns").update({ status: "sending", started_at: new Date().toISOString(), total: count ?? rows.length }).eq("id", c.id);
}

// send up to `max` queued emails of one campaign
async function work(c: O, max = 400) {
  const { data: q } = await db.from("mk_sends").select("id, email, name, tok").eq("campaign_id", c.id).eq("status", "queued").order("id").limit(max);
  if (!q?.length) {
    const { count: sent } = await db.from("mk_sends").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "sent");
    const { count: failed } = await db.from("mk_sends").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "failed");
    await db.from("mk_campaigns").update({ status: "sent", sent_at: new Date().toISOString(), sent: sent ?? 0, failed: failed ?? 0 }).eq("id", c.id);
    return 0;
  }
  const emails = q.map((s) => s.email);
  const { data: cs } = await db.from("mk_contacts").select("email, token, status, first_name, name").in("email", emails);
  const byEmail = new Map((cs ?? []).map((x) => [x.email, x]));
  let done = 0;
  for (let i = 0; i < q.length; i += 100) {
    const part = q.slice(i, i + 100).filter((s) => {
      const k = byEmail.get(s.email);
      if (!k || k.status !== "subscribed") { db.from("mk_sends").update({ status: "skipped" }).eq("id", s.id).then(() => {}); return false; }
      // one malformed address makes Resend refuse the whole batch of 100 (1 Jan 2027: "oufdou.loubna.@gmail.com" stopped 99
      // New Year emails). Skip it and mark the contact, so it never blocks anyone again.
      if (!okEmail(s.email)) {
        db.from("mk_sends").update({ status: "skipped", error: "Invalid email address" }).eq("id", s.id).then(() => {});
        db.from("mk_contacts").update({ status: "bounced", note: "Invalid email address (can't receive emails)" }).eq("email", s.email).then(() => {});
        return false;
      }
      return true;
    });
    if (!part.length) continue;
    let links: string[] = [];
    const msgs = part.map((s) => {
      const k = byEmail.get(s.email)!;
      const u = unsubUrl(k.token, s.tok);
      const r = render(c, { email: s.email, name: k.first_name || k.name || s.name }, { tok: s.tok, unsub: u, track: true });
      links = r.links;
      return { from: r.from, to: [s.email], reply_to: REPLY_TO, subject: r.subject, html: r.html, text: r.text,
        headers: { "List-Unsubscribe": `<${u}>, <mailto:${REPLY_TO}?subject=unsubscribe>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        tags: [{ name: "campaign", value: String(c.id).replace(/[^\w-]/g, "") }] };
    });
    if (!c.links?.length && links.length) { c.links = links; await db.from("mk_campaigns").update({ links }).eq("id", c.id); }
    const now = new Date().toISOString();
    try {
      const res = await resend("emails/batch", msgs);
      const ids = (res.data ?? []) as { id: string }[];
      await Promise.all(part.map((s, j) => db.from("mk_sends").update({ status: "sent", resend_id: ids[j]?.id ?? null, sent_at: now }).eq("id", s.id)));
      await db.rpc("mk_mark_sent", { p_emails: part.map((s) => s.email) });
      done += part.length;
    } catch (e) {
      console.error(e);
      await Promise.all(part.map((s) => db.from("mk_sends").update({ status: "failed", error: String((e as Error).message).slice(0, 300) }).eq("id", s.id)));
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  const { count: sent } = await db.from("mk_sends").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "sent");
  await db.from("mk_campaigns").update({ sent: sent ?? 0 }).eq("id", c.id);
  return done;
}

async function jobRun() {
  const now = new Date().toISOString(), out: O = {};
  const { data: due } = await db.from("mk_campaigns").select("*").eq("status", "scheduled").lte("scheduled_at", now);
  for (const c of due ?? []) await materialize(c);
  const { data: live } = await db.from("mk_campaigns").select("*").eq("status", "sending").order("started_at");
  for (const c of live ?? []) out[c.id] = await work(c);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const given = req.headers.get("x-sync-secret") ?? "";
    if (given.length >= 20) {
      const { data: secret } = await db.rpc("app_secret", { p_name: "sync_secret" });
      if (secret && given === secret) return json({ ok: true, job: await jobRun() });
      return json({ ok: false, error: "Not allowed" }, 401);
    }
    const auth = req.headers.get("Authorization") || "";
    const user = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: admin } = await user.rpc("site_is_admin");
    if (!admin) return json({ ok: false, error: "admins only" }, 403);
    const { data: me } = await user.auth.getUser();
    const b = await req.json().catch(() => ({}));
    const getC = async () => {
      if (b.draft) return b.draft;
      const { data } = await db.from("mk_campaigns").select("*").eq("id", b.campaign).single();
      if (!data) throw new Error("Campaign not found");
      return data;
    };
    if (b.action === "preview") {
      const c = await getC();
      const { data: p } = await db.from("profiles").select("display_name").eq("id", me?.user?.id ?? "").maybeSingle();
      const r = render(c, { email: me?.user?.email ?? "", name: p?.display_name ?? "" }, { tok: "", unsub: "#", track: false });
      return json({ ok: true, html: r.html, subject: r.subject, from: r.from });
    }
    if (b.action === "count") {
      return json({ ok: true, count: (await audience(b.audience)).length });
    }
    if (b.action === "test") {
      const c = await getC();
      const to = (Array.isArray(b.to) && b.to.length ? b.to : [me?.user?.email]).map((x: string) => String(x).trim().toLowerCase()).filter((x: string) => /^\S+@\S+\.\S+$/.test(x)).slice(0, 5);
      if (!to.length) throw new Error("No address to send the test to");
      const { data: p } = await db.from("profiles").select("display_name").eq("id", me?.user?.id ?? "").maybeSingle();
      const r = render(c, { email: to[0], name: p?.display_name ?? "" }, { tok: "", unsub: `${FN}/mk-unsub?test=1`, track: false });
      await resend("emails/batch", to.map((x: string) => ({ from: r.from, to: [x], reply_to: REPLY_TO, subject: `[Test] ${r.subject}`, html: r.html, text: r.text })));
      return json({ ok: true, sent: to });
    }
    if (b.action === "start") {
      const c = await getC();
      if (!["draft", "scheduled"].includes(c.status)) throw new Error(`This campaign is already ${c.status}`);
      if (!c.subject?.trim() || !(c.blocks ?? []).length) throw new Error("Add a subject and some content first");
      if (b.at && Date.parse(b.at) > Date.now() + 60e3) {
        await db.from("mk_campaigns").update({ status: "scheduled", scheduled_at: new Date(b.at).toISOString() }).eq("id", c.id);
        return json({ ok: true, scheduled: b.at });
      }
      await materialize(c);
      const { data: fresh } = await db.from("mk_campaigns").select("*").eq("id", c.id).single();
      const sent = await work(fresh, 300); // the first part right away, the rest every minute
      return json({ ok: true, started: true, total: fresh.total, sent });
    }
    if (b.action === "cancel") {
      await db.from("mk_campaigns").update({ status: "cancelled" }).eq("id", b.campaign).in("status", ["scheduled", "sending"]);
      await db.from("mk_sends").update({ status: "skipped" }).eq("campaign_id", b.campaign).eq("status", "queued");
      return json({ ok: true });
    }
    return json({ ok: false, error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: String((e as Error).message || e) }, 500);
  }
});
