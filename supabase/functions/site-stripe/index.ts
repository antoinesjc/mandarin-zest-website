// Membership numbers for the website dashboard (mandarinzest.com/admin → Members, 25 Dec 2026). Admins only.
// Also the member list: plan, what each pays now, what they paid so far, and friends with free access (31 Dec 2026).
// Reads Stripe with the STRIPE_KEY secret (same key as the app's daily Stripe check) and works out, per month:
// members and monthly revenue (MRR) for Club and Self-Study, new members, cancellations, growth, and the money
// collected (memberships, bootcamps, trial sessions, books, other). Cached in site_cache, refreshed every hour by pg_cron (body {fresh:true} skips the cache).
// MRR: each live subscription's price (yearly ÷ 12) after its discount; old one-time yearly Club payments count as
// price ÷ 12 for the 12 months they cover (2-month launch offer: ÷ 2 for 2 months). Trialing subscriptions count 0.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TZ_MS = 8 * 3600e3; // months are Taiwan months
const START = "2026-07";
// deno-lint-ignore no-explicit-any
type O = Record<string, any>;

async function sget(path: string, params: Record<string, string | string[]> = {}): Promise<O> {
  const key = Deno.env.get("STRIPE_KEY");
  if (!key) throw new Error("STRIPE_KEY secret is missing");
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : [v]) qs.append(k, x);
  const r = await fetch(`https://api.stripe.com/v1/${path}?${qs}`, { headers: { Authorization: `Bearer ${key}` } });
  const b = await r.json();
  if (!r.ok) throw new Error(`Stripe ${path}: ${b?.error?.message ?? r.status}`);
  return b;
}
async function all(path: string, params: Record<string, string | string[]> = {}, max = 30): Promise<O[]> {
  const out: O[] = []; let after = "";
  for (let i = 0; i < max; i++) {
    const b = await sget(path, { ...params, limit: "100", ...(after ? { starting_after: after } : {}) });
    out.push(...b.data);
    if (!b.has_more || !b.data.length) break;
    after = b.data[b.data.length - 1].id;
  }
  return out;
}

const monthOf = (ms: number) => new Date(ms + TZ_MS).toISOString().slice(0, 7);
const monthEnd = (m: string) => Date.parse(`${m}-01T00:00:00Z`) - TZ_MS + 0; // start of month m (Taiwan) in UTC ms
const nextMonth = (m: string) => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };

function tierOf(name: string): "club" | "self" | null {
  if (/self-study/i.test(name)) return "self";
  if (/club membership|launch offer/i.test(name)) return "club";
  return null;
}
function kindOf(name: string): string {
  if (/self-study/i.test(name)) return "Self-Study";
  if (/club membership|launch offer/i.test(name)) return "Club";
  if (/bootcamp/i.test(name)) return "Bootcamps";
  if (/trial/i.test(name)) return "Trial sessions and classes";
  if (/session|class|pack/i.test(name)) return "Trial sessions and classes";
  if (/workbook|book/i.test(name)) return "Library books";
  if (/writing sheets/i.test(name)) return "Writing sheets";
  return "Other";
}

type Span = { email: string; name: string; tier: "club" | "self"; plan: "monthly" | "yearly"; start: number; end: number | null; mrr: number; mrrUntil?: number; discount?: { start: number; end: number | null; pct?: number; off?: number }[]; status: string; canceling: boolean; canceledAt?: number; endsAt?: number; currency: string; price: number; source: string };

function mrrAt(s: Span, t: number) {
  if (t < s.start || (s.end !== null && t >= s.end)) return 0;
  if (s.status === "trialing" && (!s.mrrUntil || t < s.mrrUntil)) return 0;
  let v = s.mrr;
  for (const d of s.discount ?? []) if (t >= d.start && (d.end === null || t < d.end)) v = d.pct ? v * (1 - d.pct / 100) : Math.max(0, v - (d.off ?? 0));
  return v;
}

