// Dashboard › CRM: anyone relevant to the business: teacher and intern applicants (with their CVs), teachers,
// interns, partners, schools, freelancers... Rows: site_crm_people; timeline: site_crm_notes; files: private storage bucket crm-files,
// under <person id>/<file>. Admins only (RLS). Claude can add people too: see the Project doc claude/crm-intake.md.
import { crmTabs } from "./admin-stats";
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string; setDirty: (d: boolean) => void; crmBadge?: () => void };

export const KINDS: Record<string, string> = { "teacher-applicant": "Teacher applicant", teacher: "Teacher", "intern-applicant": "Intern applicant", intern: "Intern", partner: "Partner", school: "School", business: "Business", press: "Press", supplier: "Supplier", freelancer: "Freelancer", other: "Other" };
// the stage counts at the top: one group at a time
const PIPES: Record<string, [string, string[]]> = { teachers: ["Teachers", ["teacher-applicant", "teacher"]], interns: ["Interns", ["intern-applicant", "intern"]], all: ["Everyone", Object.keys(KINDS)] };
export const STAGES: Record<string, [string, string]> = {
  new: ["New", "#9a3f12"], contacted: ["Contacted", "#0c447c"], interview: ["Interview", "#3c3489"], trial: ["Trial class", "#085041"],
  active: ["Active", "#1d5e2b"], "on-hold": ["On hold", "#6b5b4a"], declined: ["Declined", "#8b2c2c"], archived: ["Archived", "#5f6b64"],
};
// the addresses you can email from (keep in step with ALIASES in supabase/functions/crm-send); replies go to contact@
const ALIASES: [string, string][] = [["recruiting", "Recruiting: teachers"], ["internships", "Internships"], ["partnerships", "Partnerships"], ["marketing", "Marketing"], ["contact", "Contact"], ["hello", "Hello"]];
const SIGNERS: [string, string][] = [["antoine", "Antoine"], ["dorota", "Dorota"], ["both", "Antoine & Dorota"], ["team", "The Mandarin Zest team"]];
const aliasFor = (kind: string) => (kind.startsWith("teacher") ? "recruiting" : kind.startsWith("intern") ? "internships" : ["partner", "school", "business"].includes(kind) ? "partnerships" : kind === "press" ? "marketing" : "contact");
const NOTE_KINDS: Record<string, string> = { note: "Note", "email-in": "Email received", "email-out": "Email sent", call: "Call", interview: "Interview", trial: "Trial class", file: "File" };
const FIELDS: [string, string, string][] = [
  ["email", "Email", "name@example.com"], ["phone", "Phone / WhatsApp / LINE", ""], ["location", "Where they live", "Taichung, Taiwan"], ["timezone", "Time zone", "Asia/Taipei"],
  ["languages", "Languages", "Mandarin (native), English (fluent)"], ["teaches", "Teaches / skills", "Mandarin, HSK prep · or Social media, Canva, video editing"],
  ["experience", "Experience / studies", "5 years, 800+ hours online · or MA student at NTU"], ["rate", "Rate / pay / availability", "US$20/hour · or 3 months from March, 20 h a week"], ["source", "Where they came from", "Email, LinkedIn, referral…"],
];
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const stars = (n?: number | null) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "");

export async function crmView(c: Ctx, h: string) {
  if (h === "crm") return list(c);
  return person(c, h.slice(4));
}

