// Email marketing: unsubscribe. GET ?c=<contact token> shows a small page with a button (link scanners can't unsubscribe
// anyone by just opening the link); POST does it: the button, or one-click from the mail app (List-Unsubscribe-Post).
// The same page lets someone who changed their mind subscribe again. ?test=1 (test emails) only shows the page.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const UUID = /^[0-9a-f-]{36}$/i;
const page = (title: string, body: string) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Mandarin Zest</title><meta name="robots" content="noindex">
<style>body{margin:0;background:#fffaf5;font:17px/1.6 Arial,Helvetica,sans-serif;color:#2f3a33;display:grid;place-items:center;min-height:100vh}
.c{background:#fff;border:1px solid #efe4da;border-radius:22px;padding:30px 28px;max-width:430px;margin:20px;text-align:center}
img{width:96px}h1{font-size:23px;color:#173f17;margin:10px 0}button{font:bold 16px Arial,sans-serif;border:0;border-radius:999px;padding:13px 24px;cursor:pointer;background:#ec7a36;color:#fff;margin-top:6px}
button.g{background:#fff;color:#2b8a3e;border:2px solid #cfe3c9}a{color:#2b8a3e;font-weight:bold}small{color:#8a7b70}</style></head>
<body><div class="c"><img src="https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/email/mascot-phone.png" alt=""><h1>${title}</h1>${body}</div></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
Deno.serve(async (req) => {
  const u = new URL(req.url), c = u.searchParams.get("c") || "", s = u.searchParams.get("s") || "";
  if (u.searchParams.get("test")) return page("This is a test email", "<p>In a real email, this link lets the person unsubscribe.</p>");
  if (!UUID.test(c)) return page("Link not recognised", `<p>Write to <a href="mailto:contact@mandarinzest.com?subject=Unsubscribe">contact@mandarinzest.com</a> and we'll remove you from our emails.</p>`);
  const { data: who } = await db.from("mk_contacts").select("email, status").eq("token", c).maybeSingle();
  if (!who) return page("Link not recognised", `<p>Write to <a href="mailto:contact@mandarinzest.com?subject=Unsubscribe">contact@mandarinzest.com</a> and we'll remove you from our emails.</p>`);
  const self = `?c=${c}${s ? `&s=${encodeURIComponent(s)}` : ""}`;
  if (req.method === "POST") {
    const form = await req.text();
    if (/again=1/.test(form)) {
      await db.from("mk_contacts").update({ status: "subscribed", unsub_at: null, updated_at: new Date().toISOString() }).eq("token", c);
      return page("You're back!", "<p>Welcome back. You'll get our emails again.</p>");
    }
    await db.from("mk_contacts").update({ status: "unsubscribed", unsub_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("token", c).eq("status", "subscribed");
    return page("You're unsubscribed", `<p>${esc(who.email)} won't get Mandarin Zest emails any more.</p><form method="post" action="${self}"><input type="hidden" name="again" value="1"><button class="g">Oops, subscribe me again</button></form><p><small>Emails about your app account (sign-in codes, your plan) still come when needed.</small></p>`);
  }
  if (who.status !== "subscribed") return page("You're unsubscribed", `<p>${esc(who.email)} doesn't get Mandarin Zest emails.</p><form method="post" action="${self}"><input type="hidden" name="again" value="1"><button class="g">Subscribe me again</button></form>`);
  return page("Unsubscribe?", `<p>Stop Mandarin Zest emails to <b>${esc(who.email)}</b>?</p><form method="post" action="${self}"><button>Yes, unsubscribe me</button></form><p><small>Changed your mind? Just close this page.</small></p>`);
});
