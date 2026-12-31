// Bootcamps › participants (Dec 2026). Reads completed Stripe checkouts on each bootcamp's early bird and regular payment
// links (site_bootcamps.early_link / regular_link, and the private Club price link in site_bc_private.club_link) and keeps public.site_bc_people up to date: name, email, phone, what they
// paid, promo code, answers to the payment link's questions, and refunds. New buyers arrive with unseen = true (the "!" on
// the dashboard). Runs every 10 minutes (pg_cron → private.call_fn, x-sync-secret) and from "Check Stripe now" (admin JWT).
// Uses the STRIPE_KEY secret. Edits made on the dashboard (name, note, status cancelled/manual) are kept.
// Seat limit (30 Dec 2026): when a bootcamp with max_students is full, its payment links are switched off in Stripe (their ids
// go in site_bc_private.paused_links) and switched back on if a seat frees up. It also picks up bootcamps paid in the app
// (bootcamp_checkouts) whose buyer never came back to the app, so every seat is counted.
// Then sends the "You're in!" email to new paid students (../_shared/bc-welcome.ts, 31 Dec 2026).
import { createClient } from "npm:@supabase/supabase-js@2";
import { sendWelcome } from "../_shared/bc-welcome.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
// deno-lint-ignore no-explicit-any
type O = Record<string, any>;

