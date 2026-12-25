// Email marketing: opens (?t=<send>&k=o → 1x1 gif) and clicks (?t=<send>&k=c&l=<link index> → 302 to the campaign's own
// link, read from the database, so this is no open redirect). Only the first open / click of each email counts.
// Link scanners and prefetchers don't count as clicks (and a click also counts as an open).
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const HOME = "https://www.mandarinzest.com/";
const TOK = /^[a-f0-9]{32}$/;
const BOT = /bot|crawl|spider|preview|scanner|proofpoint|barracuda|mimecast|safelinks|python|curl|wget|headless|go-http|java\//i;
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const noStore = { "Cache-Control": "no-store, max-age=0", "Access-Control-Allow-Origin": "*" };
Deno.serve(async (req) => {
  const u = new URL(req.url), t = u.searchParams.get("t") || "", k = u.searchParams.get("k") || "", l = Number(u.searchParams.get("l") ?? "-1");
  const ok = TOK.test(t), bot = BOT.test(req.headers.get("user-agent") || "");
  if (k === "o") {
    if (ok) await db.rpc("mk_track", { p_tok: t, p_kind: "o" }).then(() => {}, () => {});
    return new Response(GIF, { headers: { "Content-Type": "image/gif", ...noStore } });
  }
  let to = HOME;
  if (ok) {
    const { data } = await db.from("mk_sends").select("mk_campaigns(links)").eq("tok", t).maybeSingle();
    const links = (data as { mk_campaigns?: { links?: string[] } } | null)?.mk_campaigns?.links ?? [];
    if (Number.isInteger(l) && links[l] && /^https?:\/\//i.test(links[l])) to = links[l];
    if (!bot) await db.rpc("mk_track", { p_tok: t, p_kind: "c", p_link: Number.isInteger(l) && l >= 0 ? l : null }).then(() => {}, () => {});
  }
  return new Response(null, { status: 302, headers: { Location: to, "Referrer-Policy": "no-referrer", ...noStore } });
});