/* ---------------- list ---------------- */
async function list(c: Ctx) {
  c.crmBadge?.();
  const { sb, view, esc } = c;
  view.innerHTML = `<p class="note">Loading…</p>`;
  const { data, error } = await sb.from("site_crm_people").select("id,name,email,kind,status,location,teaches,rating,next_step,next_date,updated_at,tags,files,unseen").order("updated_at", { ascending: false });
  if (error) { view.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  const all: any[] = data || [];
  const st = (JSON.parse(sessionStorage.getItem("mz-crm-f") || "null") || { q: "", kind: "", stage: "" }) as { q: string; kind: string; stage: string; pipe?: string };
  st.pipe = PIPES[st.pipe || ""] ? st.pipe : "teachers";
  view.innerHTML = `
    <div class="bar"><h1>CRM</h1><span class="grow"></span><a class="btn" href="#crm-new">+ Add someone</a></div>${crmTabs("people")}
    <p class="note" style="margin:-6px 0 14px">Anyone relevant to the business: teachers and interns who apply (with their CVs), partners, schools, freelancers, and what happened with each. Only admins can see this.</p>
    <section class="sc"><header><h2>From first contact to working with us</h2>
      <span class="crmpipesel" role="group" aria-label="Show">${Object.entries(PIPES).map(([k, [l]]) => `<button type="button" data-pipe="${k}" aria-pressed="${st.pipe === k}">${l}</button>`).join("")}</span></header>
      <div class="crmpipe" id="cpipe"></div></section>
    <section class="sc"><header class="crmf">
      <input id="cq" type="search" placeholder="Search a name, email, language, tag…" value="${esc(st.q)}" aria-label="Search">
      <select id="ck" aria-label="Type"><option value="">Everyone</option>${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${st.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      <select id="cs" aria-label="Stage"><option value="">Any stage</option>${Object.entries(STAGES).map(([k, [l]]) => `<option value="${k}" ${st.stage === k ? "selected" : ""}>${l}</option>`).join("")}</select></header>
      <div id="crows"></div></section>`;
  const drawPipe = () => {
    const kinds = PIPES[st.pipe!][1], grp = all.filter((p) => kinds.includes(p.kind));
    (view.querySelector("#cpipe") as HTMLElement).innerHTML = ["new", "contacted", "interview", "trial", "active"].map((k) => `<button type="button" class="crmst" data-stage="${k}" style="--c:${STAGES[k][1]}"><b>${grp.filter((p) => p.status === k).length}</b><span>${k === "trial" && st.pipe === "interns" ? "Trial / test task" : STAGES[k][0]}</span></button>`).join(`<span class="crmarrow" aria-hidden="true">→</span>`);
    view.querySelectorAll<HTMLButtonElement>("[data-pipe]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pipe === st.pipe)));
  };
  const draw = () => {
    sessionStorage.setItem("mz-crm-f", JSON.stringify(st));
    const q = st.q.trim().toLowerCase();
    const inPipe = st.stage && !st.kind ? PIPES[st.pipe!][1] : null;
    const rows = all.filter((p) => (!st.kind || p.kind === st.kind) && (!inPipe || inPipe.includes(p.kind)) && (!st.stage || p.status === st.stage) && (!q || [p.name, p.email, p.location, p.teaches, (p.tags || []).join(" ")].join(" ").toLowerCase().includes(q)));
    (view.querySelector("#crows") as HTMLElement).innerHTML = rows.length ? `<div class="tbl"><table class="crmt"><tr><th>Name</th><th>Type</th><th>Stage</th><th>Teaches · where</th><th>Rating</th><th>Next step</th><th>Updated</th></tr>
      ${rows.map((p) => `<tr data-id="${p.id}" tabindex="0" class="${p.unseen ? "crmnew" : ""}"><td>${p.unseen ? `<span class="crmbang" title="New from the website form, not opened yet">!</span>` : ""}<a href="#crm-${p.id}"><b>${esc(p.name)}</b></a>${p.email ? `<br><small>${esc(p.email)}</small>` : ""}${(p.files || []).length ? ` <small class="crmfile" title="Files">📎 ${(p.files || []).length}</small>` : ""}</td>
        <td>${esc(KINDS[p.kind] || p.kind)}</td><td><span class="crmpill" style="--c:${STAGES[p.status]?.[1]}">${esc(STAGES[p.status]?.[0] || p.status)}</span></td>
        <td>${esc(p.teaches || "")}${p.location ? `<br><small>${esc(p.location)}</small>` : ""}</td><td class="crmstars">${stars(p.rating)}</td>
        <td>${esc(p.next_step || "")}${p.next_date ? `<br><small class="${p.next_date <= new Date().toISOString().slice(0, 10) ? "crmdue" : ""}">${day(p.next_date)}</small>` : ""}</td><td><small>${day(p.updated_at)}</small></td></tr>`).join("")}</table></div>`
      : `<p class="empty">${all.length ? "Nobody matches these filters." : "Nobody here yet. Add someone, or ask Claude to add the CVs and emails you receive."}</p>`;
  };
  drawPipe(); draw();
  const q = view.querySelector("#cq") as HTMLInputElement, k = view.querySelector("#ck") as HTMLSelectElement, s = view.querySelector("#cs") as HTMLSelectElement;
  q.oninput = () => { st.q = q.value; draw(); }; k.onchange = () => { st.kind = k.value; draw(); }; s.onchange = () => { st.stage = s.value; draw(); };
  view.querySelector("#cpipe")!.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>(".crmst"); if (!b) return; st.kind = ""; st.stage = st.stage === b.dataset.stage ? "" : b.dataset.stage!; k.value = ""; s.value = st.stage; draw(); });
  view.querySelectorAll<HTMLElement>("[data-pipe]").forEach((b) => (b.onclick = () => { st.pipe = b.dataset.pipe; drawPipe(); draw(); }));
  view.querySelectorAll<HTMLElement>("[data-go]").forEach((b) => (b.onclick = () => (location.hash = b.dataset.go!)));
  view.querySelector("#crows")!.addEventListener("click", (e) => { const tr = (e.target as HTMLElement).closest<HTMLElement>("tr[data-id]"); if (tr && !(e.target as HTMLElement).closest("a")) location.hash = "crm-" + tr.dataset.id; });
  view.querySelector("#crows")!.addEventListener("keydown", (e: any) => { const tr = e.target.closest?.("tr[data-id]"); if (tr && e.key === "Enter") location.hash = "crm-" + tr.dataset.id; });
}

