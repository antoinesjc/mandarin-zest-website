// Dashboard › Trials (Dec 2026): the US$2.50 Club trial sessions. Bookings come from Stripe (edge function trial-sync, every
// 10 minutes, or "Check Stripe now"), grouped by the Club session they were booked for, with problems flagged (a second
// trial, no session at that time, missing details) and who became a member since. Email trial people from here (trial-send).
// The Google Apps Script "trial-bookings" still adds people to the calendar and sends the booking and 謝謝 emails.
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string; setDirty: (d: boolean) => void; trBadge?: () => void };

const ALIASES: [string, string][] = [["hello", "Hello"], ["contact", "Contact"], ["marketing", "Marketing"], ["partnerships", "Partnerships"]];
const SIGNERS: [string, string][] = [["both", "Antoine & Dorota"], ["antoine", "Antoine"], ["dorota", "Dorota"], ["team", "The Mandarin Zest team"]];
const PROBLEM: Record<string, string> = { repeat: "Second trial: not invited, refund it", "no-session": "No Club session at that time: invite by hand or refund", check: "Missing session time or email: check by hand" };
const SEATS = 6;
const tw = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Taipei", ...o });
const day = (d: string) => tw(d, { day: "numeric", month: "short", year: "numeric" });

export async function trialsView(c: Ctx) {
  const { sb, esc, toast } = c;
  const view = document.createElement("div"); c.view.innerHTML = ""; c.view.appendChild(view);
  view.innerHTML = `<p class="note">Loading…</p>`;
  const [{ data: rows0, error }, { data: mails0 }] = await Promise.all([sb.rpc("site_trials_list"), sb.from("site_trial_mail").select("*").order("at", { ascending: false }).limit(30)]);
  if (error) { view.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  let rows: any[] = rows0 || [];
  let mails: any[] = mails0 || [];
  const fresh = new Set(rows.filter((t) => t.unseen).map((t) => t.session_id));
  if (fresh.size) { await sb.from("site_trials").update({ unseen: false }).eq("unseen", true); c.trBadge?.(); }
  const sel = new Set<string>();
  const up0 = (t: any) => t.session_start && new Date(t.session_start).getTime() > Date.now() - 2 * 3600e3;
  let tab = rows.some((t) => !t.archived_at && t.problem && !t.refunded) ? "problems" : rows.some((t) => !t.archived_at && up0(t)) ? "upcoming" : "past", armT = 0;

  view.innerHTML = `
    <div class="bar"><h1>Club trials</h1><span class="grow"></span>
      <button class="btn alt sm" type="button" id="sync">Check Stripe now</button>
      <button class="btn alt sm" type="button" id="copyall">Copy emails</button></div>
    <p class="note" style="margin:-6px 0 14px">One live Club session for US$2.50, one per person, ${SEATS} trial seats per session. Bookings show up here within 10 minutes of paying. The booking script still adds people to the session in the Club calendar and sends the "You're booked" and 謝謝 emails.</p>
    <div id="kpi"></div>
    <section class="sc"><header><div class="crmpipesel" id="tabs"></div><span class="grow"></span><span class="note" id="selnote"></span>
      <button class="btn alt sm" type="button" id="archsel" hidden>Archive ticked</button></header><div id="list"></div></section>
    <div class="crmgrid">
      <section class="sc crmmail"><header><h2>Send an email</h2><span class="note">replies go to contact@mandarinzest.com</span></header>
        <div class="crmrow"><label class="crml"><span>Send to</span><select id="mto"></select></label>
          <label class="crml"><span>From</span><select id="mfrom">${ALIASES.map(([k, l]) => `<option value="${k}">${k}@mandarinzest.com · ${l}</option>`).join("")}</select></label>
          <label class="crml"><span>Signed by</span><select id="msign">${SIGNERS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div>
        <label class="crml"><span>Subject</span><input id="msubj" placeholder="How was your first Club session?"></label>
        <label class="crml"><span>Message <small>{{first_name}} becomes each person's first name</small></span><textarea id="mbody" rows="9" placeholder="Hi {{first_name}},&#10;&#10;…"></textarea></label>
        <label class="crmchk"><input type="checkbox" id="mcopy" checked> Send one copy to contact@mandarinzest.com</label>
        <p class="note" style="margin:6px 0 10px">Each person gets their own email, once even if they booked twice, with your name and the Mandarin Zest signature. Refunded bookings are never included.</p>
        <button class="btn" type="button" id="msend">Send</button></section>
      <section class="sc"><header><h2>Emails sent</h2></header><div id="mlog"></div></section>
    </div>`;
  const $ = (s: string) => view.querySelector(s) as HTMLElement;
  const live = () => rows.filter((t) => !t.archived_at);
  const now = Date.now();
  const isUp = (t: any) => t.session_start && new Date(t.session_start).getTime() > now - 2 * 3600e3;
  const filtered = () => {
    if (tab === "archived") return rows.filter((t) => t.archived_at);
    const l = live();
    if (tab === "upcoming") return l.filter(isUp);
    if (tab === "past") return l.filter((t) => !isUp(t));
    if (tab === "problems") return l.filter((t) => t.problem && !t.refunded);
    return l;
  };
  const notMember = (t: any) => !t.member_tier;

  const draw = () => {
    const l = live(), sold = l.filter((t) => !t.refunded);
    const people = new Map<string, any>(); sold.forEach((t) => t.email && people.set(t.email.toLowerCase(), t));
    const members = [...people.values()].filter((t) => t.member_tier);
    const last30 = sold.filter((t) => new Date(t.paid_at).getTime() > now - 30 * 864e5).length;
    const up = sold.filter(isUp).length, probs = l.filter((t) => t.problem && !t.refunded).length;
    $("#kpi").innerHTML = `<div class="crmpipe" style="margin-bottom:14px">
      <div class="crmst" style="--c:#173f17;cursor:default"><b>${sold.length}</b><span>Trials sold</span></div>
      <div class="crmst" style="--c:#2b8a3e;cursor:default"><b>${last30}</b><span>Last 30 days</span></div>
      <div class="crmst" style="--c:#e8590c;cursor:default"><b>${up}</b><span>Booked, coming up</span></div>
      <div class="crmst" style="--c:#1d5e9b;cursor:default"><b>${members.length}${people.size ? ` <small style="font-size:15px">(${Math.round((100 * members.length) / people.size)}%)</small>` : ""}</b><span>Became members</span></div>
      <div class="crmst" style="--c:${probs ? "#b3261e" : "#8a7f78"};cursor:default"><b>${probs}</b><span>Problems to fix</span></div></div>`;
    const counts: Record<string, number> = { upcoming: l.filter(isUp).length, past: l.filter((t) => !isUp(t)).length, problems: probs, all: l.length, archived: rows.length - l.length };
    $("#tabs").innerHTML = [["upcoming", "Coming up"], ["past", "Past"], ["problems", "Problems"], ["all", "All"], ["archived", "Archived"]].map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${tab === k}">${n} (${counts[k]})</button>`).join("");

    const list = filtered();
    const groups = new Map<string, any[]>();
    list.forEach((t) => { const k = t.session_start || "none"; groups.set(k, [...(groups.get(k) || []), t]); });
    const keys = [...groups.keys()].sort((a, b) => (tab === "upcoming" ? a.localeCompare(b) : b.localeCompare(a)));
    $("#list").innerHTML = list.length ? keys.map((k) => {
      const g = groups.get(k)!, s = g[0], taken = g.filter((t) => !t.refunded && t.problem !== "repeat").length;
      return `<div class="trg"><div class="trh"><b>${k === "none" ? "No session time" : tw(k, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) + " · " + tw(k, { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase() + " Taiwan"}</b>
        <span>${esc(s.session_title || "")}${s.host ? " · with " + esc(s.host) : ""}</span><span class="grow"></span>${k !== "none" ? `<span class="crmpill" style="--c:${taken >= SEATS ? "#b3261e" : "#2b8a3e"}">${taken}/${SEATS} trial seats</span>` : ""}</div>
        <div class="tbl"><table class="crmt bcpt">${g.map((t) => `<tr class="${fresh.has(t.session_id) ? "crmnew" : ""}${t.archived_at || t.refunded ? " bcarch" : ""}">
          <td style="width:28px">${t.archived_at ? "" : `<input type="checkbox" data-sel="${t.session_id}" ${sel.has(t.session_id) ? "checked" : ""}>`}</td>
          <td>${fresh.has(t.session_id) ? `<span class="crmbang">!</span>` : ""}<b>${esc(t.name || "(no name)")}</b><br><small>${t.email ? `<a href="mailto:${esc(t.email)}">${esc(t.email)}</a>` : "no email"}${t.tz ? " · " + esc(t.tz.replace(/_/g, " ")) : ""}</small></td>
          <td><small>paid ${day(t.paid_at)}${t.amount != null ? ` · ${t.currency === "USD" ? "US$" : esc(t.currency) + " "}${Number(t.amount).toFixed(2)}` : ""}</small></td>
          <td>${t.refunded ? `<span class="crmpill" style="--c:#8a7f78">Refunded</span>` : t.problem ? `<span class="crmpill" style="--c:#b3261e">${esc(PROBLEM[t.problem] || t.problem)}</span>` : ""}
            ${t.member_tier ? `<span class="crmpill" style="--c:#1d5e9b">${t.member_active ? "" : "was "}${t.member_tier === "self" ? "Self-Study" : "Club"} member${t.member_plan ? " · " + esc(t.member_plan) : ""}</span>` : ""}</td>
          <td><input class="bcnote" data-note="${t.session_id}" value="${esc(t.note || "")}" placeholder="Add a note"></td>
          <td class="bcact">${t.archived_at ? `<button class="crmx ok" type="button" data-restore="${t.session_id}">Restore</button>` : `<button class="crmx" type="button" data-arch="${t.session_id}">Archive</button>`}</td></tr>`).join("")}</table></div></div>`;
    }).join("") : `<p class="empty">${tab === "upcoming" ? "No trial bookings coming up." : tab === "problems" ? "No problems. 👍" : "Nothing here."}</p>`;
    const n = [...sel].filter((id) => l.find((t) => t.session_id === id)).length;
    $("#selnote").textContent = n ? `${n} ticked` : "";
    $("#archsel").hidden = !n;

    const nonMem = [...people.values()].filter(notMember).length;
    const shown = new Set(filtered().filter((t) => !t.archived_at && !t.refunded && t.email).map((t) => t.email.toLowerCase())).size;
    const mto = $("#mto") as HTMLSelectElement, keep = mto.value;
    mto.innerHTML = `${n ? `<option value="sel">Ticked people (${n})</option>` : ""}<option value="nonmem">Everyone who isn't a member yet (${nonMem})</option><option value="shown">Everyone in this list (${shown})</option><option value="all">Everyone who had a trial (${people.size})</option>`;
    mto.value = [...mto.options].some((o) => o.value === keep) ? keep : n ? "sel" : "nonmem";
    $("#mlog").innerHTML = mails.length ? `<ol class="crmtl">${mails.map((m) => `<li><div class="crmtlh"><b>${esc(m.subject)}</b><small>${day(m.at)} · to ${m.sent_n} · ${esc(m.sender || "")}</small></div><div class="crmtlb">${esc(m.body)}</div></li>`).join("")}</ol>` : `<p class="empty">No emails yet.</p>`;
  };
  draw();

  const patch = async (ids: string[], p: any, msg: string) => {
    const { error } = await sb.from("site_trials").update({ ...p, updated_at: new Date().toISOString() }).in("session_id", ids);
    if (error) { toast(error.message, true); return; }
    rows.forEach((t) => { if (ids.includes(t.session_id)) Object.assign(t, p); }); ids.forEach((id) => sel.delete(id)); draw(); toast(msg);
  };
  view.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.sel) { t.checked ? sel.add(t.dataset.sel) : sel.delete(t.dataset.sel); draw(); }
    if (t.dataset.note !== undefined) {
      const id = t.dataset.note;
      sb.from("site_trials").update({ note: t.value.trim() || null, updated_at: new Date().toISOString() }).eq("session_id", id).then(({ error }: any) => {
        if (error) return toast(error.message, true); rows.find((r) => r.session_id === id).note = t.value.trim() || null; toast("Saved"); });
    }
  });
  view.addEventListener("click", async (e) => {
    const t = e.target as HTMLElement;
    const tb = t.closest<HTMLElement>("[data-tab]"); if (tb) { tab = tb.dataset.tab!; draw(); }
    const ar = t.closest<HTMLElement>("[data-arch]"); if (ar) patch([ar.dataset.arch!], { archived_at: new Date().toISOString(), unseen: false }, "Archived");
    const rs = t.closest<HTMLElement>("[data-restore]"); if (rs) patch([rs.dataset.restore!], { archived_at: null }, "Restored");
    if (t.closest("#archsel")) patch([...sel], { archived_at: new Date().toISOString(), unseen: false }, `Archived ${sel.size}`);
    if (t.closest("#copyall")) {
      const list = [...new Set(filtered().filter((r) => !r.refunded && !r.archived_at && r.email).map((r) => r.email))].join(", ");
      if (!list) return toast("No email addresses in this list.", true);
      await navigator.clipboard.writeText(list).then(() => toast("Emails in this list copied"), () => toast(list));
    }
    if (t.closest("#sync")) {
      const btn = t.closest("#sync") as HTMLButtonElement; btn.disabled = true; btn.textContent = "Checking…";
      const { data, error } = await sb.functions.invoke("trial-sync", { body: {} });
      btn.disabled = false; btn.textContent = "Check Stripe now";
      if (error || !data?.ok) return toast(data?.error || error?.message || "Couldn't reach Stripe.", true);
      if (!data.added && !data.updated) return toast("Up to date: nothing new.");
      toast(`${data.added} new, ${data.updated} updated`); trialsView(c);
    }
    const send = t.closest<HTMLButtonElement>("#msend");
    if (send) {
      const to = ($("#mto") as HTMLSelectElement).value;
      const pool = to === "sel" ? rows.filter((r) => sel.has(r.session_id)) : to === "shown" ? filtered() : live();
      const seen = new Set<string>();
      const ids = pool.filter((r) => !r.archived_at && !r.refunded && r.email && (to !== "nonmem" || notMember(r)) && !seen.has(r.email.toLowerCase()) && seen.add(r.email.toLowerCase())).map((r) => r.session_id);
      const subject = ($("#msubj") as HTMLInputElement).value.trim(), body = ($("#mbody") as HTMLTextAreaElement).value.trim();
      if (!ids.length) return toast("Nobody to send to.", true);
      if (!subject || !body) return toast("Add a subject and a message.", true);
      if (!send.dataset.sure) { send.dataset.sure = "1"; send.textContent = `Click again to send to ${ids.length} ${ids.length > 1 ? "people" : "person"}`; armT = window.setTimeout(() => { send.dataset.sure = ""; send.textContent = "Send"; }, 6000); return; }
      clearTimeout(armT); send.disabled = true; send.textContent = "Sending…";
      const { data, error } = await sb.functions.invoke("trial-send", { body: { ids, from: ($("#mfrom") as HTMLSelectElement).value, signer: ($("#msign") as HTMLSelectElement).value, subject, body, copy: ($("#mcopy") as HTMLInputElement).checked } });
      send.disabled = false; send.dataset.sure = ""; send.textContent = "Send";
      if (error || !data?.ok) return toast(data?.error || error?.message || "The email wasn't sent.", true);
      if (data.log) mails.unshift(data.log);
      ($("#msubj") as HTMLInputElement).value = ""; ($("#mbody") as HTMLTextAreaElement).value = ""; sel.clear(); draw();
      toast(`Sent to ${data.sent} ${data.sent > 1 ? "people" : "person"}`);
    }
  });
}
