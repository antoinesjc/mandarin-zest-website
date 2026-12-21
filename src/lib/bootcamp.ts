// Bootcamps: one row per bootcamp in Supabase (site_bootcamps), edited in the dashboard (/admin#bootcamps).
// The pages are built from these rows, and the parts that change every cohort (dates, time, prices, early bird,
// seats, status) are also refreshed in the browser from the database, so a dashboard edit shows up right away.
// Every function here runs both at build time and in the browser: keep it free of Node or DOM imports.

export type Bootcamp = {
  slug: string; sort: number; status: "open" | "waitlist" | "hidden" | "past"; title: string;
  headline: string; summary: string; intro: string; image: string;
  dates_label: string; start_date: string | null; end_date: string | null; signup_by: string | null;
  time_label: string; format: string; level: string; group_size: string; seats_left: number | null;
  currency: string; early_price: number | string | null; early_ends: string | null; regular_price: number | string | null; club_price: number | string | null;
  early_link: string; regular_link: string;
  session_note: string; for_you: { t: string; d: string }[]; outcomes: string[];
  agenda_title: string; agenda_intro: string; agenda: { label: string; title: string; items: { day: string; title: string; text: string }[] }[];
  highlight: { title: string; text: string; rows: string[][] } | null;
  teachers: { name: string; zh: string; photo: string; bio: string }[]; includes: string[];
  seo_title: string; seo_description: string;
};

export const BC_COLS = "*";
export const CLUB_PAGE = "/club";
export const WAITLIST = "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/waitlist.html";

export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
export const money = (b: Bootcamp, v: unknown) => { const n = num(v); return n === null ? "" : (b.currency || "US$") + (Number.isInteger(n) ? n : n.toFixed(2)); };

// Dates are plain calendar days. A day "ends" at midnight Taiwan time, like the old pricing widgets.
const endOf = (d: string) => new Date(d + "T23:59:59+08:00").getTime();
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const dayLabel = (d: string | null, short = false) => {
  if (!d) return "";
  const [, m, day] = d.split("-").map(Number);
  return `${day} ${short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1]}`;
};

export function state(b: Bootcamp, now = Date.now()) {
  const early = num(b.early_price), regular = num(b.regular_price);
  const finished = b.status === "past" || (!!b.end_date && now > endOf(b.end_date));
  const closed = !finished && !!b.signup_by && now > endOf(b.signup_by);
  const waitlist = b.status === "waitlist" || finished || closed || regular === null;
  const earlyOpen = !waitlist && early !== null && !!b.early_ends && now <= endOf(b.early_ends);
  const saving = earlyOpen && regular !== null && early !== null ? regular - early : 0;
  const seats = !waitlist && b.seats_left ? b.seats_left : 0;
  return { finished, closed, waitlist, earlyOpen, saving, seats };
}

// The coloured tags above the title (detail page hero and the cards on /bootcamps)
export function tags(b: Bootcamp, now = Date.now()) {
  const s = state(b, now), t: [string, string][] = [];
  if (s.finished) t.push(["This cohort has finished", "grey"]);
  else if (s.closed) t.push(["Registration closed", "grey"]);
  else if (s.waitlist) t.push(["Registration opening soon", "blue"]);
  else if (s.earlyOpen) t.push([`Early bird ${money(b, b.early_price)} until ${dayLabel(b.early_ends)}`, "orange"]);
  else if (b.signup_by) t.push([`Sign up by ${dayLabel(b.signup_by)}`, "orange"]);
  else t.push(["Registration open", "orange"]);
  if (s.seats) t.push([`Only ${s.seats} seat${s.seats > 1 ? "s" : ""} left`, "red"]);
  if (b.group_size) t.push([b.group_size, "green"]);
  return t.map(([x, c]) => `<span class="btag ${c}">${esc(x)}</span>`).join("");
}