// rates to USD, so euros and dollars can be added up (frankfurter.app, ECB rates; fallback if it can't be reached)
async function usdRates(): Promise<Record<string, number>> {
  const r: Record<string, number> = { USD: 1, EUR: 1.08, TWD: 0.031, GBP: 1.27 };
  try {
    const j = await (await fetch("https://api.frankfurter.app/latest?from=USD")).json();
    for (const [k, v] of Object.entries(j.rates ?? {})) r[k] = 1 / Number(v);
  } catch (_) { /* keep the fallback */ }
  return r;
}

async function compute() {
  const rates = await usdRates();
  const usd = (cents: number, cur: string) => cents * (rates[String(cur).toUpperCase()] ?? 1);
  const products = await all("products", {}, 5);
  const pname = new Map(products.map((p) => [p.id, String(p.name)]));
  const spans: Span[] = [];

  // 1. subscriptions
  const subs = await all("subscriptions", { status: "all", "expand[]": ["data.customer", "data.discounts", "data.discounts.promotion_code"] });
  // discount codes each person used (31 Dec 2026): from their subscription (still running) and their checkout (one-off ones
  // like "50% off the first month" disappear from the subscription once used)
  const codesBy = new Map<string, Map<string, { code: string; pct?: number; off?: number; cur?: string; now?: boolean }>>();
  // coupons and promotion codes by id, in case Stripe only gives their ids (the key may not expand them)
  const coupons = new Map<string, O>(), promos = new Map<string, { code: string; coupon: string | null }>();
  try { for (const c of await all("coupons", {}, 5)) coupons.set(c.id, c); } catch { /* not allowed */ }
  try {
    for (const pc of await all("promotion_codes", {}, 5)) {
      const cpn = pc.coupon ?? pc.promotion?.coupon ?? null;
      if (cpn && typeof cpn === "object") coupons.set(cpn.id, cpn);
      promos.set(pc.id, { code: pc.code, coupon: typeof cpn === "object" ? cpn?.id ?? null : cpn });
    }
  } catch { /* not allowed */ }
  // the key can't read promotion codes, so their names are kept in site_cache "stripe-promo-names" (id → code; Claude adds new ones)
  const { data: pn } = await db.from("site_cache").select("data").eq("key", "stripe-promo-names").maybeSingle();
  for (const [id, code] of Object.entries((pn?.data ?? {}) as Record<string, string>)) if (!promos.has(id)) promos.set(id, { code, coupon: null });
  const addCode = (email: string, d: O, now = false, ratio?: number) => {
    const pid = typeof d?.promotion_code === "object" ? d.promotion_code?.id : d?.promotion_code;
    const cid = (typeof d?.coupon === "object" ? d.coupon?.id : d?.coupon) || (pid && promos.get(pid)?.coupon) || null;
    const cp = typeof d?.coupon === "object" && d.coupon ? d.coupon : (cid && coupons.get(cid)) || (ratio ? { id: cid || pid || "code", percent_off: Math.round(ratio * 100) } : null);
    if (!email || !cp) return;
    const code = String((typeof d.promotion_code === "object" && d.promotion_code?.code) || (pid && promos.get(pid)?.code) || cp.name || (String(cp.id).startsWith("promo_") ? "a code" : cp.id));
    const m = codesBy.get(email) ?? new Map(); const prev = m.get(code);
    m.set(code, { code, pct: cp.percent_off ?? undefined, off: cp.amount_off ? cp.amount_off / 100 : undefined, cur: cp.currency ? String(cp.currency).toUpperCase() : undefined, now: now || !!prev?.now });
    codesBy.set(email, m);
  };
  for (const s of subs) {
    if (["incomplete", "incomplete_expired"].includes(s.status)) continue;
    const it = s.items?.data?.[0]; const pr = it?.price; if (!pr) continue;
    const prod = typeof pr.product === "string" ? pr.product : pr.product?.id;
    const tier = tierOf(pname.get(prod) ?? ""); if (!tier) continue;
    const yearly = pr.recurring?.interval === "year";
    const per = (pr.unit_amount ?? 0) * (it.quantity ?? 1);
    const c = typeof s.customer === "object" ? s.customer : null;
    for (const d of s.discounts ?? []) if (typeof d === "object") addCode(String(c?.email ?? "").toLowerCase(), d, true);
    const discounts = (s.discounts ?? []).filter((d: O) => typeof d === "object" && d.coupon).map((d: O) => ({
      start: (d.start ?? s.start_date) * 1000, end: d.end ? d.end * 1000 : null,
      pct: d.coupon.percent_off ?? undefined, off: d.coupon.amount_off ? (yearly ? d.coupon.amount_off / 12 : d.coupon.amount_off) : undefined,
    }));
    spans.push({
      email: String(c?.email ?? s.customer ?? "").toLowerCase(), name: String(c?.name ?? ""), tier, plan: yearly ? "yearly" : "monthly",
      start: (s.start_date ?? s.created) * 1000, end: s.ended_at ? s.ended_at * 1000 : null,
      mrr: yearly ? per / 12 : per, mrrUntil: s.trial_end ? s.trial_end * 1000 : undefined, discount: discounts,
      status: s.status, canceling: !s.ended_at && (!!s.cancel_at_period_end || !!s.cancel_at), currency: pr.currency, price: per, source: "subscription",
      // when they asked to leave (Stripe counts churn then) and the last day of what they paid for
      canceledAt: s.canceled_at ? s.canceled_at * 1000 : undefined,
      endsAt: s.ended_at ? s.ended_at * 1000 : s.cancel_at ? s.cancel_at * 1000 : s.cancel_at_period_end ? (s.current_period_end ?? it.current_period_end) * 1000 : undefined,
    });
  }

  // 2. checkout sessions: one-time yearly Club payments + what every one-off payment was for
  const sessions = await all("checkout/sessions", { status: "complete", "expand[]": ["data.line_items"] }, 40);
  for (const cs of sessions) if (cs.mode === "subscription" || cs.subscription) {
    const ratio = cs.amount_subtotal ? (cs.total_details?.amount_discount ?? 0) / cs.amount_subtotal : 0;
    for (const d of cs.discounts ?? []) addCode(String(cs.customer_details?.email ?? cs.customer_email ?? "").toLowerCase(), d, false, ratio || undefined);
  }
  const piKind = new Map<string, string>();
  for (const cs of sessions) {
    const li = cs.line_items?.data?.[0]; const prod = li?.price?.product; const name = pname.get(typeof prod === "string" ? prod : prod?.id) ?? li?.description ?? "";
    const pi = typeof cs.payment_intent === "string" ? cs.payment_intent : cs.payment_intent?.id;
    if (pi) piKind.set(pi, kindOf(name));
    if (cs.mode !== "payment" || cs.payment_status !== "paid" || tierOf(name) !== "club") continue;
    const months = /2 months/i.test(name) ? 2 : 12;
    const start = cs.created * 1000, end = new Date(start); end.setUTCMonth(end.getUTCMonth() + months);
    spans.push({ email: String(cs.customer_details?.email ?? "").toLowerCase(), name: String(cs.customer_details?.name ?? ""), tier: "club", plan: "yearly",
      start, end: end.getTime(), mrr: (cs.amount_total ?? 0) / months, status: "paid", canceling: false, currency: cs.currency, price: cs.amount_total ?? 0, source: "one-time" });
  }

  // 3. money collected: charges (minus refunds), by what they were for
  const since = Math.floor(monthEnd(START) / 1000);
  const charges = await all("charges", { "created[gte]": String(since) }, 40);
  // a subscription payment's plan, from its customer's subscriptions (the key can't read invoices): Club if they have one
  const custTier = new Map<string, "club" | "self">();
  for (const s of subs) {
    const pr = s.items?.data?.[0]?.price; const prod = typeof pr?.product === "string" ? pr.product : pr?.product?.id;
    const t = tierOf(pname.get(prod) ?? ""); const c = typeof s.customer === "string" ? s.customer : s.customer?.id;
    if (t && c && custTier.get(c) !== "club") custTier.set(c, t);
  }
  const collected: Record<string, Record<string, Record<string, number>>> = {}; // month → currency → kind → cents
  const paidBy = new Map<string, Record<string, number>>(); // membership payments per email → currency → cents (31 Dec 2026)
  for (const ch of charges) {
    if (ch.status !== "succeeded" || !ch.paid) continue;
    const net = (ch.amount ?? 0) - (ch.amount_refunded ?? 0); if (net <= 0) continue;
    let kind = "Other";
    if (ch.invoice || /^subscription/i.test(ch.description ?? "")) kind = custTier.get(typeof ch.customer === "string" ? ch.customer : ch.customer?.id) === "self" ? "Self-Study" : "Club";
    else if (ch.payment_intent && piKind.has(ch.payment_intent)) kind = piKind.get(ch.payment_intent)!;
    else if (ch.application || /^S\d{3,}/.test(ch.description ?? "")) kind = "Shop (Odoo PDFs)"; // Odoo orders: S00425…, paid through Odoo's Stripe app
    else kind = "Other";
    const m = monthOf(ch.created * 1000), cur = String(ch.currency).toUpperCase();
    ((collected[m] ??= {})[cur] ??= {})[kind] = (collected[m][cur][kind] ?? 0) + net;
    if (kind === "Club" || kind === "Self-Study") {
      const em = String(ch.billing_details?.email || ch.receipt_email || "").toLowerCase();
      if (em) { const r = paidBy.get(em) ?? {}; r[cur] = (r[cur] ?? 0) + net; paidBy.set(em, r); }
    }
  }

  // 4. month by month
  const now = Date.now(), cur = monthOf(now), months: O[] = [];
  const people = new Map<string, Span[]>();
  for (const s of spans) if (s.email) (people.get(s.email) ?? people.set(s.email, []).get(s.email)!).push(s);
  const activeAt = (list: Span[], t: number) => list.filter((s) => t >= s.start && (s.end === null || t < s.end));
  for (let m = START; m <= cur; m = nextMonth(m)) {
    const t0 = monthEnd(m), t1 = m === cur ? now : monthEnd(nextMonth(m)) - 1;
    const row: O = { month: m, partial: m === cur, mrr: { club: 0, self: 0 }, members: { club: 0, self: 0 }, plans: { "club-monthly": 0, "club-yearly": 0, "self-monthly": 0, "self-yearly": 0 }, new: { club: 0, self: 0 }, new_mrr: { club: 0, self: 0 }, cancelled: { club: 0, self: 0 }, cancelled_mrr: { club: 0, self: 0 } };
    for (const [, list] of people) {
      const live = activeAt(list, t1);
      const best = live.sort((a, b) => (a.tier === "club" ? -1 : 1) - (b.tier === "club" ? -1 : 1))[0];
      for (const s of live) row.mrr[s.tier] += usd(mrrAt(s, t1), s.currency) / 100;
      if (best) { row.members[best.tier]++; row.plans[`${best.tier}-${best.plan}`]++; }
      const first = Math.min(...list.map((s) => s.start));
      if (first >= t0 && first <= t1) {
        const f = list.find((s) => s.start === first)!;
        row.new[f.tier]++;
        // what new members bring in a month (after their free trial ends)
        row.new_mrr[f.tier] += usd(mrrAt(f, Math.max(f.start, f.mrrUntil ?? 0) + 1), f.currency) / 100;
      }
      // left: counted in the month they cancelled, like Stripe (they keep access until the end of what they paid for).
      // A plan paid once counts when it runs out. Someone who comes back later isn't counted as gone.
      const leftAt = Math.max(...list.map((s) => s.canceledAt ?? (s.source === "one-time" ? s.end ?? Infinity : s.end ?? Infinity)));
      if (leftAt >= t0 && leftAt <= t1) {
        const last = list.find((s) => (s.canceledAt ?? s.end) === leftAt)!;
        row.cancelled[last.tier]++;
        row.cancelled_mrr[last.tier] += usd(mrrAt(last, Math.min(leftAt, (last.end ?? leftAt)) - 1), last.currency) / 100;
      }
    }
    for (const k of ["mrr", "new_mrr", "cancelled_mrr"]) for (const t of ["club", "self"]) row[k][t] = Math.round(row[k][t] * 100) / 100;
    row.collected = collected[m] ?? {};
    // everything collected that month, in US$ (other currencies converted at today's rate)
    const tot: Record<string, number> = {};
    for (const [c, kinds] of Object.entries(row.collected as Record<string, Record<string, number>>)) for (const [k, v] of Object.entries(kinds)) tot[k] = (tot[k] ?? 0) + usd(v, c) / 100;
    row.collected_usd = Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round(v * 100) / 100]));
    months.push(row);
  }

  // 5. members now
  const list = [...people.values()].map((l) => {
    const live = activeAt(l, now).sort((a, b) => (a.tier === "club" ? -1 : 1) - (b.tier === "club" ? -1 : 1));
    const s = live[0] ?? l.sort((a, b) => (b.end ?? 9e15) - (a.end ?? 9e15))[0];
    return { email: s.email, name: s.name || l.find((x) => x.name)?.name || "", tier: s.tier, plan: s.plan, active: !!live.length, canceling: s.canceling && !!live.length,
      canceled_at: s.canceledAt ? new Date(s.canceledAt).toISOString() : null, ends: s.endsAt ? new Date(s.endsAt).toISOString() : null,
      since: new Date(Math.min(...l.map((x) => x.start))).toISOString(), until: s.end ? new Date(s.end).toISOString() : null,
      mrr: Math.round(usd(mrrAt(s, now), s.currency)) / 100, price: s.price / 100, currency: String(s.currency).toUpperCase(), source: s.source,
      // what they pay each time now (after any discount), and what their memberships brought in since July 2026 (31 Dec 2026)
      pay: live.length && s.source === "subscription" ? Math.round(mrrAt(s, now) * (s.plan === "yearly" ? 12 : 1)) / 100 : null,
      paid: Object.fromEntries(Object.entries(paidBy.get(s.email) ?? {}).map(([c, v]) => [c, v / 100])),
      codes: [...(codesBy.get(s.email)?.values() ?? [])] };
  }).sort((a, b) => Number(b.active) - Number(a.active) || b.since.localeCompare(a.since));

  // friends with free access: given in the app's member list (members_manual), not paying in Stripe
  const paying = new Set(list.filter((m) => m.active).map((m) => m.email));
  const { data: man } = await db.from("members_manual").select("email,name,role,status,note").eq("status", "active").in("role", ["member", "self"]);
  const free = (man || []).filter((m) => !paying.has(String(m.email).toLowerCase()))
    .map((m) => ({ email: String(m.email).toLowerCase(), name: m.name || "", tier: m.role === "member" ? "club" : "self", note: m.note || "" }));

  return { at: new Date().toISOString(), rates: { EUR: rates.EUR }, months, members: list, free };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } }, auth: { persistSession: false } });
    // admins, or the hourly refresh job (header x-sync-secret, like the app's other background jobs)
    const given = req.headers.get("x-sync-secret") ?? "";
    const { data: secret } = given.length >= 20 ? await db.rpc("app_secret", { p_name: "sync_secret" }) : { data: null };
    const job = !!secret && given === secret;
    const { data: admin } = job ? { data: true } : await user.rpc("site_is_admin");
    if (!admin) return json({ ok: false, error: "admins only" }, 403);
    const b = job ? { fresh: true } : await req.json().catch(() => ({}));
    if (!b.fresh) {
      const { data: c } = await db.from("site_cache").select("data, at").eq("key", "stripe-members").maybeSingle();
      if (c && Date.now() - Date.parse(c.at) < 70 * 60e3) return json({ ok: true, cached: true, ...c.data });
    }
    const data = await compute();
    await db.from("site_cache").upsert({ key: "stripe-members", data, at: data.at });
    return json(job ? { ok: true, months: data.months.length, members: data.members.length } : { ok: true, ...data });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: String((e as Error).message || e) }, 500);
  }
});

