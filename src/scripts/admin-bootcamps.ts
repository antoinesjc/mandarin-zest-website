// Dashboard › Bootcamps: edit each bootcamp's cohort details (dates, time, prices, early bird, payment links, status)
// and its page content. Rows live in Supabase (site_bootcamps). Cohort details show on the website right away;
// content changes (texts, programme, teachers, images) appear after "Publish changes" rebuilds the site.
import { state, money, dayLabel, ZONES, zoneName, sessions, calendar, type Bootcamp } from "../lib/bootcamp";

type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string; pickImage: (done: (u: string) => void) => void; publishSite: (b?: HTMLButtonElement) => void; abs: (u: string) => string; setDirty: (d: boolean) => void };

const STATUS: Record<string, string> = { open: "Registration open", waitlist: "Waitlist", hidden: "Hidden (draft)", past: "Finished" };
const HOSTS = [
  { name: "Vanessa Wu", zh: "", photo: "/img/hosts/vanessa.webp", bio: "From Taichung, Taiwan, Vanessa has taught over 500 hours of Chinese online. She leads easy-going conversations, listens patiently, and helps every student find their own way to improve step by step." },
  { name: "Chen Shuo", zh: "陈硕", photo: "/img/hosts/chenshuo.webp", bio: "From Beijing, with 5+ years teaching Chinese as a foreign language and an International Chinese Language Teacher Qualification Certificate." },
  { name: "Xiaojing", zh: "", photo: "/img/hosts/xiaojing.webp", bio: "Chinese tutor from Shanxi, with a BA in Chinese Language and Literature." },
  { name: "Antoine Collard", zh: "", photo: "/img/hosts/antoine.webp", bio: "Originally from Belgium, Antoine lived more than 5 years in Taipei. He graduated from a Chinese-taught master's program in Political Science at National Taiwan University." },
  { name: "Dorota Maczuga", zh: "", photo: "/img/hosts/dorota.webp", bio: "Originally from Poland, Dorota spent several years in mainland China and Taiwan and earned a Chinese-taught Master's in Political Science from National Taiwan University." },
  { name: "Gabrielle", zh: "", photo: "/img/hosts/gabrielle.webp", bio: "From Ohio, with a BA in Chinese and a Fulbright summer in Taipei." },
];