// "At a glance" rows
export function glance(b: Bootcamp, now = Date.now()) {
  const s = state(b, now);
  const rows: [string, string][] = [
    ["Dates", b.dates_label || "To be announced"], ["Format", b.format], ["Time", b.time_label || "To be announced"],
    ["Level", b.level], ["Group", b.group_size],
  ];
  let html = rows.filter(([, v]) => v).map(([k, v]) => `<div class="gr"><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  if (!s.waitlist) {
    const price = s.earlyOpen
      ? `<b>${money(b, b.early_price)}</b> <s>${money(b, b.regular_price)}</s> <small>early bird until ${dayLabel(b.early_ends)}</small>`
      : `<b>${money(b, b.regular_price)}</b>`;
    html += `<div class="gr price"><dt>Price</dt><dd>${price}${num(b.club_price) !== null ? `<span class="cp">Club members: <b>${money(b, b.club_price)}</b></span>` : ""}</dd></div>`;
    if (b.signup_by) html += `<div class="gr"><dt>Sign up by</dt><dd>${dayLabel(b.signup_by)}</dd></div>`;
  }
  return html;
}

// The price line on the /bootcamps cards
export function cardPrice(b: Bootcamp, now = Date.now()) {
  const s = state(b, now);
  if (s.waitlist) return `<span class="cpr wl">${s.finished || s.closed ? "Join the waitlist for the next cohort" : "Join the waitlist"}</span>`;
  return `<span class="cpr">${s.earlyOpen ? `<b>${money(b, b.early_price)}</b> <s>${money(b, b.regular_price)}</s>` : `<b>${money(b, b.regular_price)}</b>`}${num(b.club_price) !== null ? ` <small>· Club ${money(b, b.club_price)}</small>` : ""}</span>`;
}

// The three tickets in "Save your spot" (or nothing when the bootcamp is on the waitlist)
export function tickets(b: Bootcamp, now = Date.now()) {
  const s = state(b, now);
  if (s.waitlist) return "";
  const t: string[] = [];
  if (s.earlyOpen) t.push(ticket("Early bird", money(b, b.early_price), `Ends ${dayLabel(b.early_ends)}`,
    `Save ${money(b, s.saving)} when you book by ${dayLabel(b.early_ends)}.`, b.early_link, "Book at early bird price", "best"));
  t.push(ticket("Standard", money(b, b.regular_price), s.earlyOpen ? "" : (b.signup_by ? `Until ${dayLabel(b.signup_by)}` : ""),
    s.earlyOpen ? `After ${dayLabel(b.early_ends)}${b.signup_by ? `, until registration closes on ${dayLabel(b.signup_by)}` : ""}.` : (b.signup_by ? `Registration closes on ${dayLabel(b.signup_by)}.` : ""),
    b.regular_link, "Book now", s.earlyOpen ? "" : "best"));
  if (num(b.club_price) !== null) t.push(ticket("Club members", money(b, b.club_price), "Lowest price",
    `Members get the lowest price. Ask for your link in the Club Discord.`, CLUB_PAGE, "Not a member? See the Club", "club"));
  return t.join("");
}
function ticket(name: string, price: string, badge: string, note: string, href: string, cta: string, cls: string) {
  const out = /^https?:/.test(href);
  return `<div class="tk ${cls}"><div class="tkh"><b>${name}</b>${badge ? `<span>${esc(badge)}</span>` : ""}</div><p class="tkp">${esc(price)}</p><p class="tkn">${esc(note)}</p>` +
    (href ? `<a class="btn ${cls === "club" ? "ghost" : ""}" href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ""}>${esc(cta)}</a>` : `<span class="btn off">Link coming soon</span>`) + `</div>`;
}

export const waitlistSrc = (b: Bootcamp) => `${WAITLIST}?bootcamp=${encodeURIComponent(b.slug)}&name=${encodeURIComponent(b.title)}`;
export const upcoming = (all: Bootcamp[]) => all.filter((b) => b.status !== "hidden" && b.status !== "past").sort((a, b) => a.sort - b.sort);