/* ---------------- one person ---------------- */
async function person(c: Ctx, id: string) {
  const { sb, view, esc, toast } = c;
  const isNew = id === "new";
  let p: any = { name: "", kind: "teacher-applicant", status: "new", tags: [], links: [], files: [], rating: null };
  let notes: any[] = [];
  if (!isNew) {
    view.innerHTML = `<p class="note">Loading…</p>`;
    const [{ data, error }, { data: nn }] = await Promise.all([sb.from("site_crm_people").select("*").eq("id", id).single(), sb.from("site_crm_notes").select("*").eq("person_id", id).order("at", { ascending: false })]);
    if (error || !data) { view.innerHTML = `<p class="msg">This person couldn't be found.</p><p><a href="#crm">← Back to the CRM</a></p>`; return; }
    p = data; notes = nn || [];
    if (p.unseen) { await sb.from("site_crm_people").update({ unseen: false }).eq("id", id); c.crmBadge?.(); }
  }
  const me = (await sb.auth.getUser()).data.user?.email || null;
  const input = (k: string, l: string, ph = "", type = "text") => `<label class="crml"><span>${l}</span><input data-f="${k}" type="${type}" value="${esc(Array.isArray(p[k]) ? p[k].join(", ") : p[k] ?? "")}" placeholder="${esc(ph)}"></label>`;
  view.innerHTML = `
    <div class="bar"><a class="btn alt" href="#crm">← CRM</a><h1>${isNew ? "Add someone" : esc(p.name)}</h1><span class="grow"></span>
      ${isNew ? "" : `<button class="btn alt" type="button" id="del">Delete</button>`}<button class="btn" type="button" id="save">${isNew ? "Add" : "Save"}</button></div>
    <div class="crmgrid">
      <div>
        <section class="sc"><div class="crmrow">${input("name", "Name", "Full name")}
          <label class="crml"><span>Type</span><select data-f="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${p.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="crml"><span>Stage</span><select data-f="status">${Object.entries(STAGES).map(([k, [l]]) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
          <div class="crmrow">${FIELDS.map(([k, l, ph]) => input(k, l, ph)).join("")}</div>
          <div class="crmrow"><label class="crml"><span>Your rating</span><span class="crmrate" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-rate="${n}" aria-pressed="${(p.rating || 0) >= n}" aria-label="${n} of 5">★</button>`).join("")}</span></label>
            ${input("tags", "Tags (comma between)", "taiwanese, hsk, kids")}</div>
          <label class="crml"><span>Profile summary</span><textarea data-f="summary" rows="4" placeholder="Who they are, in a few lines (Claude fills this in from the CV)">${esc(p.summary || "")}</textarea></label>
          <label class="crml"><span>Notes</span><textarea data-f="notes" rows="3" placeholder="Anything to remember">${esc(p.notes || "")}</textarea></label>
          <div class="crmrow">${input("next_step", "Next step", "Book an interview")}${input("next_date", "By", "", "date")}</div>
          <label class="crml"><span>Links (one per line: label | address)</span><textarea data-f="links" rows="2" placeholder="LinkedIn | https://…">${esc((p.links || []).map((x: any) => `${x.label} | ${x.url}`).join("\n"))}</textarea></label>
          ${(p.links || []).length ? `<p class="crmlinks">${(p.links || []).map((x: any) => /^https?:\/\//.test(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label || x.url)} ↗</a>` : "").join("")}</p>` : ""}
        </section>
      </div>
      <div>
        ${isNew ? "" : `<section class="sc crmmail"><header><h2>Email ${esc((p.name || "").split(" ")[0] || "them")}</h2><span class="note">${p.email ? `to ${esc(p.email)} · replies go to contact@mandarinzest.com` : "Add their email address first"}</span></header>
          ${p.email ? `<div class="crmrow"><label class="crml"><span>From</span><select id="mfrom">${ALIASES.map(([k, l]) => `<option value="${k}" ${aliasFor(p.kind) === k ? "selected" : ""}>${k}@mandarinzest.com · ${l}</option>`).join("")}</select></label>
            <label class="crml"><span>Signed by</span><select id="msign">${SIGNERS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div>
            <label class="crml"><span>Subject</span><input id="msubj" placeholder="Your application to teach with Mandarin Zest"></label>
            <label class="crml"><span>Message</span><textarea id="mbody" rows="8" placeholder="Hi ${esc((p.name || "").split(" ")[0])},&#10;&#10;…"></textarea></label>
            <label class="crmchk"><input type="checkbox" id="mcopy" checked> Send a copy to contact@mandarinzest.com</label>
            <p class="note" style="margin:6px 0 10px">Sent as a simple personal email, with your name and the Mandarin Zest signature at the end. It's saved in the timeline below.</p>
            <button class="btn" type="button" id="msend">Send email</button>` : ""}</section>`}
        <section class="sc"><header><h2>Files</h2><span class="note">CVs, certificates, letters · only admins can open them</span></header>
          ${isNew ? `<p class="empty">Add the person first, then their files.</p>` : `<div id="files"></div><label class="btn alt crmup">Upload a file<input type="file" id="up" multiple hidden></label>`}</section>
        <section class="sc"><header><h2>Timeline</h2></header>
          ${isNew ? `<p class="empty">Notes, emails and interviews will show here.</p>` : `
          <div class="crmadd"><select id="nk" aria-label="What happened">${Object.entries(NOTE_KINDS).filter(([k]) => k !== "file").map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>
            <textarea id="nb" rows="3" placeholder="What happened? Paste an email, write a note…" aria-label="Note"></textarea><button class="btn" type="button" id="nadd">Add to timeline</button></div>
          <div id="tl"></div>`}</section>
      </div>
    </div>`;
  const $ = (s: string) => view.querySelector(s) as HTMLElement;
  let rating = p.rating || null;
  view.querySelectorAll<HTMLButtonElement>("[data-rate]").forEach((b) => (b.onclick = () => {
    const n = Number(b.dataset.rate); rating = rating === n ? null : n;
    view.querySelectorAll<HTMLButtonElement>("[data-rate]").forEach((x) => x.setAttribute("aria-pressed", String((rating || 0) >= Number(x.dataset.rate)))); c.setDirty(true);
  }));
  view.querySelectorAll("[data-f]").forEach((el) => el.addEventListener("input", () => c.setDirty(true)));
  const collect = () => {
    const v = (k: string) => (view.querySelector(`[data-f="${k}"]`) as HTMLInputElement).value.trim();
    const row: any = { name: v("name"), kind: v("kind"), status: v("status"), summary: v("summary") || null, notes: v("notes") || null, next_step: v("next_step") || null, next_date: v("next_date") || null, rating,
      tags: v("tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
      links: v("links").split("\n").map((l) => { const [a, b] = l.includes("|") ? l.split("|") : ["", l]; return { label: a.trim(), url: (b || "").trim() }; }).filter((x) => x.url),
      updated_at: new Date().toISOString() };
    for (const [k] of FIELDS) row[k] = v(k) || null;
    if (row.email) row.email = row.email.toLowerCase();
    return row;
  };
  $("#save").onclick = async () => {
    const row = collect();
    if (!row.name) { toast("Add a name first.", true); return; }
    const old = p.status;
    const q = isNew ? sb.from("site_crm_people").insert({ ...row, created_by: me }).select("id").single() : sb.from("site_crm_people").update(row).eq("id", p.id).select("id").single();
    const { data, error } = await q;
    if (error) { toast(error.message.includes("site_crm_people_email") ? "Someone with this email is already in the CRM." : error.message, true); return; }
    if (!isNew && old !== row.status) await sb.from("site_crm_notes").insert({ person_id: p.id, kind: "note", body: `Stage: ${STAGES[old]?.[0] || old} → ${STAGES[row.status]?.[0] || row.status}`, by: me });
    c.setDirty(false); toast("Saved.");
    location.hash = "crm-" + data.id; if (!isNew) person(c, data.id);
  };
  if (isNew) return;
  // delete: two clicks, no browser dialog
  const del = $("#del") as HTMLButtonElement;
  del.onclick = async () => {
    if (!del.dataset.sure) { del.dataset.sure = "1"; del.textContent = "Click again to delete"; setTimeout(() => { del.dataset.sure = ""; del.textContent = "Delete"; }, 4000); return; }
    const paths = (p.files || []).map((f: any) => f.path);
    if (paths.length) await sb.storage.from("crm-files").remove(paths);
    const { error } = await sb.from("site_crm_people").delete().eq("id", p.id);
    if (error) { toast(error.message, true); return; }
    toast("Deleted."); location.hash = "crm";
  };
  // files
  const drawFiles = () => {
    $("#files").innerHTML = (p.files || []).length ? `<ul class="crmfiles">${p.files.map((f: any, i: number) => `<li><button type="button" class="crmopen" data-open="${i}">📄 ${esc(f.name)}</button><small>${f.size ? Math.max(1, Math.round(f.size / 1024)) + " KB · " : ""}${day(f.added_at)}</small><button type="button" class="crmx" data-rm="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`).join("")}</ul>` : `<p class="empty">No files yet.</p>`;
  };
  drawFiles();
  const saveFiles = () => sb.from("site_crm_people").update({ files: p.files, updated_at: new Date().toISOString() }).eq("id", p.id);
  $("#files").addEventListener("click", async (e) => {
    const t = e.target as HTMLElement;
    const o = t.closest<HTMLElement>("[data-open]");
    if (o) { const f = p.files[Number(o.dataset.open)]; const { data, error } = await sb.storage.from("crm-files").createSignedUrl(f.path, 120); if (error) toast(error.message, true); else window.open(data.signedUrl, "_blank", "noopener"); return; }
    const r = t.closest<HTMLButtonElement>("[data-rm]");
    if (r) {
      if (!r.dataset.sure) { r.dataset.sure = "1"; r.textContent = "Sure?"; setTimeout(() => { r.dataset.sure = ""; r.textContent = "Remove"; }, 4000); return; }
      const f = p.files[Number(r.dataset.rm)];
      await sb.storage.from("crm-files").remove([f.path]);
      p.files = p.files.filter((_: any, i: number) => i !== Number(r.dataset.rm)); await saveFiles(); drawFiles(); toast("File removed.");
    }
  });
  ($("#up") as HTMLInputElement).onchange = async (e) => {
    const files = [...((e.target as HTMLInputElement).files || [])];
    for (const file of files) {
      const safe = file.name.normalize("NFKD").replace(/[^\w.\-]+/g, "-").replace(/-+/g, "-").slice(-90);
      const path = `${p.id}/${Date.now()}-${safe}`;
      const { error } = await sb.storage.from("crm-files").upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (error) { toast(error.message, true); continue; }
      p.files = [...(p.files || []), { name: file.name, path, size: file.size, type: file.type, added_at: new Date().toISOString() }];
      await sb.from("site_crm_notes").insert({ person_id: p.id, kind: "file", body: `Added ${file.name}`, by: me });
    }
    await saveFiles(); toast(files.length > 1 ? "Files added." : "File added."); person(c, p.id);
  };
  // email
  const send = view.querySelector("#msend") as HTMLButtonElement | null;
  if (send) send.onclick = async () => {
    const subject = ($("#msubj") as HTMLInputElement).value.trim(), body = ($("#mbody") as HTMLTextAreaElement).value.trim();
    if (!subject || !body) { toast("Add a subject and a message.", true); return; }
    if (!send.dataset.sure) { send.dataset.sure = "1"; send.textContent = `Send to ${p.email}?`; setTimeout(() => { send.dataset.sure = ""; send.textContent = "Send email"; }, 5000); return; }
    send.disabled = true; send.textContent = "Sending…";
    const { data, error } = await sb.functions.invoke("crm-send", { body: { person_id: p.id, from: ($("#mfrom") as HTMLSelectElement).value, signer: ($("#msign") as HTMLSelectElement).value, subject, body, copy: ($("#mcopy") as HTMLInputElement).checked } });
    send.disabled = false; send.dataset.sure = ""; send.textContent = "Send email";
    if (error || !data?.ok) { toast(data?.error || "The email couldn't be sent.", true); return; }
    ($("#msubj") as HTMLInputElement).value = ""; ($("#mbody") as HTMLTextAreaElement).value = "";
    if (data.note) { notes = [data.note, ...notes]; drawTl(); }
    toast("Email sent.");
  };
  // timeline
  const drawTl = () => {
    $("#tl").innerHTML = notes.length ? `<ol class="crmtl">${notes.map((n) => `<li><div class="crmtlh"><b>${esc(NOTE_KINDS[n.kind] || n.kind)}</b><small>${day(n.at)}${n.by ? " · " + esc(n.by.split("@")[0]) : ""}</small></div><div class="crmtlb">${esc(n.body)}</div></li>`).join("")}</ol>` : `<p class="empty">Nothing yet.</p>`;
  };
  drawTl();
  $("#nadd").onclick = async () => {
    const body = ($("#nb") as HTMLTextAreaElement).value.trim(); if (!body) return;
    const { data, error } = await sb.from("site_crm_notes").insert({ person_id: p.id, kind: ($("#nk") as HTMLSelectElement).value, body, by: me }).select("*").single();
    if (error) { toast(error.message, true); return; }
    await sb.from("site_crm_people").update({ updated_at: new Date().toISOString() }).eq("id", p.id);
    notes = [data, ...notes]; ($("#nb") as HTMLTextAreaElement).value = ""; drawTl();
  };
}