/* ---------------- list ---------------- */
export async function bootcampList(c: Ctx) {
  const { sb, view, esc } = c;
  view.innerHTML = `<p class="note">Loading…</p>`;
  const { data, error } = await sb.from("site_bootcamps").select("*").order("sort");
  if (error) { view.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  const rows: Bootcamp[] = data || [];
  const { data: ppl } = await sb.from("site_bc_people").select("bootcamp,status,unseen,archived_at");
  const cnt: Record<string, { n: number; fresh: number }> = {};
  (ppl || []).filter((p: any) => !p.archived_at).forEach((p: any) => { const x = (cnt[p.bootcamp] ||= { n: 0, fresh: 0 }); if (p.status === "paid" || p.status === "manual") x.n++; if (p.unseen) x.fresh++; });
  view.innerHTML = `
    <div class="bar"><h1>Bootcamps</h1><span class="grow"></span>
      <button class="btn alt" type="button" id="pubAll">Publish changes</button>
      <a class="btn" href="#bootcamp-new">+ New bootcamp</a></div>
    <p class="note" style="margin:-6px 0 14px">Dates, times, prices, early bird, seats and status show on the website as soon as you save. Texts, programme, teachers and images appear after <b>Publish changes</b>.</p>
    <div class="bcl">${rows.map((b) => {
      const s = state(b);
      const price = s.waitlist ? `<span class="pill s-scheduled">${s.finished ? "Finished" : s.closed ? "Registration closed" : "Waitlist"}</span>`
        : `${s.earlyOpen ? `<b>${money(b, b.early_price)}</b> early bird until ${dayLabel(b.early_ends, true)} · then ` : ""}<b>${money(b, b.regular_price)}</b>${b.self_price != null ? ` · Self-Study <b>${money(b, b.self_price)}</b>` : ""} · Club <b>${money(b, b.club_price)}</b>${s.soldOut ? ` <span class="pill s-scheduled">Sold out</span>` : b.max_students != null ? ` · ${b.seats_left ?? 0} of ${b.max_students} seats left` : ""}`;
      return `<a class="bci" href="#bootcamp-${esc(b.slug)}">
        ${b.image ? `<img src="${esc(c.abs(b.image))}" alt="">` : `<img alt="">`}
        <span class="bcb"><span class="t">${esc(b.title)}</span>
          <span class="u">${esc(b.dates_label || "No dates yet")}${b.time_label ? " · " + esc(b.time_label) : ""}</span>
          <span class="pr">${price}</span></span>
        <span class="bcside"><span class="pill st-${b.status}">${STATUS[b.status]}</span>
          <span class="bcppl" data-go="bcpeople-${esc(b.slug)}" role="link" tabindex="0">${cnt[b.slug]?.fresh ? `<span class="crmbang">!</span>` : ""}${cnt[b.slug]?.n || 0} participant${cnt[b.slug]?.n === 1 ? "" : "s"} →</span></span></a>`;
    }).join("") || `<p class="note">No bootcamps yet.</p>`}</div>`;
  view.querySelector("#pubAll")!.addEventListener("click", (e) => c.publishSite(e.currentTarget as HTMLButtonElement));
  view.querySelectorAll<HTMLElement>("[data-go]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); location.hash = el.dataset.go!; }));
}

/* ---------------- editor ---------------- */
const blank = (): Bootcamp => ({ slug: "", sort: 99, status: "hidden", title: "", headline: "", summary: "", intro: "", image: "", dates_label: "", start_date: null, end_date: null, signup_by: null,
  time_label: "", format: "", level: "", group_size: "Max 6 students", seats_left: null, currency: "US$", early_price: null, early_ends: null, regular_price: null, self_price: null, club_price: null, max_students: null, early_link: "", regular_link: "",
  session_dates: [], session_time: null, session_tz: "Europe/Paris", session_minutes: 60, session_note: "Each session: 60 min · Homework between sessions", for_you: [], outcomes: [], agenda_title: "", agenda_intro: "", agenda: [], highlight: null, teachers: [], includes: [], seo_title: "", seo_description: "" });

export async function bootcampEditor(c: Ctx, slug: string) {
  const { sb, esc, toast } = c;
  // a fresh container each time, so listeners from an earlier visit don't pile up
  const view = document.createElement("div"); c.view.innerHTML = ""; c.view.appendChild(view);
  let b: Bootcamp;
  if (slug === "new") b = blank();
  else {
    view.innerHTML = `<p class="note">Loading…</p>`;
    const { data, error } = await sb.from("site_bootcamps").select("*").eq("slug", slug).maybeSingle();
    if (error || !data) { view.innerHTML = `<p class="msg">${esc(error?.message || "Bootcamp not found.")}</p>`; return; }
    b = data;
  }
  const isNew = slug === "new";
  const v = (x: any) => esc(x ?? "");
  const f = (k: string, label: string, opts: { type?: string; ph?: string; hint?: string; step?: string; wide?: boolean } = {}) =>
    `<div class="fld${opts.wide ? " wide" : ""}"><label for="f_${k}">${label}${opts.hint ? `<span class="hint">${opts.hint}</span>` : ""}</label><input id="f_${k}" data-k="${k}" type="${opts.type || "text"}" ${opts.step ? `step="${opts.step}"` : ""} value="${v((b as any)[k])}" placeholder="${v(opts.ph)}"></div>`;
  const ta = (k: string, label: string, val: string, rows = 3, hint = "") =>
    `<div class="fld wide"><label for="f_${k}">${label}${hint ? `<span class="hint">${hint}</span>` : ""}</label><textarea id="f_${k}" data-k="${k}" rows="${rows}">${v(val)}</textarea></div>`;

  view.innerHTML = `
    <div class="bar"><a class="btn alt sm" href="#bootcamps">← Bootcamps</a><h1>${esc(b.title || "New bootcamp")}</h1><span class="grow"></span>
      ${isNew ? "" : `<a class="btn alt sm" href="#bcpeople-${v(b.slug)}">Participants</a><a class="btn alt sm" href="/bootcamps/${v(b.slug)}" target="_blank" rel="noopener">View page</a>`}
      <button class="btn green" type="button" id="bsave">Save</button></div>
    <div class="bed">
      <div class="bcol">
        <section class="card hot">
          <h2>This cohort <span class="ok">shows on the website as soon as you save</span></h2>
          <div class="g3">
            <div class="fld"><label for="f_status">Status</label><select id="f_status" data-k="status">${Object.entries(STATUS).map(([k, t]) => `<option value="${k}" ${b.status === k ? "selected" : ""}>${t}</option>`).join("")}</select></div>
            <div class="fld seats"><label for="f_max_students">Max students<span class="hint">sales stop and it shows "Sold out" when the Participants list is full; empty = no limit</span></label><input id="f_max_students" data-k="max_students" type="number" min="1" value="${v(b.max_students)}"></div>
            <div class="fld seats"><label for="f_seats_left">Seats left<span class="hint">${b.max_students != null ? "counted from the Participants list" : 'shows "Only 3 seats left"; empty = hidden'}</span></label><input id="f_seats_left" data-k="seats_left" type="number" min="0" value="${v(b.seats_left)}"${b.max_students != null ? " readonly" : ""}></div>
          </div>
          <div class="fld wide"><label>Session days<span class="hint">click a day to remove it</span></label>
            <div class="chips" id="sdays"></div>
            <div class="addday"><input type="date" id="newday"><button class="btn alt sm" type="button" id="addday">+ Add day</button><button class="btn alt sm" type="button" id="weekly">+ Same weekday next week</button></div>
          </div>
          <div class="g3">
            <div class="fld"><label for="f_session_time">Start time</label><input id="f_session_time" data-k="session_time" type="time" value="${v((b.session_time || "").slice(0, 5))}"></div>
            <div class="fld"><label for="f_session_tz">Time zone of that time</label><select id="f_session_tz" data-k="session_tz">${(ZONES.some(([z]) => z === b.session_tz) ? ZONES : [[b.session_tz, zoneName(b.session_tz)] as [string, string], ...ZONES]).map(([z, n]) => `<option value="${z}" ${b.session_tz === z ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
            <div class="fld"><label for="f_session_minutes">Length (minutes)</label><input id="f_session_minutes" data-k="session_minutes" type="number" min="15" step="5" value="${v(b.session_minutes || 60)}"></div>
          </div>
          <div class="calprev" id="calprev"></div>
          <div class="g2">
            ${f("dates_label", "Dates on the bootcamp cards", { ph: "Sat 16 Jan – Sun 31 Jan 2027", hint: "empty = from the session days" })}
            ${f("signup_by", "Registration closes", { type: "date", hint: "after it, only the waitlist shows" })}
            ${f("time_label", "Time text, if no session days yet", { ph: "To be confirmed with the group" })}
            ${f("format", "Format", { ph: "6 live online sessions, Sat & Sun" })}
            ${f("level", "Level", { ph: "HSK 2–3 (lower intermediate)" })}
            ${f("group_size", "Group", { ph: "Max 6 students" })}
          </div>
        </section>
        <section class="card hot">
          <h2>Prices <span class="ok">shows on the website as soon as you save</span></h2>
          <div class="g3">
            ${f("early_price", "Early bird price", { type: "number", step: "0.01", hint: "empty = no early bird" })}
            ${f("early_ends", "Early bird ends", { type: "date", hint: "last day, Taiwan time" })}
            ${f("regular_price", "Standard price", { type: "number", step: "0.01" })}
            ${f("self_price", "Self-Study price", { type: "number", step: "0.01", hint: "Self-Study members, bought in the app; empty = standard price" })}
            ${f("club_price", "Club price", { type: "number", step: "0.01", hint: "Club members, bought in the app; empty = not shown" })}
            ${f("currency", "Currency", { ph: "US$" })}
          </div>
          <div class="g3">
            ${f("early_link", "Early bird payment link", { ph: "https://buy.stripe.com/…" })}
            ${f("regular_link", "Regular payment link", { ph: "https://buy.stripe.com/…" })}
            <div class="fld"><label for="f_club">Club price payment link<span class="hint">private: never on the website, but buyers show in Participants</span></label><input id="f_club" placeholder="https://buy.stripe.com/…" value=""></div>
          </div>
          <div class="psum" id="psum"></div>
        </section>
        ${isNew ? "" : `<section class="card" id="wcard">
          <h2>Welcome email <span class="ok">sent by itself to every new student</span></h2>
          <p class="note" style="margin:0 0 10px">Goes out within 10 minutes of a payment (website or app), once per student, from hello@mandarinzest.com. Replies go to contact@. The bootcamp's dates, time and format are added below the text. You can use <b>{{first_name}}</b> and <b>{{bootcamp}}</b>.</p>
          <label class="row" style="gap:8px;font-weight:700;margin:0 0 6px"><input type="checkbox" id="w_on" checked> On for this bootcamp</label>
          <div class="g2">
            <div class="fld"><label for="w_signer">Signed by</label><input id="w_signer" placeholder="Dorota"></div>
            <div class="fld"><label for="w_subject">Subject</label><input id="w_subject" placeholder="You're in! {{bootcamp}}"></div>
          </div>
          <div class="fld wide"><label for="w_text">Text</label><textarea id="w_text" rows="11"></textarea></div>
          <div class="row" style="gap:10px;margin-top:10px"><button class="btn alt" type="button" id="wsave">Save the email</button><button class="btn" type="button" id="wtest">Send me a test</button></div>
        </section>`}
        <section class="card">
          <h2>Page</h2>
          <div class="g2">
            ${f("title", "Name", { ph: "Taiwanese Mini Bootcamp" })}
            <div class="fld"><label for="f_slug">Address<span class="hint">${isNew ? "set once" : "can't change"}</span></label><input id="f_slug" data-k="slug" value="${v(b.slug)}" placeholder="taiwanese-mini-bootcamp" ${isNew ? "" : "disabled"}></div>
          </div>
          ${f("headline", "Big title on the page", { wide: true })}
          ${ta("summary", "Short description (bootcamp cards)", b.summary, 2)}
          ${ta("intro", "Introduction", b.intro, 5, "empty line = new paragraph")}
          <div class="fld wide"><label>Image</label><div class="bimgp" id="bimg">${b.image ? `<img src="${v(c.abs(b.image))}" alt="">` : "Click to choose an image"}</div></div>
          <div class="g2">${f("sort", "Order on the bootcamps page", { type: "number" })}</div>
        </section>
        <section class="card">
          <h2>Made for you if…</h2>
          <div id="fy"></div><div class="mini"><button type="button" data-add="fy">+ Add</button></div>
        </section>
        <section class="card">
          <h2>By the end, you'll be able to…</h2>
          ${ta("outcomes", "One per line", (b.outcomes || []).join("\n"), 6)}
        </section>
        <section class="card">
          <h2>Programme</h2>
          <div class="g2">${f("agenda_title", "Title", { ph: "3 weekends, 6 live sessions" })}${f("session_note", "Small line under it", { ph: "Each session: 60 min · Homework between sessions" })}</div>
          ${ta("agenda_intro", "Introduction", b.agenda_intro, 2)}
          <div id="ag"></div><div class="mini"><button type="button" data-add="ag">+ Add a block (weekend, module…)</button></div>
        </section>
        <section class="card">
          <h2>Comparison table <label class="ok"><input type="checkbox" id="hlon" ${b.highlight ? "checked" : ""}> show it</label></h2>
          <div id="hl"></div>
        </section>
        <section class="card">
          <h2>Teachers</h2>
          <div id="tc"></div>
          <div class="mini">${HOSTS.map((h, i) => `<button type="button" data-host="${i}">+ ${esc(h.name)}</button>`).join("")}<button type="button" data-add="tc">+ Someone else</button></div>
        </section>
        <section class="card">
          <h2>Included</h2>
          ${ta("includes", "One per line", (b.includes || []).join("\n"), 5)}
        </section>
        <section class="card">
          <h2>Google</h2>
          ${f("seo_title", "Title in Google", { wide: true })}
          ${ta("seo_description", "Description in Google", b.seo_description, 2)}
        </section>
        ${isNew ? "" : `<p style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${b.status === "hidden"
          ? `<button class="btn sm" type="button" id="bpub">Publish this bootcamp again</button>`
          : `<button class="btn alt sm" type="button" id="bunpub">Unpublish (keep it as a draft)</button>`}
          <button class="btn alt sm" type="button" id="bdel">Delete this bootcamp</button></p>
          <p class="note">Unpublishing takes the bootcamp off the website and the app, and keeps everything: texts, prices, participants and emails. You can publish it again any time.</p>`}
      </div>
    </div>`;

  const $ = (s: string) => view.querySelector(s) as HTMLElement;
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  let fy = [...(b.for_you || [])], ag = JSON.parse(JSON.stringify(b.agenda || [])), tc = [...(b.teachers || [])];
  let hl = b.highlight || { title: "", text: "", rows: [["", "", ""]] };
  let days: string[] = [...(b.session_dates || [])];
  const drawDays = () => {
    $("#sdays").innerHTML = days.length ? [...days].sort().map((d) => `<button type="button" class="chip" data-day="${d}">${new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} ×</button>`).join("") : `<span class="note">No session days yet: add the first one.</span>`;
    const x = collect(), ss = sessions(x);
    $("#calprev").innerHTML = ss.length ? `<div class="note">${ss.length} sessions. In Taiwan: ${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", hour: "numeric", minute: "2-digit", hour12: true }).format(ss[0]).toUpperCase()} · New York: ${new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", hour12: true }).format(ss[0]).toUpperCase()}. Visitors see their own time zone.</div>${calendar(x, x.session_tz)}` : "";
  };

  const drawFy = () => { $("#fy").innerHTML = fy.map((x, i) => `<div class="rep" data-fy="${i}"><input data-fk="t" value="${v(x.t)}" placeholder="You're moving to Taiwan"><textarea data-fk="d" rows="2" placeholder="One or two sentences">${v(x.d)}</textarea><button type="button" class="x" data-del="fy" data-i="${i}" title="Remove">×</button></div>`).join(""); };
  const drawAg = () => {
    $("#ag").innerHTML = ag.map((g: any, i: number) => `<div class="rep agb" data-ag="${i}">
      <div class="g2"><input data-gk="label" value="${v(g.label)}" placeholder="Weekend 1"><input data-gk="title" value="${v(g.title)}" placeholder="Sound & script (optional)"></div>
      ${g.items.map((it: any, k: number) => `<div class="agit" data-it="${k}"><input data-ik="day" value="${v(it.day)}" placeholder="Saturday · Vanessa (optional)"><input data-ik="title" value="${v(it.title)}" placeholder="Session title"><textarea data-ik="text" rows="2" placeholder="What happens in this session">${v(it.text)}</textarea><button type="button" class="x" data-delit="${k}" title="Remove session">×</button></div>`).join("")}
      <div class="mini"><button type="button" data-addit>+ Session</button><button type="button" data-del="ag" data-i="${i}">Remove block</button></div></div>`).join("");
  };
  const drawTc = () => { $("#tc").innerHTML = tc.map((t, i) => `<div class="rep tcr" data-tc="${i}"><img src="${v(c.abs(t.photo))}" alt="" data-tphoto title="Click to change the photo"><div><div class="g2"><input data-tk="name" value="${v(t.name)}" placeholder="Name"><input data-tk="zh" value="${v(t.zh)}" placeholder="Chinese name (optional)"></div><textarea data-tk="bio" rows="3" placeholder="Short bio">${v(t.bio)}</textarea></div><button type="button" class="x" data-del="tc" data-i="${i}" title="Remove">×</button></div>`).join(""); };
  const drawHl = () => {
    const on = ($("#hlon") as HTMLInputElement).checked;
    $("#hl").innerHTML = on ? `<div class="fld wide"><input data-hk="title" value="${v(hl.title)}" placeholder="Your textbook says one thing. Taiwan says another."></div>
      <div class="fld wide"><textarea data-hk="text" rows="2" placeholder="Short introduction">${v(hl.text)}</textarea></div>
      <table class="gridin"><tr><th>Situation</th><th>Textbook</th><th>In Taiwan</th><th></th></tr>${hl.rows.map((r, i) => `<tr data-hr="${i}">${r.map((x, k) => `<td><input data-hc="${k}" value="${v(x)}"></td>`).join("")}<td><button type="button" class="x" data-delhr="${i}">×</button></td></tr>`).join("")}</table>
      <div class="mini"><button type="button" data-addhr>+ Row</button></div>` : `<p class="note">Off. Tick "show it" to add a comparison like the Taiwanese bootcamp's.</p>`;
  };
  const summary = () => {
    const x = collect(); const s = state(x);
    const lines: string[] = [];
    if (s.finished) lines.push("Shows as <b>finished</b>: the page offers the waitlist.");
    else if (s.closed) lines.push("Registration has <b>closed</b>: the page offers the waitlist.");
    else if (s.waitlist) lines.push(x.status === "waitlist" ? "Shows the <b>waitlist</b>." : "No regular price yet: the page shows the <b>waitlist</b>.");
    else {
      if (s.earlyOpen) lines.push(`Today: early bird <b>${money(x, x.early_price)}</b> until ${dayLabel(x.early_ends)} (saves ${money(x, s.saving)}), then <b>${money(x, x.regular_price)}</b>.`);
      else lines.push(`Today: <b>${money(x, x.regular_price)}</b>${x.early_price && x.early_ends ? ` (early bird ended ${dayLabel(x.early_ends)})` : ""}.`);
      if (x.self_price != null) lines.push(`Self-Study members: <b>${money(x, x.self_price)}</b> in the app.`);
      if (x.club_price !== null) lines.push(`Club members: <b>${money(x, x.club_price)}</b>.`);
      if (s.soldOut) lines.push(`<b>Sold out</b>: all ${x.max_students} seats are taken, sales are stopped.`);
      else if (x.max_students != null) lines.push(`${x.seats_left ?? x.max_students} of ${x.max_students} seats left.`);
      if (x.signup_by) lines.push(`Registration closes ${dayLabel(x.signup_by)}.`);
      if (s.earlyOpen && !x.early_link) lines.push(`<span class="warn">Add the early bird payment link.</span>`);
      if (!x.regular_link) lines.push(`<span class="warn">Add the regular payment link.</span>`);
    }
    $("#psum").innerHTML = lines.join(" ");
  };
  drawFy(); drawAg(); drawTc(); drawHl(); drawDays(); summary();
  let clubLink = "";
  if (!isNew) sb.from("site_bc_private").select("welcome_on,welcome_signer,welcome_subject,welcome_text").eq("slug", b.slug).maybeSingle().then(({ data }: any) => {
    if (!data) return;
    ($("#w_on") as HTMLInputElement).checked = data.welcome_on !== false;
    ($("#w_signer") as HTMLInputElement).value = data.welcome_signer || "";
    ($("#w_subject") as HTMLInputElement).value = data.welcome_subject || "";
    ($("#w_text") as HTMLTextAreaElement).value = data.welcome_text || "";
  });
  const wvals = () => ({ signer: ($("#w_signer") as HTMLInputElement).value.trim() || "Dorota", subject: ($("#w_subject") as HTMLInputElement).value.trim(), text: ($("#w_text") as HTMLTextAreaElement).value.trim() });
  if (!isNew) sb.from("site_bc_private").select("club_link").eq("slug", b.slug).maybeSingle().then(({ data }: any) => { clubLink = data?.club_link || ""; ($("#f_club") as HTMLInputElement).value = clubLink; });

  function collect(): Bootcamp {
    const x: any = { ...b };
    view.querySelectorAll<HTMLInputElement>("[data-k]").forEach((el) => {
      const k = el.dataset.k!, val = el.value;
      if (["early_price", "regular_price", "self_price", "club_price", "max_students", "seats_left", "sort", "session_minutes"].includes(k)) x[k] = num(val);
      else if (k === "session_time") x[k] = val || null;
      else if (["start_date", "end_date", "signup_by", "early_ends"].includes(k)) x[k] = val || null;
      else if (k === "outcomes" || k === "includes") x[k] = val.split("\n").map((s) => s.trim()).filter(Boolean);
      else x[k] = val.trim();
    });
    x.sort = x.sort ?? 0; x.currency = x.currency || "US$"; x.session_minutes = x.session_minutes || 60;
    x.session_dates = [...days].sort();
    // derived from the session days: first/last session and, when left empty, the dates on the cards
    if (days.length) {
      x.start_date = x.session_dates[0]; x.end_date = x.session_dates[x.session_dates.length - 1];
      if (!x.dates_label) { const o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }, f = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", o).replace(",", "");
        x.dates_label = `${f(x.start_date)} – ${f(x.end_date)} ${x.end_date.slice(0, 4)}`; }
    }
    x.for_you = fy.filter((i) => i.t || i.d); x.agenda = ag; x.teachers = tc.filter((t) => t.name);
    x.highlight = ($("#hlon") as HTMLInputElement).checked ? { ...hl, rows: hl.rows.filter((r) => r.some(Boolean)) } : null;
    return x;
  }

  view.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement; c.setDirty(true);
    const fyr = t.closest<HTMLElement>("[data-fy]"); if (fyr && t.dataset.fk) (fy[+fyr.dataset.fy!] as any)[t.dataset.fk] = t.value;
    const agr = t.closest<HTMLElement>("[data-ag]");
    if (agr) { const g = ag[+agr.dataset.ag!]; if (t.dataset.gk) g[t.dataset.gk] = t.value; const it = t.closest<HTMLElement>("[data-it]"); if (it && t.dataset.ik) g.items[+it.dataset.it!][t.dataset.ik] = t.value; }
    const tcr = t.closest<HTMLElement>("[data-tc]"); if (tcr && t.dataset.tk) (tc[+tcr.dataset.tc!] as any)[t.dataset.tk] = t.value;
    if (t.dataset.hk) (hl as any)[t.dataset.hk] = t.value;
    const hr = t.closest<HTMLElement>("[data-hr]"); if (hr && t.dataset.hc) hl.rows[+hr.dataset.hr!][+t.dataset.hc] = t.value;
    summary(); if (t.dataset.k?.startsWith("session_")) drawDays();
  });
  view.addEventListener("change", (e) => { if ((e.target as HTMLElement).id === "hlon") { drawHl(); c.setDirty(true); } else summary(); });
  view.addEventListener("click", async (e) => {
    const t = e.target as HTMLElement;
    const add = t.closest<HTMLElement>("[data-add]")?.dataset.add;
    if (add === "fy") { fy.push({ t: "", d: "" }); drawFy(); }
    if (add === "ag") { ag.push({ label: `Weekend ${ag.length + 1}`, title: "", items: [{ day: "", title: "", text: "" }] }); drawAg(); }
    if (add === "tc") { tc.push({ name: "", zh: "", photo: "/img/mascot-head.png", bio: "" }); drawTc(); }
    const del = t.closest<HTMLElement>("[data-del]");
    if (del) { const i = +del.dataset.i!; ({ fy, ag, tc } as any)[del.dataset.del!].splice(i, 1); drawFy(); drawAg(); drawTc(); c.setDirty(true); }
    if (t.closest("[data-addit]")) { ag[+t.closest<HTMLElement>("[data-ag]")!.dataset.ag!].items.push({ day: "", title: "", text: "" }); drawAg(); }
    const dit = t.closest<HTMLElement>("[data-delit]"); if (dit) { ag[+t.closest<HTMLElement>("[data-ag]")!.dataset.ag!].items.splice(+dit.dataset.delit!, 1); drawAg(); c.setDirty(true); }
    const host = t.closest<HTMLElement>("[data-host]"); if (host) { tc.push({ ...HOSTS[+host.dataset.host!] }); drawTc(); c.setDirty(true); }
    const chip = t.closest<HTMLElement>("[data-day]"); if (chip) { days = days.filter((d) => d !== chip.dataset.day); drawDays(); summary(); c.setDirty(true); }
    if (t.closest("#addday")) { const d = ($("#newday") as HTMLInputElement).value; if (d && !days.includes(d)) { days.push(d); drawDays(); summary(); c.setDirty(true); } }
    if (t.closest("#weekly")) { const last = [...days].sort().slice(-1)[0]; if (last) { const n = new Date(last + "T12:00:00Z"); n.setUTCDate(n.getUTCDate() + 7); const d = n.toISOString().slice(0, 10); if (!days.includes(d)) { days.push(d); drawDays(); summary(); c.setDirty(true); } } else toast("Add the first day first.", true); }
    if (t.closest("[data-addhr]")) { hl.rows.push(["", "", ""]); drawHl(); }
    const dh = t.closest<HTMLElement>("[data-delhr]"); if (dh) { hl.rows.splice(+dh.dataset.delhr!, 1); drawHl(); }
    if (t.closest("[data-tphoto]")) { const i = +t.closest<HTMLElement>("[data-tc]")!.dataset.tc!; c.pickImage((u) => { tc[i].photo = u; drawTc(); c.setDirty(true); }); }
    if (t.closest("#bimg")) c.pickImage((u) => { b.image = u; $("#bimg").innerHTML = `<img src="${v(c.abs(u))}" alt="">`; c.setDirty(true); });
    if (t.closest("#bsave")) {
      const row: any = collect();
      if (!row.title) return toast("Give the bootcamp a name first.", true);
      if (isNew) row.slug = (row.slug || row.title).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      delete row.updated_at;
      const btn = t.closest("#bsave") as HTMLButtonElement; btn.disabled = true;
      const { error } = isNew ? await sb.from("site_bootcamps").insert(row) : await sb.from("site_bootcamps").update(row).eq("slug", b.slug);
      btn.disabled = false;
      if (error) return toast(/duplicate key/.test(error.message) ? "Another bootcamp already uses this address." : error.message, true);
      const cl = ($("#f_club") as HTMLInputElement).value.trim();
      if (cl !== clubLink) { const { error: e2 } = await sb.from("site_bc_private").upsert({ slug: row.slug || b.slug, club_link: cl, updated_at: new Date().toISOString() }); if (e2) toast(e2.message, true); else clubLink = cl; }
      c.setDirty(false); toast(isNew ? "Bootcamp created. Press Publish changes to add its page to the website." : "Saved");
      if (isNew) location.hash = "bootcamp-" + row.slug; else { b = { ...b, ...row }; }
    }
    if (t.closest("#wsave")) {
      const w = wvals();
      if (!w.subject || !w.text) return toast("Add a subject and a text.", true);
      const { error } = await sb.from("site_bc_private").upsert({ slug: b.slug, welcome_on: ($("#w_on") as HTMLInputElement).checked, welcome_signer: w.signer, welcome_subject: w.subject, welcome_text: w.text, updated_at: new Date().toISOString() });
      toast(error ? error.message : "Welcome email saved", !!error);
    }
    if (t.closest("#wtest")) {
      const btn = t.closest("#wtest") as HTMLButtonElement; btn.disabled = true;
      const { data, error } = await sb.functions.invoke("bc-send", { body: { welcome_test: b.slug, welcome: wvals() } });
      btn.disabled = false;
      toast(error || !data?.ok ? (data?.error || error?.message || "Couldn't send the test") : `Test sent to ${data.to}`, !!(error || !data?.ok));
    }
    if (t.closest("#bunpub") || t.closest("#bpub")) {
      const off = !!t.closest("#bunpub");
      if (off && !confirm(`Unpublish "${b.title}"? It disappears from the website and the app, and nothing is deleted.`)) return;
      // Publishing again: registration open when there's a price and sign-ups haven't closed, else the waitlist.
      const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
      const status = off ? "hidden" : b.regular_price != null && (!b.signup_by || b.signup_by >= today) ? "open" : "waitlist";
      const { error } = await sb.from("site_bootcamps").update({ status }).eq("slug", b.slug);
      if (error) return toast(error.message, true);
      b = { ...b, status } as Bootcamp;
      const sel = $("#f_status") as HTMLSelectElement | null; if (sel) sel.value = status;
      toast(off ? "Unpublished. The website is updating (about 4 minutes)." : `Published again (${STATUS[status]}). The website is updating (about 4 minutes).`);
      c.publishSite();
      const p = (t.closest("#bunpub") || t.closest("#bpub"))!.parentElement!;
      p.querySelector("#bunpub, #bpub")!.outerHTML = status === "hidden" ? `<button class="btn sm" type="button" id="bpub">Publish this bootcamp again</button>` : `<button class="btn alt sm" type="button" id="bunpub">Unpublish (keep it as a draft)</button>`;
      return;
    }
    if (t.closest("#bdel")) {
      if (!confirm(`Delete "${b.title}"? Its page disappears from the website at the next publish. This can't be undone.`)) return;
      const { error } = await sb.from("site_bootcamps").delete().eq("slug", b.slug);
      if (error) return toast(error.message, true);
      c.setDirty(false); toast("Bootcamp deleted."); location.hash = "bootcamps";
    }
  });
}
