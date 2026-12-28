// Bootcamps › participants (Dec 2026). Reads completed Stripe checkouts on each bootcamp's early bird and regular payment
// links (site_bootcamps.early_link / regular_link, and the private Club price link in site_bc_private.club_link) and keeps public.site_bc_people up to date: name, email, phone, what they
// paid, promo code, answers to the payment link's questions, and refunds. New buyers arrive with unseen = true (the "!" on
// the dashboard). Runs every 10 minutes (pg_cron → private.call_fn, x-sync-secret) and from "Check Stripe now" (admin JWT).
// Uses the STRIPE_KEY secret (read only). Edits made on the dashboard (name, note, status cancelled/manual) are kept.
import { createClient } from "npm:@supabase/supabase-js@2";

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
    const { data: camps0 } = await db.from("site_bootcamps").select("slug,title,early_link,regular_link,currency");
    const { data: priv } = await db.from("site_bc_private").select("slug,club_link");
    const camps = (camps0 || []).map((b) => ({ ...b, club_link: priv?.find((p) => p.slug === b.slug)?.club_link || "" }));
    const links = (camps || []).flatMap((b) => [["early", b.early_link], ["regular", b.regular_link], ["club", b.club_link]].filter(([, u]) => /^https:\/\/buy\.stripe\.com\//.test(u || "")).map(([kind, u]) => ({ slug: b.slug, kind, url: String(u).trim().replace(/\/$/, "") })));
    if (!links.length) return json({ ok: true, added: 0, note: "no payment links" });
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
    return json({ ok: true, added, updated });
  } catch (e) { console.error(e); return json({ ok: false, error: String((e as Error)?.message || e) }, 500); }
});