async function stripe(path: string, params: Record<string, string | string[]> = {}): Promise<O> {
  const key = Deno.env.get("STRIPE_KEY");
  if (!key) throw new Error("STRIPE_KEY secret is missing");
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : [v]) qs.append(k, x);
  const r = await fetch(`https://api.stripe.com/v1/${path}?${qs}`, { headers: { Authorization: `Bearer ${key}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(`Stripe ${path}: ${j?.error?.message || r.status}`);
  return j;
}
async function stripePost(path: string, params: Record<string, string>): Promise<O> {
  const key = Deno.env.get("STRIPE_KEY");
  if (!key) throw new Error("STRIPE_KEY secret is missing");
  const r = await fetch(`https://api.stripe.com/v1/${path}`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
  const j = await r.json();
  if (!r.ok) throw new Error(`Stripe ${path}: ${j?.error?.message || r.status}`);
  return j;
}
const slugOf = (key: string) => String(key).replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop() || "";

// App purchases (billing function) whose buyer closed the app before it checked the payment.
async function appCheckouts() {
  const { data: open } = await db.from("bootcamp_checkouts").select("*").eq("status", "open")
    .gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString()).lte("created_at", new Date(Date.now() - 2 * 60e3).toISOString());
  let n = 0;
  for (const c of open || []) {
    const s = await stripe(`checkout/sessions/${c.session_id}`).catch(() => null);
    if (!s) continue;
    if (s.payment_status === "paid") {
      const { data: claimed } = await db.from("bootcamp_checkouts").update({ status: "paid" }).eq("session_id", c.session_id).eq("status", "open").select("session_id");
      if (!claimed?.length) continue;
      const kind = String(s.metadata?.price || "regular"), paid = (s.amount_total ?? c.amount_cents) / 100, cd = s.customer_details || {};
      const label: Record<string, string> = { club: "Club price", self: "Self-Study price", early: "early bird", regular: "regular price" };
      await db.from("bootcamp_requests").upsert({ user_id: c.user_id, bootcamp: c.bootcamp, title: c.title, status: `Paid US$${paid.toFixed(2).replace(/\.00$/, "")} in the app (${label[kind] || "regular price"})`, notified_at: null }, { onConflict: "user_id,bootcamp" });
      const slug = slugOf(c.bootcamp);
      const { data: bc } = await db.from("site_bootcamps").select("slug").eq("slug", slug).maybeSingle();
      if (bc) await db.from("site_bc_people").upsert({ bootcamp: slug, name: cd.name || null, email: (cd.email || s.customer_email || "").toLowerCase() || null, phone: cd.phone || null,
        status: "paid", source: "app", price_kind: kind, amount: paid, currency: "USD", session_id: s.id, note: "Paid in the app", unseen: true, paid_at: new Date(s.created * 1000).toISOString() }, { onConflict: "session_id" });
      n++;
    } else if (s.status === "expired") await db.from("bootcamp_checkouts").update({ status: "expired" }).eq("session_id", c.session_id);
  }
  return n;
}

// "You're in!" email (31 Dec 2026): once per new paid student, when the bootcamp's welcome email is on.
async function welcomes() {
  const { data: todo } = await db.from("site_bc_people").select("id,bootcamp,name,email").is("welcome_status", null).eq("status", "paid").is("archived_at", null).not("email", "is", null).limit(20);
  let sent = 0;
  for (const p of todo || []) {
    // claim the row first, so two runs never send it twice
    const { data: claimed } = await db.from("site_bc_people").update({ welcome_status: "sending" }).eq("id", p.id).is("welcome_status", null).select("id");
    if (!claimed?.length) continue;
    const { data: b } = await db.from("site_bootcamps").select("slug,title,dates_label,time_label,format").eq("slug", p.bootcamp).maybeSingle();
    const { data: w } = await db.from("site_bc_private").select("welcome_on,welcome_signer,welcome_subject,welcome_text").eq("slug", p.bootcamp).maybeSingle();
    if (!b || w?.welcome_on === false) { await db.from("site_bc_people").update({ welcome_status: "off" }).eq("id", p.id); continue; }
    const err = await sendWelcome(p.email, b, w || {}, p.name || "");
    await db.from("site_bc_people").update({ welcome_status: err ? `failed: ${err}`.slice(0, 300) : "sent", welcome_at: new Date().toISOString() }).eq("id", p.id);
    if (!err) sent++;
  }
  return sent;
}

// Full bootcamp: switch its payment links off; a seat free again: switch back on only the links this function switched off.
async function seatLimits(camps: O[], plinks: O[]) {
  const out: string[] = [];
  for (const b of camps) {
    if (b.max_students == null) continue;
    const { data: taken } = await db.rpc("bootcamp_taken", { p_slug: b.slug });
    const full = (taken ?? 0) >= b.max_students;
    const paused: string[] = b.paused_links || [];
    const mine = [b.early_link, b.regular_link, b.club_link].filter((u) => /^https:\/\/buy\.stripe\.com\//.test(u || ""))
      .map((u) => plinks.find((p) => String(p.url).replace(/\/$/, "") === String(u).trim().replace(/\/$/, ""))).filter(Boolean) as O[];
    let next = [...paused], err = "";
    for (const pl of mine) {
      try {
        if (full && pl.active) { await stripePost(`payment_links/${pl.id}`, { active: "false" }); next.push(pl.id); out.push(`${b.slug}: paused ${pl.id}`); }
        else if (!full && !pl.active && paused.includes(pl.id)) { await stripePost(`payment_links/${pl.id}`, { active: "true" }); next = next.filter((x) => x !== pl.id); out.push(`${b.slug}: reopened ${pl.id}`); }
      } catch (e) { err = String((e as Error)?.message || e).slice(0, 300); }
    }
    next = [...new Set(next)];
    if (next.join() !== paused.join() || err !== (b.pause_error || "")) await db.from("site_bc_private").upsert({ slug: b.slug, paused_links: next, pause_error: err || null });
  }
  return out;
}

async function all(path: string, params: Record<string, string | string[]> = {}) {
  const out: O[] = [];
  let after = "";
  for (let i = 0; i < 20; i++) {
    const j = await stripe(path, { ...params, limit: "100", ...(after ? { starting_after: after } : {}) });
    out.push(...j.data);
    if (!j.has_more) break;
    after = j.data[j.data.length - 1].id;
  }
  return out;
}

async function allowed(req: Request) {
  const given = req.headers.get("x-sync-secret") ?? "";
  if (given.length >= 20) {
    const { data: secret } = await db.rpc("app_secret", { p_name: "sync_secret" });
    if (secret && given === secret) return true;
  }
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return false;
  const user = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data } = await user.rpc("site_is_admin");
  return !!data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!(await allowed(req))) return json({ error: "Not allowed" }, 401);
  try {
    const { data: camps0 } = await db.from("site_bootcamps").select("slug,title,early_link,regular_link,currency,max_students");
    const { data: priv } = await db.from("site_bc_private").select("slug,club_link,paused_links,pause_error");
    const camps = (camps0 || []).map((b) => { const p = priv?.find((x) => x.slug === b.slug); return { ...b, club_link: p?.club_link || "", paused_links: p?.paused_links || [], pause_error: p?.pause_error || "" }; });
    const app = await appCheckouts();
    const links = (camps || []).flatMap((b) => [["early", b.early_link], ["regular", b.regular_link], ["club", b.club_link]].filter(([, u]) => /^https:\/\/buy\.stripe\.com\//.test(u || "")).map(([kind, u]) => ({ slug: b.slug, kind, url: String(u).trim().replace(/\/$/, "") })));
    if (!links.length) return json({ ok: true, added: 0, app, welcomed: await welcomes(), note: "no payment links" });
    const plinks = await all("payment_links");
    const { data: existing } = await db.from("site_bc_people").select("id,session_id,status").not("session_id", "is", null);
    const known = new Map((existing || []).map((p) => [p.session_id, p]));
    let added = 0, updated = 0;
    for (const l of links) {
      const pl = plinks.find((p) => String(p.url).replace(/\/$/, "") === l.url);
      if (!pl) continue;
      const sessions = await all("checkout/sessions", { payment_link: pl.id, status: "complete", "expand[]": ["data.payment_intent.latest_charge", "data.total_details.breakdown"] });
      for (const s of sessions) {
        if (s.payment_status !== "paid" && s.payment_status !== "no_payment_required") continue;
        const ch = s.payment_intent?.latest_charge;
        const refunded = !!ch && (ch.refunded || (ch.amount_refunded > 0 && ch.amount_refunded >= ch.amount));
        const cd = s.customer_details || {};
        const answers = (s.custom_fields || []).map((f: O) => ({ q: f.label?.custom || f.key, a: f.dropdown?.options?.find((o: O) => o.value === f.dropdown?.value)?.label || f.dropdown?.value || f.text?.value || f.numeric?.value || "" })).filter((x: O) => x.a);
        const promo = (s.total_details?.breakdown?.discounts || []).map((d: O) => d.discount?.promotion_code ? d.discount.coupon?.name || "promo" : d.discount?.coupon?.name).filter(Boolean).join(", ") || null;
        const prev = known.get(s.id);
        if (!prev) {
          const { error } = await db.from("site_bc_people").insert({
            bootcamp: l.slug, name: cd.name || s.collected_information?.individual_name || null, email: (cd.email || "").toLowerCase() || null, phone: cd.phone || null,
            status: refunded ? "refunded" : "paid", source: "stripe", price_kind: l.kind, amount: (s.amount_total ?? 0) / 100, currency: String(s.currency || "").toUpperCase(),
            promo, session_id: s.id, answers, paid_at: new Date(s.created * 1000).toISOString(), unseen: !refunded,
          });
          if (error) console.error(error); else added++;
        } else if (refunded && prev.status === "paid") {
          await db.from("site_bc_people").update({ status: "refunded", updated_at: new Date().toISOString() }).eq("id", prev.id);
          updated++;
        }
      }
    }
    const seats = await seatLimits(camps, plinks);
    const welcomed = await welcomes();
    return json({ ok: true, added, updated, app, seats, welcomed });
  } catch (e) { console.error(e); return json({ ok: false, error: String((e as Error)?.message || e) }, 500); }
});
