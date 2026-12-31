// "You're in!" email for a new bootcamp student (31 Dec 2026). Used by bc-sync (sent by itself, once per paid student)
// and bc-send ({ welcome_test }: a test to the admin). Text, subject and signer are edited on the bootcamp board
// (site_bc_private.welcome_*); the bootcamp's dates, time and format are added below the text.
// deno-lint-ignore no-explicit-any
type O = Record<string, any>;

const ASSETS = "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/email/";
const FROM_ADDR = "hello@mandarinzest.com";
const REPLY_TO = "contact@mandarinzest.com";
const F = "font-family:Arial,Helvetica,sans-serif";
const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const first = (n: string) => String(n || "").trim().split(/\s+/)[0] || "";
const fill = (t: string, v: O) => String(t || "").replace(/\{\{\s*(first_name|bootcamp)\s*\}\}/g, (_, k) => v[k] || "").replace(/^Hi\s*,/m, "Hi,").replace(/ +,/g, ",");

const SOCIALS: [string, string, string][] = [
  ["instagram", "Instagram", "https://www.instagram.com/chinese_mandarin_zest/"],
  ["youtube", "YouTube", "https://www.youtube.com/@ChineseMandarinZest"],
  ["substack", "Substack", "https://chinesemandarinzest.substack.com/"],
  ["linkedin", "LinkedIn", "https://www.linkedin.com/company/mandarin-zest/"],
  ["discord", "Discord", "https://discord.gg/DPyDYmDZEh"],
];

export function welcomeEmail(b: O, w: O, name: string) {
  const v = { first_name: first(name), bootcamp: b.title || "bootcamp" };
  const subject = fill(w.welcome_subject || "You're in! {{bootcamp}}", v).trim().slice(0, 200);
  const text = fill(w.welcome_text || "", v).trim();
  const signer = String(w.welcome_signer || "Dorota").trim() || "Dorota";
  const para = (p: string) => `<p style="margin:0 0 14px;${F};font-size:16px;line-height:1.6;color:#1f2a24">${esc(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#1d5e2b">$1</a>').replace(/\n/g, "<br>")}</p>`;
  const paras = text.split(/\n{2,}/).filter(Boolean);
  // "See you soon," as the last line goes with the signature
  const last = paras.length && paras[paras.length - 1].length < 40 ? paras.pop()! : "";
  const facts = [["Dates", String(b.dates_label || "").replace(/\s+–\s+/g, " to ")], ["Time", b.time_label], ["Format", b.format]].filter(([, x]) => x);
  const box = facts.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 4px;border:2px solid #f1e6dc;border-radius:16px"><tr><td style="padding:14px 18px;${F};font-size:15px;line-height:1.7;color:#1f2a24">
    <b style="color:#173f17">${esc(b.title)}</b><br>${facts.map(([k, x]) => `<span style="color:#5f6b64">${k}</span>&nbsp; ${esc(x)}`).join("<br>")}</td></tr></table>` : "";
  const icons = SOCIALS.map(([k, n, u]) => `<td style="padding:0 6px 0 0"><a href="${u}" title="Mandarin Zest on ${n}"><img src="${ASSETS}s-${k}.png" alt="${n}" width="32" height="32" style="display:block;width:32px;height:32px;border:0"></a></td>`).join("");
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e8f3e3;border-radius:22px"><tr>
      <td valign="middle" style="padding:26px 10px 26px 26px;${F}">
        <p style="margin:0 0 6px;font-size:13px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;color:#2b8a3e">Your seat is saved</p>
        <p style="margin:0;font-size:28px;line-height:1.15;font-weight:bold;color:#173f17">You're in${v.first_name ? ", " + esc(v.first_name) : ""}!</p></td>
      <td width="150" valign="bottom" style="padding:14px 18px 0 0"><img src="${ASSETS}trial-mz-celebrate.png" alt="" width="130" style="display:block;width:130px;height:auto;border:0"></td>
    </tr></table>
    <div style="height:24px;line-height:24px">&nbsp;</div>
    ${paras.map(para).join("")}${box}
    <p style="margin:18px 0 0;${F};font-size:16px;line-height:1.6;color:#1f2a24">${last ? esc(last) + "<br>" : ""}<b>${esc(signer)}</b><br><span style="color:#5f6b64;font-size:14px">Mandarin Zest · ${FROM_ADDR}</span></p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;background:#fdf1ea;border-radius:18px"><tr>
      <td width="64" valign="middle" style="padding:14px 0 14px 16px"><a href="https://app.mandarinzest.com/"><img src="${ASSETS}mascot-phone.png" alt="" width="52" style="display:block;width:52px;height:auto;border:0"></a></td>
      <td valign="middle" style="padding:14px 16px 14px 12px;${F}"><p style="margin:0 0 2px;font-size:15.5px;font-weight:bold;color:#173f17">Learn Chinese in one app</p>
        <p style="margin:0 0 6px;font-size:13.5px;line-height:1.45;color:#5f6b64">Flashcards, graded readers, HSK textbooks and games. 7 days free, no card needed.</p>
        <a href="https://app.mandarinzest.com/" style="${F};font-size:14px;font-weight:bold;color:#2b8a3e;text-decoration:none">Try the app free →</a></td></tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px"><tr><td>
      <table role="presentation" align="left" cellpadding="0" cellspacing="0"><tr>${icons}</tr></table>
      <table role="presentation" align="right" cellpadding="0" cellspacing="0"><tr><td style="padding:6px 0 0;${F};font-size:14px;font-weight:bold"><a href="https://www.mandarinzest.com/" style="color:#173f17;text-decoration:none">mandarinzest.com →</a></td></tr></table>
    </td></tr></table>
  </td></tr></table></td></tr></table></body></html>`;
  const plain = `${text}\n\n${b.title}\n${facts.map(([k, x]) => `${k}: ${x}`).join("\n")}\n\n${signer}\nMandarin Zest · ${FROM_ADDR}`;
  return { from: `${signer} from Mandarin Zest <${FROM_ADDR}>`, reply_to: REPLY_TO, subject, html, text: plain, tags: [{ name: "kind", value: "bootcamp-welcome" }] };
}

export async function sendWelcome(to: string, b: O, w: O, name: string): Promise<string | null> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return "RESEND_API_KEY is missing";
  const m = welcomeEmail(b, w, name);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...m, to: [to] }),
  });
  return r.ok ? null : `Resend ${r.status}: ${(await r.text()).slice(0, 200)}`;
}
