// Dashboard › Bootcamps › Participants (Dec 2026). People who paid through the bootcamp's Stripe links arrive by themselves
// (edge function bc-sync, every 10 minutes, or "Check Stripe now"); others can be added by hand. Archive people (one by one,
// the ticked ones, or everyone when the next cohort starts); archived people stay hidden and are never added back by Stripe.
// "Interested" lists Club members who asked to join in the app and waitlist sign-ups from 28 Dec 2026 on (site_bc_interested, site_bc_waitlist).
// Email participants or interested people from here (edge function bc-send). Data: site_bc_people, site_bc_mail.
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string; setDirty: (d: boolean) => void; bcBadge?: () => void };

// keep in step with ALIASES in supabase/functions/crm-send (bc-send uses the same list)
const ALIASES: [string, string][] = [["hello", "Hello"], ["contact", "Contact"], ["partnerships", "Partnerships"], ["marketing", "Marketing"], ["recruiting", "Recruiting"], ["internships", "Internships"]];
const SIGNERS: [string, string][] = [["both", "Antoine & Dorota"], ["antoine", "Antoine"], ["dorota", "Dorota"], ["team", "The Mandarin Zest team"]];
const STATUS: Record<string, [string, string]> = { paid: ["Paid", "#2b8a3e"], manual: ["Joined (added by hand)", "#1d5e9b"], cancelled: ["Cancelled", "#8a7f78"], refunded: ["Refunded", "#b3261e"] };
const KIND: Record<string, string> = { early: "early bird", regular: "regular", self: "Self-Study price", club: "Club price", free: "free" };
const INT: Record<string, [string, string]> = { club: ["Club member asked to join (app)", "#2b8a3e"], waitlist: ["Waitlist: this bootcamp", "#e8590c"], any: ["Waitlist: all bootcamps", "#8a6d3b"] };
const active = (p: any) => !p.archived_at && (p.status === "paid" || p.status === "manual");
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Taipei" });

