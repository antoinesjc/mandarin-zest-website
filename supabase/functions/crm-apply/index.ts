// Application form on mandarinzest.com/work-with-us (Dec 2026). No sign-in. Adds the applicant to the CRM
// (public.site_crm_people, unseen = true so the dashboard shows a "!"), stores the CV in the private crm-files
// bucket and writes the message to their timeline. Someone already in the CRM (same email) gets a new note instead
// of a second row. Limits: 3 per email a day, 40 in all a day. CV: PDF, Word, ODT, RTF or text, up to 5 MB.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
// role on the form → CRM type + tag
const ROLES: Record<string, [string, string]> = {
  teacher: ["teacher-applicant", "Freelance Chinese teacher"],
  seo: ["intern-applicant", "SEO & content writing intern"],
  social: ["intern-applicant", "Social media intern"],
  host: ["freelancer", "Club session host"],
  other: ["other", "Other / open application"],
};
const OK_EXT = /\.(pdf|docx?|odt|rtf|txt)$/i;
const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (s(b.website, 50)) return json({ ok: true }); // honeypot
    const email = s(b.email, 200).toLowerCase();
    const name = s(b.name, 120);
    const role = ROLES[String(b.role)] ? String(b.role) : "other";
    const [kind, roleLabel] = ROLES[role];
    const message = s(b.message, 5000);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, reason: "bad_email" });
    if (name.length < 2) return json({ ok: false, reason: "no_name" });
    if (message.length < 20) return json({ ok: false, reason: "short" });

    const day = new Date(Date.now() - 864e5).toISOString();
    const { count: all } = await db.from("site_crm_notes").select("id", { count: "exact", head: true }).eq("by", "website form").gte("at", day);
    if ((all ?? 0) >= 40) return json({ ok: false, reason: "wait" });
    const { data: existing } = await db.from("site_crm_people").select("id,files,tags,links").ilike("email", email).limit(1).maybeSingle();
    if (existing) {
      const { count: mine } = await db.from("site_crm_notes").select("id", { count: "exact", head: true }).eq("person_id", existing.id).eq("by", "website form").gte("at", day);
      if ((mine ?? 0) >= 3) return json({ ok: false, reason: "wait" });
    }

    // CV (optional)
    let cv: null | { name: string; bytes: Uint8Array; type: string } = null;
    if (b.cv && b.cv.data) {
      const fname = s(b.cv.name, 120).replace(/[^\w.\- ]+/g, "_") || "cv.pdf";
      if (!OK_EXT.test(fname)) return json({ ok: false, reason: "file_type" });
      const raw = String(b.cv.data).replace(/^data:[^,]*,/, "");
      const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
      if (bytes.length > 5 * 1024 * 1024) return json({ ok: false, reason: "file_size" });
      cv = { name: fname, bytes, type: s(b.cv.type, 100) || "application/octet-stream" };
    }

    const links: { label: string; url: string }[] = [];
    for (const [label, v] of [["LinkedIn / portfolio", b.link1], ["Other link", b.link2]] as const) {
      const u = s(v, 300);
      if (u) links.push({ label, url: /^https?:\/\//i.test(u) ? u : "https://" + u });
    }
    const now = new Date().toISOString();
    const fields = {
      location: s(b.location, 120) || null, languages: s(b.languages, 200) || null, experience: s(b.experience, 300) || null,
      rate: s(b.availability, 200) || null, phone: s(b.phone, 80) || null,
    };

    let id: string;
    if (existing) {
      id = existing.id;
      const upd: Record<string, unknown> = { unseen: true, updated_at: now, tags: [...new Set([...(existing.tags || []), roleLabel, "website form"])], links: [...(existing.links || []), ...links.filter((l) => !(existing.links || []).some((x: any) => x.url === l.url))] };
      for (const [k, v] of Object.entries(fields)) if (v) upd[k] = v;
      await db.from("site_crm_people").update(upd).eq("id", id);
    } else {
      const { data: row, error } = await db.from("site_crm_people").insert({
        name, email, kind, status: "new", source: "Website form (work with us)", tags: [roleLabel, "website form"], links,
        summary: `Applied for: ${roleLabel}`, ...fields, unseen: true, created_by: "website form",
      }).select("id").single();
      if (error) throw error;
      id = row.id;
    }

    let fileNote = "";
    if (cv) {
      const path = `${id}/${Date.now()}-${cv.name}`;
      const { error } = await db.storage.from("crm-files").upload(path, cv.bytes, { contentType: cv.type });
      if (error) console.error("upload", error);
      else {
        const { data: cur } = await db.from("site_crm_people").select("files").eq("id", id).single();
        await db.from("site_crm_people").update({ files: [...(cur?.files || []), { name: cv.name, path, size: cv.bytes.length, type: cv.type, added_at: now }] }).eq("id", id);
        fileNote = `\n\nCV attached: ${cv.name}`;
      }
    }
    await db.from("site_crm_notes").insert({ person_id: id, kind: "email-in", by: "website form",
      body: `${existing ? "Applied again" : "Applied"} through the website form for: ${roleLabel}\n\n${message}${fileNote}` });
    return json({ ok: true });
  } catch (e) { console.error(e); return json({ ok: false, reason: "error" }, 500); }
});
