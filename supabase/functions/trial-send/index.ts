// Trials › email trial people (Dec 2026). Admins only (checked with the caller's own sign-in).
// One personal email per person ({{first_name}} is filled in), through Resend from an alias at mandarinzest.com;
// replies go to contact@mandarinzest.com. One copy goes to contact@ unless switched off. Logged in public.site_trial_mail.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const REPLY_TO = "contact@mandarinzest.com";
// the addresses the board can send from (same list as crm-send)
export const ALIASES: Record<string, string> = {
  contact: "Mandarin Zest", recruiting: "Mandarin Zest Recruiting", partnerships: "Mandarin Zest Partnerships",
  marketing: "Mandarin Zest Marketing", internships: "Mandarin Zest Internships", hello: "Mandarin Zest",
};
// who signs: the name at the end of the email and in the sender name ("Antoine from Mandarin Zest Recruiting")
const SIGNERS: Record<string, string> = { antoine: "Antoine", dorota: "Dorota", both: "Antoine & Dorota", team: "The Mandarin Zest team" };
const ASSETS = "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/email/";
const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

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


// plain text (what the admin typed) → simple personal HTML: paragraphs, line breaks, links made clickable
function bodyHtml(t: string) {
  return t.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;font:16px/1.6 Arial,Helvetica,sans-serif;color:#1f2a24">${esc(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#1d5e2b">$1</a>').replace(/\n/g, "<br>")}</p>`).join("");
}

const first = (n: string) => String(n || "").trim().split(/\s+/)[0] || "there";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") || "";
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: admin } = await user.rpc("site_is_admin");
    if (!admin) return json({ ok: false, error: "admins only" }, 403);
    const { data: me } = await user.auth.getUser();
    const b = await req.json();
    const alias = ALIASES[b.from] ? b.from : "hello";
    const signer = SIGNERS[b.signer] ? b.signer : "both";
    const subject = String(b.subject || "").trim().slice(0, 200), text = String(b.body || "").trim().slice(0, 20000);
    if (!subject || !text) return json({ ok: false, error: "Add a subject and a message." }, 400);
    // trial bookings by Stripe checkout id; refunded ones are skipped, one email per address
    const ids: string[] = Array.isArray(b.ids) ? b.ids.slice(0, 300) : [];
    if (!ids.length) return json({ ok: false, error: "Pick at least one person." }, 400);
    const { data: rows } = await user.from("site_trials").select("session_id,name,email,refunded").in("session_id", ids);
    const byMail = new Map<string, { name: string; email: string }>();
    (rows || []).filter((p) => p.email && !p.refunded).forEach((p) => byMail.set(p.email.toLowerCase(), { name: p.name, email: p.email }));
    const to = [...byMail.values()];
    const emails: string[] = [];
    const total = ids.length;
    if (!to.length) return json({ ok: false, error: "None of them has an email address." }, 400);
    const sign = SIGNERS[signer];
    const fromName = signer === "team" ? ALIASES[alias] : `${sign} from ${ALIASES[alias]}`;
    const link = (u: string) => u;
    const mails = to.map((p) => {
      const t = text.replace(/\{\{\s*first_name\s*\}\}/g, first(p.name));
      const s = subject.replace(/\{\{\s*first_name\s*\}\}/g, first(p.name));
      const html = `<!doctype html><html><body style="margin:0;padding:0;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td>${bodyHtml(t)}
      <p style="margin:18px 0 0;font:16px/1.6 Arial,Helvetica,sans-serif;color:#1f2a24"><b>${esc(sign)}</b><br><span style="color:#5f6b64;font-size:14px">Mandarin Zest · ${alias}@mandarinzest.com</span></p></td></tr>
      ${signature(link, ASSETS)}</table></td></tr></table></body></html>`;
      return { from: `${fromName} <${alias}@mandarinzest.com>`, to: [p.email], reply_to: REPLY_TO, subject: s, html,
        text: `${t}\n\n${sign}\nMandarin Zest · ${alias}@mandarinzest.com\n\n---\n${SIG_TEXT}`, tags: [{ name: "kind", value: "trial" }] };
    });
    // Resend takes 100 emails per batch call
    for (let i = 0; i < mails.length; i += 100) {
      const r = await fetch("https://api.resend.com/emails/batch", {
        method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify(mails.slice(i, i + 100)),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) return json({ ok: false, error: (out?.message || "Resend refused the emails.") + (i ? ` (the first ${i} were sent)` : "") }, 502);
    }
    // one copy for the inbox, so the team sees what went out
    if (b.copy !== false) {
      await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...mails[0], to: [REPLY_TO], subject: `[Sent to ${to.length} trial ${to.length > 1 ? "people" : "person"}] ${subject}` }) }).catch(() => {});
    }
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: log } = await svc.from("site_trial_mail").insert({ sender: `${alias}@mandarinzest.com · ${sign}`, subject, body: text, recipients: to.map((p) => p.email), sent_n: to.length, by: me.user?.email ?? null }).select("*").single();
    return json({ ok: true, sent: to.length, skipped: total - to.length, log });
  } catch (e) { return json({ ok: false, error: String((e as Error)?.message || e) }, 500); }
});
