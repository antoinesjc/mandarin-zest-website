// Dashboard › Bootcamps › Participants (Dec 2026). People who paid through the bootcamp's Stripe links arrive by themselves
// (edge function bc-sync, every 10 minutes, or "Check Stripe now"); others can be added by hand. Email everyone or a
// selection from here (edge function bc-send); every email sent is listed under "Emails sent". Data: site_bc_people, site_bc_mail.
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string; setDirty: (d: boolean) => void; bcBadge?: () => void };

// keep in step with ALIASES in supabase/functions/crm-send (bc-send uses the same list)
const ALIASES: [string, string][] = [["hello", "Hello"], ["contact", "Contact"], ["partnerships", "Partnerships"], ["marketing", "Marketing"], ["recruiting", "Recruiting"], ["internships", "Internships"]];
const SIGNERS: [string, string][] = [["both", "Antoine & Dorota"], ["antoine", "Antoine"], ["dorota", "Dorota"], ["team", "The Mandarin Zest team"]];
const STATUS: Record<string, [string, string]> = { paid: ["Paid", "#2b8a3e"], manual: ["Joined (added by hand)", "#1d5e9b"], cancelled: ["Cancelled", "#8a7f78"], refunded: ["Refunded", "#b3261e"] };
const KIND: Record<string, string> = { early: "early bird", regular: "regular", club: "Club price", free: "free" };
const active = (p: any) => p.status === "paid" || p.status === "manual";
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Taipei" });

