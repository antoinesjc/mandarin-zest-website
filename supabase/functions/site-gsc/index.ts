// Google Search Console numbers for the website stats board (new.mandarinzest.com/admin, 29 Dec 2026). Admins only.
// Uses the same service account as site-ga (secret GA_SERVICE_ACCOUNT). It needs:
//   1. the "Google Search Console API" turned on in that service account's Google Cloud project;
//   2. the service account's email added as a user of the Search Console property (Settings > Users and permissions).
// Optional secret GSC_SITE; by default the first property the account can see that matches mandarinzest.com
// (a Domain property "sc-domain:mandarinzest.com" is preferred: it covers www, new. and app.).
// Body: { from, to } (YYYY-MM-DD). Search data arrives 2 to 3 days late, so "to" is capped at 3 days ago.
// Returns { ok, configured, site, sites, email, totals, prev, daily, queries, pages, countries, devices }.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b as ArrayBuffer);
  let s = ""; bytes.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
let cached: { token: string; exp: number } | null = null;

async function accessToken(sa: { client_email: string; private_key: string }) {
  if (cached && cached.exp > Date.now() + 60e3) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64url(sig)}` }) });
  const j = await r.json();
  if (!j.access_token) throw new Error("Google sign-in failed: " + (j.error_description || j.error || r.status));
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.token;
}


const API = "https://searchconsole.googleapis.com/webmasters/v3";
async function g(token: string, path: string, body?: unknown) {
  const r = await fetch(API + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || `Search Console error ${r.status}`), { status: r.status });
  return j;
}
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") || "";
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: admin } = await user.rpc("site_is_admin");
    if (!admin) return json({ ok: false, error: "admins only" }, 403);

    const raw = Deno.env.get("GA_SERVICE_ACCOUNT");
    if (!raw) return json({ ok: true, configured: false });
    let sa: any; try { sa = JSON.parse(raw); } catch { return json({ ok: false, configured: true, error: "GA_SERVICE_ACCOUNT isn't valid JSON." }); }
    const email = sa.client_email, project = sa.project_id;
    const token = await accessToken(sa);

    let list: any;
    try { list = await g(token, "/sites"); }
    catch (e) { return json({ ok: true, configured: true, step: "api", email, project, error: (e as Error).message }); }
    const sites: string[] = (list.siteEntry || []).filter((s: any) => s.permissionLevel !== "siteUnverifiedUser").map((s: any) => s.siteUrl);
    const want = Deno.env.get("GSC_SITE");
    const site = want && sites.includes(want) ? want
      : sites.find((s) => s === "sc-domain:mandarinzest.com") || sites.find((s) => /mandarinzest\.com/.test(s));
    if (!site) return json({ ok: true, configured: true, step: "access", email, project, sites });

    const b = await req.json().catch(() => ({}));
    const re = /^\d{4}-\d{2}-\d{2}$/, last = Date.now() - 3 * 864e5;
    let to = re.test(b.to) ? b.to : day(last); if (Date.parse(to) > last) to = day(last);
    let from = re.test(b.from) ? b.from : day(Date.parse(to) - 27 * 864e5); if (from > to) from = day(Date.parse(to) - 6 * 864e5);
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
    const pto = day(Date.parse(from) - 864e5), pfrom = day(Date.parse(from) - days * 864e5);
    const q = (dims: string[], extra: Record<string, unknown> = {}, f = from, t = to) =>
      g(token, `/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { startDate: f, endDate: t, dimensions: dims, dataState: "final", ...extra });
    const R = (rep: any) => (rep.rows || []).map((r: any) => ({ k: (r.keys || []).join(" "), clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));
    const [tot, prev, daily, queries, pages, countries, devices] = await Promise.all([
      q([]), q([], {}, pfrom, pto), q(["date"]), q(["query"], { rowLimit: 25 }), q(["page"], { rowLimit: 25 }), q(["country"], { rowLimit: 12 }), q(["device"]),
    ]);
    const one = (rep: any) => R(rep)[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    return json({ ok: true, configured: true, site, sites, email, from, to, totals: one(tot), prev: one(prev),
      daily: R(daily), queries: R(queries), pages: R(pages), countries: R(countries), devices: R(devices) });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
