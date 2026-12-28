// Dashboard › Trials (Dec 2026). Reads every paid US$2.50 Club trial booking from Stripe (the trial payment link) into
// public.site_trials, matches it to the Club session it was booked for (public.sessions, by start time) and flags problems:
// repeat (this email already had a trial), no-session (nothing in the Club calendar at that time), check (no session time
// or no email). New problems arrive with unseen = true (the "!" on the dashboard). Refunds are picked up too.
// The Google Apps Script "trial-bookings" still invites people and sends the emails; this only reads.
// Runs every 10 minutes (pg_cron → private.call_fn, x-sync-secret) and from "Check Stripe now" (admin JWT). STRIPE_KEY: read only.
import { createClient } from "npm:@supabase/supabase-js@2";

const TRIAL_LINK = "plink_1URAmlFSITwJ0tdSctEGQSOm"; // the US$2.50 trial payment link (same as TRIAL_LINK_ID in the Apps Script)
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
// "trial-2026-12-14T18-00-utc-tz-Europe--Warsaw" → start time (UTC) and the buyer's time zone
function parseRef(ref: string) {
  const m = ref.match(/trial-(\d{4})-(\d\d)-(\d\d)T(\d\d)-(\d\d)-utc/);
  const start = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : null;
  const z = (ref.split("-tz-")[1] || "").replace(/--/g, "/");
  return { start, tz: /^[A-Za-z]+(\/[A-Za-z0-9_+\-]+)+$/.test(z) ? z : null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!(await allowed(req))) return json({ error: "Not allowed" }, 401);
  try {
    const sessions: O[] = [];
    let after = "";
    for (let i = 0; i < 30; i++) {
      const j = await stripe("checkout/sessions", { payment_link: TRIAL_LINK, limit: "100", "expand[]": ["data.payment_intent.latest_charge"], ...(after ? { starting_after: after } : {}) });
      sessions.push(...j.data);
      if (!j.has_more) break;
      after = j.data[j.data.length - 1].id;
    }
    const paid = sessions.filter((s) => s.payment_status === "paid" || s.payment_status === "no_payment_required").sort((a, b) => a.created - b.created);
    const { data: have } = await db.from("site_trials").select("session_id,refunded");
    const known = new Map((have || []).map((t) => [t.session_id, t]));
    const seen = new Set<string>(); // emails with an earlier, not refunded trial (oldest first)
    let added = 0, updated = 0;
    for (const s of paid) {
      const ch = s.payment_intent?.latest_charge;
      const refunded = !!ch && (ch.refunded || (ch.amount_refunded > 0 && ch.amount_refunded >= ch.amount));
      const email = String(s.customer_details?.email || s.customer_email || "").toLowerCase();
      const prev = known.get(s.id);
      const repeat = !!email && seen.has(email);
      if (email && !refunded && !repeat) seen.add(email);
      if (prev) {
        if (refunded && !prev.refunded) { await db.from("site_trials").update({ refunded: true, updated_at: new Date().toISOString() }).eq("session_id", s.id); updated++; }
        continue;
      }
      const { start, tz } = parseRef(String(s.client_reference_id || ""));
      let title: string | null = null, host: string | null = null, problem: string | null = null;
      if (start) {
        const { data: ses } = await db.from("sessions").select("title,host_name,cancelled").gte("starts_at", new Date(start.getTime() - 60000).toISOString()).lte("starts_at", new Date(start.getTime() + 60000).toISOString()).order("cancelled").limit(1);
        if (ses?.[0]) { title = ses[0].title; host = ses[0].host_name; }
        else problem = "no-session";
      }
      if (!start || !email) problem = "check";
      else if (repeat) problem = "repeat";
      const { error } = await db.from("site_trials").insert({
        session_id: s.id, email: email || null, name: s.customer_details?.name || null, session_start: start?.toISOString() || null, tz,
        session_title: title, host, paid_at: new Date(s.created * 1000).toISOString(), amount: (s.amount_total ?? 0) / 100,
        currency: String(s.currency || "").toUpperCase(), refunded, problem, unseen: !!problem && !refunded && (start ? start.getTime() > Date.now() - 14 * 864e5 : true),
      });
      if (error) console.error(error); else added++;
    }
    return json({ ok: true, added, updated, total: paid.length });
  } catch (e) { console.error(e); return json({ ok: false, error: String((e as Error)?.message || e) }, 500); }
});