export async function bcPeople(c: Ctx, slug: string) {
  const { sb, esc, toast } = c;
  const view = document.createElement("div"); c.view.innerHTML = ""; c.view.appendChild(view);
  view.innerHTML = `<p class="note">Loading…</p>`;
  const [{ data: b }, { data: rows0, error }, { data: mails0 }] = await Promise.all([
    sb.from("site_bootcamps").select("slug,title,dates_label,seats_left,early_link,regular_link").eq("slug", slug).maybeSingle(),
    sb.from("site_bc_people").select("*").eq("bootcamp", slug).order("paid_at", { ascending: true, nullsFirst: false }).order("created_at"),
    sb.from("site_bc_mail").select("*").eq("bootcamp", slug).order("at", { ascending: false }).limit(30),
  ]);
  if (!b || error) { view.innerHTML = `<p class="msg">${esc(error?.message || "Bootcamp not found.")}</p>`; return; }
  let rows: any[] = rows0 || [];
  let mails: any[] = mails0 || [];
  const fresh = new Set(rows.filter((p) => p.unseen).map((p) => p.id)); // keep the "!" visible on this visit
  if (fresh.size) { await sb.from("site_bc_people").update({ unseen: false }).eq("bootcamp", slug).eq("unseen", true); c.bcBadge?.(); }
  const sel = new Set<string>();
  let armT = 0; // the "click again to send" timer

  view.innerHTML = `
    <div class="bar"><a class="btn alt sm" href="#bootcamp-${esc(slug)}">← ${esc(b.title)}</a><h1>Participants</h1><span class="grow"></span>
      <button class="btn alt sm" type="button" id="sync">Check Stripe now</button>
      <button class="btn alt sm" type="button" id="copyall">Copy emails</button>
      <button class="btn sm" type="button" id="addp">+ Add someone</button></div>
    <p class="note" style="margin:-6px 0 14px">${esc(b.title)}${b.dates_label ? " · " + esc(b.dates_label) : ""}. Everyone who pays through this bootcamp's payment links on the website is added here automatically (checked every 10 minutes). Add people who joined another way with <b>+ Add someone</b>.</p>
    <div id="kpi"></div>
    <section class="sc" id="addbox" hidden><header><h2>Add someone</h2><span class="note">for people who paid another way, Club members, guests…</span></header>
      <div class="crmrow"><label class="crml"><span>Name</span><input id="an" placeholder="Full name"></label><label class="crml"><span>Email</span><input id="ae" type="email" placeholder="name@example.com"></label>
        <label class="crml"><span>Phone / WhatsApp</span><input id="aph"></label><label class="crml"><span>How they joined</span><select id="ak"><option value="club">Club price</option><option value="regular">Paid another way</option><option value="free">Free / guest</option></select></label></div>
      <label class="crml"><span>Note</span><input id="ano" placeholder="Anything to remember"></label>
      <button class="btn" type="button" id="asave">Add to the participants</button></section>
    <section class="sc"><header><h2>People</h2><span class="note" id="selnote"></span></header><div id="tbl"></div></section>
    <div class="crmgrid">
      <section class="sc crmmail"><header><h2>Email participants</h2><span class="note">replies go to contact@mandarinzest.com</span></header>
        <div class="crmrow"><label class="crml"><span>Send to</span><select id="mto"><option value="all">Everyone taking part</option><option value="sel">Only the people I tick above</option></select></label>
          <label class="crml"><span>From</span><select id="mfrom">${ALIASES.map(([k, l]) => `<option value="${k}">${k}@mandarinzest.com · ${l}</option>`).join("")}</select></label>
          <label class="crml"><span>Signed by</span><select id="msign">${SIGNERS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div>
        <label class="crml"><span>Subject</span><input id="msubj" placeholder="Your ${esc(b.title)}: everything you need for day 1"></label>
        <label class="crml"><span>Message <small>{{first_name}} becomes each person's first name</small></span><textarea id="mbody" rows="9" placeholder="Hi {{first_name}},&#10;&#10;…"></textarea></label>
        <label class="crmchk"><input type="checkbox" id="mcopy" checked> Send one copy to contact@mandarinzest.com</label>
        <p class="note" style="margin:6px 0 10px">Each person gets their own email (nobody sees the others' addresses), with your name and the Mandarin Zest signature at the end. Refunded and cancelled people are never included.</p>
        <button class="btn" type="button" id="msend">Send</button></section>
      <section class="sc"><header><h2>Emails sent</h2></header><div id="mlog"></div></section>
    </div>`;
  const $ = (s: string) => view.querySelector(s) as HTMLElement;

  const draw = () => {
    const act = rows.filter(active), paid = rows.filter((p) => p.status === "paid");
    const byCur: Record<string, number> = {};
    paid.forEach((p) => { byCur[p.currency || "USD"] = (byCur[p.currency || "USD"] || 0) + Number(p.amount || 0); });
    const rev = Object.entries(byCur).map(([cur, n]) => `${cur === "USD" ? "US$" : cur + " "}${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`).join(" + ") || "–";
    $("#kpi").innerHTML = `<div class="crmpipe" style="margin-bottom:14px">
      <div class="crmst" style="--c:#2b8a3e;cursor:default"><b>${act.length}</b><span>Taking part</span></div>
      <div class="crmst" style="--c:#173f17;cursor:default"><b>${esc(rev)}</b><span>Paid through Stripe</span></div>
      <div class="crmst" style="--c:#e8590c;cursor:default"><b>${b.seats_left ?? "–"}</b><span>Seats left on the website</span></div>
      ${rows.length - act.length ? `<div class="crmst" style="--c:#8a7f78;cursor:default"><b>${rows.length - act.length}</b><span>Refunded or cancelled</span></div>` : ""}</div>`;
    $("#tbl").innerHTML = rows.length ? `<div class="tbl"><table class="crmt bcpt"><tr><th><input type="checkbox" id="selall" aria-label="Select everyone"></th><th>Name</th><th>Paid</th><th>Status</th><th>Answers · note</th><th></th></tr>
      ${rows.map((p) => `<tr data-p="${p.id}" class="${fresh.has(p.id) ? "crmnew" : ""}">
        <td><input type="checkbox" data-sel="${p.id}" ${sel.has(p.id) ? "checked" : ""} ${active(p) ? "" : "disabled"}></td>
        <td>${fresh.has(p.id) ? `<span class="crmbang" title="New since your last visit">!</span>` : ""}<b>${esc(p.name || "(no name)")}</b><br><small>${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : "no email"}${p.phone ? " · " + esc(p.phone) : ""}</small></td>
        <td>${p.amount != null ? `<b>${p.currency === "USD" ? "US$" : esc(p.currency || "") + " "}${Number(p.amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}</b>` : "–"}<br><small>${esc(KIND[p.price_kind] || p.price_kind || "")}${p.promo ? " · " + esc(p.promo) : ""}${p.paid_at ? " · " + day(p.paid_at) : ""}${p.source === "manual" ? " · added by hand" : ""}</small></td>
        <td><select data-st="${p.id}" style="--c:${STATUS[p.status]?.[1]}">${Object.entries(STATUS).filter(([k]) => p.source === "stripe" ? k !== "manual" : k !== "paid" && k !== "refunded").map(([k, [l]]) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></td>
        <td>${(p.answers || []).map((a: any) => `<small>${esc(a.q)}:</small> ${esc(a.a)}<br>`).join("")}<input class="bcnote" data-note="${p.id}" value="${esc(p.note || "")}" placeholder="Add a note"></td>
        <td>${p.source === "manual" ? `<button class="crmx" type="button" data-del="${p.id}">Remove</button>` : ""}</td></tr>`).join("")}</table></div>`
      : `<p class="empty">Nobody yet. People who pay through ${b.early_link || b.regular_link ? "this bootcamp's payment links" : "the payment links (add them on the bootcamp's page first)"} will appear here.</p>`;
    const n = [...sel].filter((id) => rows.find((p) => p.id === id && active(p))).length;
    $("#selnote").textContent = n ? `${n} ticked` : "Tick people to email only them";
    ($("#mto") as HTMLSelectElement).value = n ? "sel" : "all";
    $("#mlog").innerHTML = mails.length ? `<ol class="crmtl">${mails.map((m) => `<li><div class="crmtlh"><b>${esc(m.subject)}</b><small>${day(m.at)} · to ${m.sent_n} · ${esc(m.sender || "")}</small></div><div class="crmtlb">${esc(m.body)}</div></li>`).join("")}</ol>` : `<p class="empty">No emails yet.</p>`;
  };
  draw();

  const save = async (id: string, patch: any) => {
    const { error } = await sb.from("site_bc_people").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return toast(error.message, true);
    Object.assign(rows.find((p) => p.id === id), patch); toast("Saved");
  };
  view.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === "selall") { rows.filter(active).forEach((p) => (t.checked ? sel.add(p.id) : sel.delete(p.id))); draw(); }
    if (t.dataset.sel) { t.checked ? sel.add(t.dataset.sel) : sel.delete(t.dataset.sel); draw(); }
    if (t.dataset.st) { save(t.dataset.st, { status: t.value }).then(draw); }
    if (t.dataset.note !== undefined) save(t.dataset.note, { note: t.value.trim() || null });
  });
  view.addEventListener("click", async (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("#addp")) { $("#addbox").hidden = !$("#addbox").hidden; ($("#an") as HTMLInputElement).focus(); }
    if (t.closest("#asave")) {
      const g = (s: string) => ($(s) as HTMLInputElement).value.trim();
      if (!g("#an") && !g("#ae")) return toast("Add a name or an email.", true);
      if (g("#ae") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g("#ae"))) return toast("That email doesn't look right.", true);
      const { data, error } = await sb.from("site_bc_people").insert({ bootcamp: slug, name: g("#an") || null, email: g("#ae").toLowerCase() || null, phone: g("#aph") || null, note: g("#ano") || null,
        status: "manual", source: "manual", price_kind: g("#ak"), unseen: false }).select("*").single();
      if (error) return toast(error.message, true);
      rows.push(data); ["#an", "#ae", "#aph", "#ano"].forEach((s) => (($(s) as HTMLInputElement).value = "")); $("#addbox").hidden = true; draw(); toast("Added");
    }
    const del = t.closest<HTMLElement>("[data-del]");
    if (del) {
      if (!del.dataset.sure) { del.dataset.sure = "1"; del.textContent = "Click again"; setTimeout(() => { del.dataset.sure = ""; del.textContent = "Remove"; }, 4000); return; }
      const { error } = await sb.from("site_bc_people").delete().eq("id", del.dataset.del);
      if (error) return toast(error.message, true);
      rows = rows.filter((p) => p.id !== del.dataset.del); sel.delete(del.dataset.del!); draw(); toast("Removed");
    }
    if (t.closest("#copyall")) {
      const list = rows.filter((p) => active(p) && p.email).map((p) => p.email).join(", ");
      if (!list) return toast("No email addresses yet.", true);
      await navigator.clipboard.writeText(list).then(() => toast("Emails copied"), () => toast(list));
    }
    if (t.closest("#sync")) {
      const btn = t.closest("#sync") as HTMLButtonElement; btn.disabled = true; btn.textContent = "Checking…";
      const { data, error } = await sb.functions.invoke("bc-sync", { body: {} });
      btn.disabled = false; btn.textContent = "Check Stripe now";
      if (error || !data?.ok) return toast(data?.error || error?.message || "Couldn't reach Stripe.", true);
      if (!data.added && !data.updated) return toast("Up to date: nobody new.");
      toast(`${data.added} new, ${data.updated} updated`); bcPeople(c, slug);
    }
    const send = t.closest<HTMLButtonElement>("#msend");
    if (send) {
      const to = ($("#mto") as HTMLSelectElement).value;
      const ids = (to === "sel" ? rows.filter((p) => sel.has(p.id)) : rows).filter((p) => active(p) && p.email).map((p) => p.id);
      const subject = ($("#msubj") as HTMLInputElement).value.trim(), body = ($("#mbody") as HTMLTextAreaElement).value.trim();
      if (!ids.length) return toast(to === "sel" ? "Tick at least one person (with an email)." : "Nobody with an email address yet.", true);
      if (!subject || !body) return toast("Add a subject and a message.", true);
      if (!send.dataset.sure) { send.dataset.sure = "1"; send.textContent = `Click again to send to ${ids.length} ${ids.length > 1 ? "people" : "person"}`; armT = window.setTimeout(() => { send.dataset.sure = ""; send.textContent = "Send"; }, 6000); return; }
      clearTimeout(armT); send.disabled = true; send.textContent = "Sending…";
      const { data, error } = await sb.functions.invoke("bc-send", { body: { bootcamp: slug, bootcamp_title: b.title, ids, from: ($("#mfrom") as HTMLSelectElement).value, signer: ($("#msign") as HTMLSelectElement).value, subject, body, copy: ($("#mcopy") as HTMLInputElement).checked } });
      send.disabled = false; send.dataset.sure = ""; send.textContent = "Send";
      if (error || !data?.ok) return toast(data?.error || error?.message || "The email wasn't sent.", true);
      if (data.log) mails.unshift(data.log);
      ($("#msubj") as HTMLInputElement).value = ""; ($("#mbody") as HTMLTextAreaElement).value = ""; sel.clear(); draw();
      toast(`Sent to ${data.sent} ${data.sent > 1 ? "people" : "person"}`);
    }
  });
}
