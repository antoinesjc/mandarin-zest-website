// Email marketing: sign-ups from the website's forms (free PDFs, newsletter bar, HSK lists, HSK words map, bootcamp
// waitlists). The widgets' mk-capture.js sends here a copy of what they send to the Google Sheet. Every one of these forms
// asks for consent ("I agree to receive emails from Mandarin Zest"), so the person is subscribed, also again if they had
// unsubscribed before (a new, explicit sign-up). Source = the first part of the form's "source" ("free-pdf | hsk-1" → free-pdf).
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const ok = () => new Response(null, { status: 204, headers: cors });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = JSON.parse(await req.text() || "{}");
    if (b.website) return ok(); // honeypot field of the bootcamp form
    const email = String(b.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return ok();
    // the new website's PDF forms mark their sheet rows "email-pdf | …" (the PDF goes out by email, see pdf-send)
    const raw = String(b.source ?? (b.bootcamp ? "bootcamp-waitlist" : "website")).replace(/^email-pdf\s*\|\s*/i, "");
    const source = raw.split("|")[0].trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 40) || "website";
    // bootcamp waitlists: tag "bootcamp" for everyone, plus one for the bootcamp they picked ("Seed (absolute beginner)" → bootcamp-seed)
    const camp = (t: string) => { const w = t.replace(/\(.*?\)/g, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60); return !w || /^all-bootcamps?$/.test(w) ? "" : w.includes("bootcamp") ? w : "bootcamp-" + w; };
    const tags = b.bootcamp ? ["bootcamp", camp(String(b.bootcamp))].filter(Boolean) : [(raw.split("|")[1] || "").trim().slice(0, 80)].filter(Boolean);
    const name = String(b.name ?? "").trim().slice(0, 80) || null;
    const { data: old } = await db.from("mk_contacts").select("sources, tags, status, name").eq("email", email).maybeSingle();
    const now = new Date().toISOString();
    if (old) {
      await db.from("mk_contacts").update({
        sources: [...new Set([...(old.sources ?? []), source])], tags: [...new Set([...(old.tags ?? []), ...tags])],
        name: old.name || name, status: old.status === "unsubscribed" ? "subscribed" : old.status, unsub_at: old.status === "unsubscribed" ? null : undefined, updated_at: now,
      }).eq("email", email);
    } else {
      await db.from("mk_contacts").insert({ email, name, first_name: name ? name.split(/\s+/)[0] : null, sources: [source], tags });
    }
  } catch (e) { console.error(e); }
  return ok();
});
