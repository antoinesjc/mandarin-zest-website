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
    const name = String(b.name ?? "").trim().slice(0, 80) || null;
    // mk_signal adds or updates the contact: source, the PDF they asked for, and the HSK level it hints at
    // (a list they downloaded, their word count on the HSK map, an HSK test score). A new sign-up resubscribes.
    await db.rpc("mk_signal", { p_email: email, p_source: source, p_detail: (raw.split("|").slice(1).join("|")).trim().slice(0, 120), p_name: name, p_resub: true });
    if (b.bootcamp) {
      const tags = ["bootcamp", camp(String(b.bootcamp))].filter(Boolean);
      const { data: old } = await db.from("mk_contacts").select("tags").eq("email", email).maybeSingle();
      await db.from("mk_contacts").update({ tags: [...new Set([...(old?.tags ?? []), ...tags])], updated_at: new Date().toISOString() }).eq("email", email);
      await db.rpc("mk_refresh", { p_emails: [email] }); // segments that read tags (Taiwanese Mandarin interest)
      // dashboard › Bootcamps › Participants › Interested: who joined which waitlist, and when ("All bootcamps" → 'all')
      const title = String(b.bootcamp).trim();
      let slug = "all";
      if (!/^all bootcamps?$/i.test(title)) {
        const { data: bc } = await db.from("site_bootcamps").select("slug").eq("title", title).maybeSingle();
        slug = bc?.slug || camp(title) || "all";
      }
      await db.from("site_bc_waitlist").insert({ email, name, bootcamp: slug });
    }
  } catch (e) { console.error(e); }
  return ok();
});