export async function bcPeople(c: Ctx, slug: string) {
  const { sb, esc, toast } = c;
  const view = document.createElement("div"); c.view.innerHTML = ""; c.view.appendChild(view);
  view.innerHTML = `<p class="note">Loading…</p>`;
  const [{ data: b }, { data: rows0, error }, { data: mails0 }, { data: int0 }] = await Promise.all([
    sb.from("site_bootcamps").select("slug,title,dates_label,seats_left,early_link,regular_link").eq("slug", slug).maybeSingle(),
    sb.from("site_bc_people").select("*").eq("bootcamp", slug).order("paid_at", { ascending: true, nullsFirst: false }).order("created_at"),
    sb.from("site_bc_mail").select("*").eq("bootcamp", slug).order("at", { ascending: false }).limit(30),
    sb.rpc("site_bc_interested", { p_slug: slug }),
  ]);
  if (!b || error) { view.innerHTML = `<p class="msg">${esc(error?.message || "Bootcamp not found.")}</p>`; return; }
  let rows: any[] = rows0 || [];
  let mails: any[] = mails0 || [];
  let ints: any[] = int0 || [];
  const fresh = new Set(rows.filter((p) => p.unseen).map((p) => p.id)); // keep the "!" visible on this visit
  if (fresh.size) { await sb.from("site_bc_people").update({ unseen: false }).eq("bootcamp", slug).eq("unseen", true); c.bcBadge?.(); }
  const sel = new Set<string>(), selI = new Set<string>();
  let showArch = false, armT = 0;

  view.innerHTML = `
    <div class="bar"><a class="btn alt sm" href="#bootcamp-${esc(slug)}">← ${esc(b.title)}</a><h1>Participants</h1><span class="grow"></span>
      <button class="btn alt sm" type="button" id="sync">Check Stripe now</button>
      <button class="btn alt sm" type="button" id="copyall">Copy emails</button>
      <button class="btn sm" type="button" id="addp">+ Add someone</button></div>
    <p class="note" style="margin:-6px 0 14px">${esc(b.title)}${b.dates_label ? " · " + esc(b.dates_label) : ""}. Everyone who pays through this bootcamp's payment links is added here automatically (checked every 10 minutes). Add people who joined another way with <b>+ Add someone</b>.</p>
    <div id="kpi"></div>
    <section class="sc" id="addbox" hidden><header><h2>Add someone</h2><span class="note">for people who paid another way, Club members, guests…</span></header>
      <div class="crmrow"><label class="crml"><span>Name</span><input id="an" placeholder="Full name"></label><label class="crml"><span>Email</span><input id="ae" type="email" placeholder="name@example.com"></label>
        <label class="crml"><span>Phone / WhatsApp</span><input id="aph"></label><label class="crml"><span>How they joined</span><select id="ak"><option value="club">Club price</option><option value="regular">Paid another way</option><option value="free">Free / guest</option></select></label></div>
      <label class="crml"><span>Note</span><input id="ano" placeholder="Anything to remember"></label>
      <button class="btn" type="button" id="asave">Add to the participants</button></section>
    <section class="sc"><header><h2 id="ptitle">People</h2><span class="grow"></span><span class="note" id="selnote"></span>
      <button class="btn alt sm" type="button" id="archsel" hidden>Archive ticked</button>
      <button class="btn alt sm" type="button" id="archall">Next cohort: archive everyone</button>
      <button class="btn alt sm" type="button" id="togarch"></button></header><div id="tbl"></div></section>
    <section class="sc"><header><h2>Interested</h2><span class="note">not paid yet · from the Club app and the website's waitlist</span><span class="grow"></span><span class="note" id="selInote"></span></header><div id="itbl"></div></section>
    <div class="crmgrid">
      <section class="sc crmmail"><header><h2>Send an email</h2><span class="note">replies go to contact@mandarinzest.com</span></header>
        <div class="crmrow"><label class="crml"><span>Send to</span><select id="mto"></select></label>
          <label class="crml"><span>From</span><select id="mfrom">${ALIASES.map(([k, l]) => `<option value="${k}">${k}@mandarinzest.com · ${l}</option>`).join("")}</select></label>
          <label class="crml"><span>Signed by</span><select id="msign">${SIGNERS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div>
        <label class="crml"><span>Subject</span><input id="msubj" placeholder="Your ${esc(b.title)}: everything you need for day 1"></label>
        <label class="crml"><span>Message <small>{{first_name}} becomes each person's first name</small></span><textarea id="mbody" rows="9" placeholder="Hi {{first_name}},&#10;&#10;…"></textarea></label>
        <label class="crmchk"><input type="checkbox" id="mcopy" checked> Send one copy to contact@mandarinzest.com</label>
        <p class="note" style="margin:6px 0 10px">Each person gets their own email (nobody sees the others' addresses), with your name and the Mandarin Zest signature at the end. Archived, refunded and cancelled participants, and waitlist people who unsubscribed, are never included.</p>
        <button class="btn" type="button" id="msend">Send</button></section>
      <section class="sc"><header><h2>Emails sent</h2></header><div id="mlog"></div></section>
    </div>`;
  const $ = (s: string) => view.querySelector(s) as HTMLElement;
  const interestedOpen = () => ints.filter((p) => !p.participant && (p.kind === "club" || p.subscribed));
  const money = (p: any) => `${p.currency === "USD" ? "US$" : esc(p.currency || "") + " "}${Number(p.amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

  const draw = () => {
    const live = rows.filter((p) => !p.archived_at), arch = rows.filter((p) => p.archived_at);
    const act = rows.filter(active), paid = act.filter((p) => p.status === "paid");
    const byCur: Record<string, number> = {};
    paid.forEach((p) => { byCur[p.currency || "USD"] = (byCur[p.currency || "USD"] || 0) + Number(p.amount || 0); });
    const rev = Object.entries(byCur).map(([cur, n]) => `${cur === "USD" ? "US$" : cur + " "}${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`).join(" + ") || "–";
    const io = interestedOpen();
    $("#kpi").innerHTML = `<div class="crmpipe" style="margin-bottom:14px">
      <div class="crmst" style="--c:#2b8a3e;cursor:default"><b>${act.length}</b><span>Taking part</span></div>
      <div class="crmst" style="--c:#173f17;cursor:default"><b>${esc(rev)}</b><span>Paid (this cohort)</span></div>
      <div class="crmst" style="--c:#e8590c;cursor:default"><b>${b.seats_left ?? "–"}</b><span>Seats left on the website</span></div>
      <div class="crmst" style="--c:#8a6d3b;cursor:default"><b>${io.length}</b><span>Interested, not paid yet</span></div></div>`;

    const list = showArch ? arch : live;
    $("#ptitle").textContent = showArch ? `Archived (${arch.length})` : "People";
    $("#togarch").textContent = showArch ? "← Back to this cohort" : `Show archived (${arch.length})`;
    $("#archall").hidden = showArch || !live.length;
    $("#tbl").innerHTML = list.length ? `<div class="tbl"><table class="crmt bcpt"><tr><th>${showArch ? "" : `<input type="checkbox" id="selall" aria-label="Select everyone">`}</th><th>Name</th><th>Paid</th><th>Status</th><th>Answers · note</th><th></th></tr>
      ${list.map((p) => `<tr class="${fresh.has(p.id) ? "crmnew" : ""}${p.archived_at ? " bcarch" : ""}">
        <td>${showArch ? "" : `<input type="checkbox" data-sel="${p.id}" ${sel.has(p.id) ? "checked" : ""}>`}</td>
        <td>${fresh.has(p.id) ? `<span class="crmbang" title="New since your last visit">!</span>` : ""}<b>${esc(p.name || "(no name)")}</b><br><small>${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : "no email"}${p.phone ? " · " + esc(p.phone) : ""}</small></td>
        <td>${p.amount != null ? `<b>${money(p)}</b>` : "–"}<br><small>${esc(KIND[p.price_kind] || p.price_kind || "")}${p.promo ? " · " + esc(p.promo) : ""}${p.paid_at ? " · " + day(p.paid_at) : ""}${p.source === "manual" ? " · added by hand" : p.source === "app" ? " · in the app" : ""}${p.welcome_status === "sent" ? " · welcome email sent" : /^failed/.test(p.welcome_status || "") ? " · welcome email failed" : ""}</small></td>
        <td><select data-st="${p.id}" style="--c:${STATUS[p.status]?.[1]}">${Object.entries(STATUS).filter(([k]) => p.source !== "manual" ? k !== "manual" : k !== "paid" && k !== "refunded").map(([k, [l]]) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${l}</option>`).join("")}</select>${p.archived_at ? `<br><small>archived ${day(p.archived_at)}</small>` : ""}</td>
        <td>${(p.answers || []).map((a: any) => `<small>${esc(a.q)}:</small> ${esc(a.a)}<br>`).join("")}<input class="bcnote" data-note="${p.id}" value="${esc(p.note || "")}" placeholder="Add a note"></td>
        <td class="bcact">${p.archived_at ? `<button class="crmx ok" type="button" data-restore="${p.id}">Restore</button>${p.source === "manual" ? `<button class="crmx" type="button" data-del="${p.id}">Delete</button>` : ""}` : `<button class="crmx" type="button" data-arch="${p.id}">Archive</button>`}</td></tr>`).join("")}</table></div>`
      : showArch ? `<p class="empty">Nobody archived.</p>` : `<p class="empty">Nobody yet. People who pay through ${b.early_link || b.regular_link ? "this bootcamp's payment links" : "the payment links (add them on the bootcamp's page first)"} will appear here.</p>`;
    const n = [...sel].filter((id) => live.find((p) => p.id === id)).length;
    $("#selnote").textContent = showArch ? "" : n ? `${n} ticked` : "";
    $("#archsel").hidden = showArch || !n;

    $("#itbl").innerHTML = ints.length ? `<div class="tbl"><table class="crmt bcpt"><tr><th><input type="checkbox" id="selallI" aria-label="Select all interested"></th><th>Name</th><th>How</th><th>When</th><th></th></tr>
      ${ints.map((p) => { const ok = !p.participant && (p.kind === "club" || p.subscribed); return `<tr${ok ? "" : ` class="bcarch"`}>
        <td>${ok ? `<input type="checkbox" data-seli="${esc(p.email)}" ${selI.has(p.email) ? "checked" : ""}>` : ""}</td>
        <td><b>${esc(p.name || p.email.split("@")[0])}</b><br><small><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></small></td>
        <td><span class="crmpill" style="--c:${INT[p.kind][1]}">${INT[p.kind][0]}</span>${p.participant ? ` <span class="crmpill" style="--c:#2b8a3e">Taking part</span>` : ""}${p.kind !== "club" && !p.subscribed ? ` <span class="crmpill" style="--c:#8a7f78">Unsubscribed</span>` : ""}</td>
        <td><small>${p.at ? day(p.at) : ""}</small></td>
        <td>${p.participant ? "" : `<button class="crmx ok" type="button" data-join="${esc(p.email)}">Add to participants</button>`}</td></tr>`; }).join("")}</table></div>`
      : `<p class="empty">Nobody yet. Club members can ask to join from the app, and visitors can join the waitlist on the bootcamp's page.</p>`;
    const ni = [...selI].filter((e) => io.find((p) => p.email === e)).length;
    $("#selInote").textContent = ni ? `${ni} ticked` : "";

    const mto = $("#mto") as HTMLSelectElement, keep = mto.value;
    mto.innerHTML = `<option value="all">Everyone taking part (${act.filter((p) => p.email).length})</option>${n ? `<option value="sel">Ticked participants (${n})</option>` : ""}
      <option value="iall">Everyone interested, not paid yet (${io.length})</option>${ni ? `<option value="isel">Ticked interested people (${ni})</option>` : ""}`;
    mto.value = [...mto.options].some((o) => o.value === keep) ? keep : n ? "sel" : ni ? "isel" : "all";
    $("#mlog").innerHTML = mails.length ? `<ol class="crmtl">${mails.map((m) => `<li><div class="crmtlh"><b>${esc(m.subject)}</b><small>${day(m.at)} · to ${m.sent_n} ${m.audience === "interested" ? "interested" : "participant" + (m.sent_n > 1 ? "s" : "")} · ${esc(m.sender || "")}</small></div><div class="crmtlb">${esc(m.body)}</div></li>`).join("")}</ol>` : `<p class="empty">No emails yet.</p>`;
  };
  draw();

  const save = async (id: string, patch: any, msg = "Saved") => {
    const { error } = await sb.from("site_bc_people").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast(error.message, true); return false; }
    Object.assign(rows.find((p) => p.id === id), patch); toast(msg); return true;
  };
  const refreshInts = async () => { const { data } = await sb.rpc("site_bc_interested", { p_slug: slug }); if (data) ints = data; };
  const archive = async (ids: string[]) => {
    if (!ids.length) return;
    const at = new Date().toISOString();
    const { error } = await sb.from("site_bc_people").update({ archived_at: at, unseen: false, updated_at: at }).in("id", ids);
    if (error) return toast(error.message, true);
    rows.forEach((p) => { if (ids.includes(p.id)) p.archived_at = at; }); ids.forEach((id) => sel.delete(id));
    await refreshInts(); draw(); toast(`Archived ${ids.length} ${ids.length > 1 ? "people" : "person"}`); c.bcBadge?.();
  };
  const two = (el: HTMLElement, label: string, again: string) => {
    if (el.dataset.sure) return true;
    el.dataset.sure = "1"; el.textContent = again; setTimeout(() => { el.dataset.sure = ""; el.textContent = label; }, 4000); return false;
  };

  view.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === "selall") { rows.filter((p) => !p.archived_at).forEach((p) => (t.checked ? sel.add(p.id) : sel.delete(p.id))); draw(); }
    if (t.id === "selallI") { interestedOpen().forEach((p) => (t.checked ? selI.add(p.email) : selI.delete(p.email))); draw(); }
    if (t.dataset.sel) { t.checked ? sel.add(t.dataset.sel) : sel.delete(t.dataset.sel); draw(); }
    if (t.dataset.seli) { t.checked ? selI.add(t.dataset.seli) : selI.delete(t.dataset.seli); draw(); }
    if (t.dataset.st) { save(t.dataset.st, { status: t.value }).then(draw); }
    if (t.dataset.note !== undefined) save(t.dataset.note, { note: t.value.trim() || null });
  });
  view.addEventListener("click", async (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("#addp")) { $("#addbox").hidden = !$("#addbox").hidden; ($("#an") as HTMLInputElement).focus(); }
    if (t.closest("#togarch")) { showArch = !showArch; draw(); }
    const ar = t.closest<HTMLElement>("[data-arch]"); if (ar) archive([ar.dataset.arch!]);
    if (t.closest("#archsel")) archive([...sel].filter((id) => rows.find((p) => p.id === id && !p.archived_at)));
    const all = t.closest<HTMLElement>("#archall");
    if (all) {
      const live = rows.filter((p) => !p.archived_at).map((p) => p.id);
      if (!two(all, "Next cohort: archive everyone", `Click again to archive all ${live.length}`)) return;
      all.dataset.sure = ""; all.textContent = "Next cohort: archive everyone"; archive(live);
    }
    const rs = t.closest<HTMLElement>("[data-restore]");
    if (rs && (await save(rs.dataset.restore!, { archived_at: null }, "Restored"))) { await refreshInts(); draw(); }
    const del = t.closest<HTMLElement>("[data-del]");
    if (del) {
      if (!two(del, "Delete", "Click again")) return;
      const { error } = await sb.from("site_bc_people").delete().eq("id", del.dataset.del);
      if (error) return toast(error.message, true);
      rows = rows.filter((p) => p.id !== del.dataset.del); draw(); toast("Deleted");
    }
    const jn = t.closest<HTMLElement>("[data-join]");
    if (jn) {
      const p = ints.find((x) => x.email === jn.dataset.join);
      const { data, error } = await sb.from("site_bc_people").insert({ bootcamp: slug, name: p?.name || null, email: p?.email, status: "manual", source: "manual", price_kind: p?.kind === "club" ? "club" : "regular", note: `From the ${p?.kind === "club" ? "Club app request" : "waitlist"}`, unseen: false }).select("*").single();
      if (error) return toast(error.message, true);
      rows.push(data); if (p) p.participant = true; selI.delete(jn.dataset.join!); draw(); toast("Added to the participants");
    }
    if (t.closest("#asave")) {
      const g = (s: string) => ($(s) as HTMLInputElement).value.trim();
      if (!g("#an") && !g("#ae")) return toast("Add a name or an email.", true);
      if (g("#ae") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g("#ae"))) return toast("That email doesn't look right.", true);
      const { data, error } = await sb.from("site_bc_people").insert({ bootcamp: slug, name: g("#an") || null, email: g("#ae").toLowerCase() || null, phone: g("#aph") || null, note: g("#ano") || null,
        status: "manual", source: "manual", price_kind: g("#ak"), unseen: false }).select("*").single();
      if (error) return toast(error.message, true);
      rows.push(data); ["#an", "#ae", "#aph", "#ano"].forEach((s) => (($(s) as HTMLInputElement).value = "")); $("#addbox").hidden = true; await refreshInts(); draw(); toast("Added");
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
      const ids = to === "all" || to === "sel" ? rows.filter((p) => active(p) && p.email && (to === "all" || sel.has(p.id))).map((p) => p.id) : [];
      const emails = to === "iall" || to === "isel" ? interestedOpen().filter((p) => to === "iall" || selI.has(p.email)).map((p) => p.email) : [];
      const n = ids.length || emails.length;
      const subject = ($("#msubj") as HTMLInputElement).value.trim(), body = ($("#mbody") as HTMLTextAreaElement).value.trim();
      if (!n) return toast("Nobody to send to yet.", true);
      if (!subject || !body) return toast("Add a subject and a message.", true);
      if (!send.dataset.sure) { send.dataset.sure = "1"; send.textContent = `Click again to send to ${n} ${n > 1 ? "people" : "person"}`; armT = window.setTimeout(() => { send.dataset.sure = ""; send.textContent = "Send"; }, 6000); return; }
      clearTimeout(armT); send.disabled = true; send.textContent = "Sending…";
      const { data, error } = await sb.functions.invoke("bc-send", { body: { bootcamp: slug, bootcamp_title: b.title, ids, emails, from: ($("#mfrom") as HTMLSelectElement).value, signer: ($("#msign") as HTMLSelectElement).value, subject, body, copy: ($("#mcopy") as HTMLInputElement).checked } });
      send.disabled = false; send.dataset.sure = ""; send.textContent = "Send";
      if (error || !data?.ok) return toast(data?.error || error?.message || "The email wasn't sent.", true);
      if (data.log) mails.unshift(data.log);
      ($("#msubj") as HTMLInputElement).value = ""; ($("#mbody") as HTMLTextAreaElement).value = ""; sel.clear(); selI.clear(); draw();
      toast(`Sent to ${data.sent} ${data.sent > 1 ? "people" : "person"}`);
    }
  });
}
