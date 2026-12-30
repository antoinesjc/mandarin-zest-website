// Bootcamps: one row per bootcamp in Supabase (site_bootcamps), edited in the dashboard (/admin#bootcamps).
// The pages are built from these rows, and the parts that change every cohort (dates, time, prices, early bird,
// seats, status) are also refreshed in the browser from the database, so a dashboard edit shows up right away.
// Every function here runs both at build time and in the browser: keep it free of Node or DOM imports.

export type Bootcamp = {
  slug: string; sort: number; status: "open" | "waitlist" | "hidden" | "past"; title: string;
  headline: string; summary: string; intro: string; image: string;
  dates_label: string; start_date: string | null; end_date: string | null; signup_by: string | null;
  time_label: string; format: string; level: string; group_size: string; seats_left: number | null;
  currency: string; early_price: number | string | null; early_ends: string | null; regular_price: number | string | null; self_price?: number | string | null; club_price: number | string | null; max_students?: number | null;
  early_link: string; regular_link: string;
  session_dates: string[]; session_time: string | null; session_tz: string; session_minutes: number;
  session_note: string; for_you: { t: string; d: string }[]; outcomes: string[];
  agenda_title: string; agenda_intro: string; agenda: { label: string; title: string; items: { day: string; title: string; text: string }[] }[];
  highlight: { title: string; text: string; rows: string[][] } | null;
  teachers: { name: string; zh: string; photo: string; bio: string }[]; includes: string[];
  seo_title: string; seo_description: string;
};

export const BC_COLS = "*";
export const CLUB_PAGE = "/club";
// Self-Study and Club members buy bootcamps in the app (30 Dec 2026).
export const APP_BOOTCAMPS = "https://app.mandarinzest.com/#/bootcamps";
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
  // A bootcamp with a seat limit is sold out when its Participants list is full (seats_left is kept up to date by the database).
  const soldOut = !waitlist && b.max_students != null && b.seats_left === 0;
  const seats = !waitlist && !soldOut && b.seats_left ? b.seats_left : 0;
  return { finished, closed, waitlist, earlyOpen, saving, seats, soldOut };
}

// The coloured tags above the title (detail page hero and the cards on /bootcamps)
export function tags(b: Bootcamp, now = Date.now()) {
  const s = state(b, now), t: [string, string][] = [];
  if (s.finished) t.push(["This cohort has finished", "grey"]);
  else if (s.closed) t.push(["Registration closed", "grey"]);
  else if (s.waitlist) t.push(["Registration opening soon", "blue"]);
  else if (s.soldOut) t.push(["Sold out", "red"]);
  else if (s.earlyOpen) t.push([`Early bird ${money(b, b.early_price)} until ${dayLabel(b.early_ends)}`, "orange"]);
  else if (b.signup_by) t.push([`Sign up by ${dayLabel(b.signup_by)}`, "orange"]);
  else t.push(["Registration open", "orange"]);
  if (s.seats) t.push([`Only ${s.seats} seat${s.seats > 1 ? "s" : ""} left`, "red"]);
  if (b.group_size) t.push([b.group_size, "green"]);
  return t.map(([x, c]) => `<span class="btag ${c}">${esc(x)}</span>`).join("");
}

// ---------- session times in the visitor's time zone ----------
// session_time is the clock time in session_tz (e.g. 15:00 Europe/Paris) on each of session_dates.
export const ZONES: [string, string][] = [
  ["America/Los_Angeles", "Los Angeles"], ["America/Denver", "Denver"], ["America/Chicago", "Chicago"], ["America/New_York", "New York"],
  ["America/Sao_Paulo", "São Paulo"], ["Europe/London", "London"], ["Europe/Paris", "Paris, Brussels, Berlin"], ["Europe/Athens", "Athens"],
  ["Africa/Johannesburg", "Johannesburg"], ["Asia/Dubai", "Dubai"], ["Asia/Kolkata", "India"], ["Asia/Bangkok", "Bangkok"],
  ["Asia/Singapore", "Singapore"], ["Asia/Shanghai", "China"], ["Asia/Taipei", "Taiwan"], ["Asia/Tokyo", "Tokyo"], ["Australia/Sydney", "Sydney"], ["Pacific/Auckland", "Auckland"],
];
export const zoneName = (tz: string) => ZONES.find(([z]) => z === tz)?.[1] || tz.split("/").pop()!.replace(/_/g, " ");
function offset(ms: number, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(ms).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms;
}
const toUtc = (date: string, time: string, tz: string) => {
  const [y, m, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi); let t = guess - offset(guess, tz); t = guess - offset(t, tz); return t;
};
export const sessions = (b: Bootcamp) => (b.session_time && b.session_dates?.length ? [...b.session_dates].sort().map((d) => toUtc(d, b.session_time!, b.session_tz || "Europe/Paris")) : []);
const fmt = (ms: number, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...o }).format(ms);
const clock = (ms: number, tz: string) => fmt(ms, tz, { hour: "numeric", minute: "2-digit", hour12: true }).replace(":00", "").replace(" ", " ").toUpperCase();
const ymd = (ms: number, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);

function timeRow(b: Bootcamp, tz: string) {
  const ss = sessions(b);
  if (!ss.length) return `<div class="gr"><dt>Time</dt><dd>${esc(b.time_label || "To be announced")}</dd></div>`;
  const a = ss[0], z = a + (b.session_minutes || 60) * 60000;
  const days = [...new Set(ss.map((t) => fmt(t, tz, { weekday: "long" })))];
  const opts = (ZONES.some(([x]) => x === tz) ? ZONES : [[tz, zoneName(tz)] as [string, string], ...ZONES]).map(([x, n]) => `<option value="${x}"${x === tz ? " selected" : ""}>${esc(n)}</option>`).join("");
  return `<div class="gr"><dt>Time</dt><dd><b class="clk">${clock(a, tz)} – ${clock(z, tz)}</b> <span class="days">${esc(days.map((d) => d + "s").join(" & "))}</span>
    <label class="tzp"><span>Your time zone:</span><select data-tz aria-label="Time zone">${opts}</select></label></dd></div>`;
}
function datesRow(b: Bootcamp, tz: string) {
  const ss = sessions(b);
  if (!ss.length) return `<div class="gr"><dt>Dates</dt><dd>${esc(b.dates_label || "To be announced")}</dd></div>`;
  const f = (t: number) => fmt(t, tz, { weekday: "short", day: "numeric", month: "short" });
  return `<div class="gr"><dt>Dates</dt><dd>${f(ss[0])} – ${f(ss[ss.length - 1])} ${fmt(ss[ss.length - 1], tz, { year: "numeric" })}${calendar(b, tz)}</dd></div>`;
}
// a small month calendar (or two) with the session days marked
export function calendar(b: Bootcamp, tz: string) {
  const ss = sessions(b); if (!ss.length) return "";
  const on = new Map(ss.map((t, i) => [ymd(t, tz), i + 1]));
  const keys = [...on.keys()].sort(), months: string[] = [];
  for (let [y, m] = keys[0].split("-").map(Number); ; ) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    if (`${y}-${String(m).padStart(2, "0")}` >= keys[keys.length - 1].slice(0, 7)) break;
    m++; if (m > 12) { m = 1; y++; }
  }
  return `<div class="mcal">${months.map((ym) => {
    const [y, m] = ym.split("-").map(Number), first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let cells = "<i></i>".repeat(first);
    for (let d = 1; d <= n; d++) { const k = `${ym}-${String(d).padStart(2, "0")}`, s = on.get(k); cells += s ? `<i class="on" title="Session ${s}">${d}</i>` : `<i>${d}</i>`; }
    return `<div class="mon"><b>${MONTHS[m - 1]} ${y}</b><div class="wk"><i>M</i><i>T</i><i>W</i><i>T</i><i>F</i><i>S</i><i>S</i></div><div class="dg">${cells}</div></div>`;
  }).join("")}</div>`;
}

// "At a glance" rows. tz: the visitor's time zone (the page is built with the bootcamp's own one).
export function glance(b: Bootcamp, now = Date.now(), tz = b.session_tz || "Europe/Paris") {
  const s = state(b, now);
  let html = b.format ? `<div class="gr"><dt>Format</dt><dd>${esc(b.format)}</dd></div>` : "";
  html += timeRow(b, tz) + datesRow(b, tz);
  html += [["Level", b.level], ["Group", b.group_size]].filter(([, v]) => v).map(([k, v]) => `<div class="gr"><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  if (!s.waitlist) {
    const price = s.earlyOpen
      ? `<b>${money(b, b.early_price)}</b> <s>${money(b, b.regular_price)}</s> <small>early bird until ${dayLabel(b.early_ends)}</small>`
      : `<b>${money(b, b.regular_price)}</b>`;
    html += `<div class="gr gprice"><dt>Price</dt><dd>${s.soldOut ? "<b>Sold out</b> " : ""}${price}</dd></div>`;
    if (num(b.self_price) !== null) html += `<div class="gr clubp"><dt>Self-Study members</dt><dd><b>${money(b, b.self_price)}</b><a href="${APP_BOOTCAMPS}" target="_blank" rel="noopener">Buy it in the app →</a></dd></div>`;
    if (num(b.club_price) !== null) html += `<div class="gr clubp"><dt>Club members</dt><dd><b>${money(b, b.club_price)}</b>${clubSave(b, now)}<a href="${CLUB_PAGE}">Join the Club →</a></dd></div>`;
    if (b.signup_by) html += `<div class="gr"><dt>Sign up by</dt><dd>${dayLabel(b.signup_by)}</dd></div>`;
  }
  return html;
}
function clubSave(b: Bootcamp, now = Date.now()) {
  const s = state(b, now), ref = num(s.earlyOpen ? b.early_price : b.regular_price), c = num(b.club_price);
  return ref !== null && c !== null && ref > c ? ` <span class="save">save ${money(b, ref - c)}</span>` : "";
}
// one line of the Club band on /bootcamps
export const clubLine = (b: Bootcamp, now = Date.now()) => { const s = state(b, now); return `<span>${esc(b.title)}</span><s>${money(b, s.earlyOpen ? b.early_price : b.regular_price)}</s><b>${money(b, b.club_price)}</b>`; };
// The Club banner above the tickets
export function clubBanner(b: Bootcamp, now = Date.now()) {
  const s = state(b, now); if (s.waitlist || num(b.club_price) === null) return "";
  return `<div class="clubban"><img src="/img/club/mz-speak.webp" alt="" width="120" height="140" loading="lazy" /><div><b>Club members pay ${money(b, b.club_price)}${clubSave(b, now)}</b>
    <p>The Club also gives you 30+ live speaking sessions a month and the whole Mandarin Zest app, from US$39 a month. Cancel anytime.</p></div><a class="btn" href="${CLUB_PAGE}">See the Club</a></div>`;
}

// The price line on the /bootcamps cards
export function cardPrice(b: Bootcamp, now = Date.now()) {
  const s = state(b, now);
  if (s.waitlist) return `<span class="cpr wl">${s.finished || s.closed ? "Join the waitlist for the next cohort" : "Join the waitlist"}</span>`;
  if (s.soldOut) return `<span class="cpr wl">Sold out · join the waitlist for the next cohort</span>`;
  return `<span class="cpr">${s.earlyOpen ? `<b>${money(b, b.early_price)}</b> <s>${money(b, b.regular_price)}</s>` : `<b>${money(b, b.regular_price)}</b>`}</span>${num(b.club_price) !== null ? `<span class="cclub">Club members <b>${money(b, b.club_price)}</b>${clubSave(b, now)}</span>` : ""}`;
}

// The tickets in "Save your spot": early bird, standard, Self-Study members, Club members (or nothing on the waitlist).
// Sold out: the same tickets with their buttons off.
export function tickets(b: Bootcamp, now = Date.now()) {
  const s = state(b, now);
  if (s.waitlist) return "";
  const off = s.soldOut, t: string[] = [];
  if (s.earlyOpen) t.push(ticket("Early bird", money(b, b.early_price), `Ends ${dayLabel(b.early_ends)}`,
    `Save ${money(b, s.saving)} when you book by ${dayLabel(b.early_ends)}.`, off ? "" : b.early_link, "Book at early bird price", "best", off));
  t.push(ticket("Standard", money(b, b.regular_price), s.earlyOpen ? "" : (b.signup_by ? `Until ${dayLabel(b.signup_by)}` : ""),
    s.earlyOpen ? `After ${dayLabel(b.early_ends)}${b.signup_by ? `, until registration closes on ${dayLabel(b.signup_by)}` : ""}.` : (b.signup_by ? `Registration closes on ${dayLabel(b.signup_by)}.` : ""),
    off ? "" : b.regular_link, "Book now", s.earlyOpen ? "" : "best", off));
  if (num(b.self_price) !== null) t.push(ticket("Self-Study members", money(b, b.self_price), "In the app",
    "Self-Study members buy it in the Mandarin Zest app.", off ? "" : APP_BOOTCAMPS, "Buy in the app", "club", off));
  if (num(b.club_price) !== null) t.push(ticket("Club members", money(b, b.club_price), "Lowest price",
    "Club members get the lowest price and buy it in the app.", off ? "" : CLUB_PAGE, "Not a member? See the Club", "club", off));
  return t.join("");
}
function ticket(name: string, price: string, badge: string, note: string, href: string, cta: string, cls: string, soldOut = false) {
  const out = /^https?:/.test(href);
  if (soldOut) return `<div class="tk ${cls}"><div class="tkh"><b>${name}</b></div><p class="tkp">${esc(price)}</p><p class="tkn">${esc(note)}</p><span class="btn off">Sold out</span></div>`;
  return `<div class="tk ${cls}"><div class="tkh"><b>${name}</b>${badge ? `<span>${esc(badge)}</span>` : ""}</div><p class="tkp">${esc(price)}</p><p class="tkn">${esc(note)}</p>` +
    (href ? `<a class="btn ${cls === "club" ? "ghost" : ""}" href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ""}>${esc(cta)}</a>` : `<span class="btn off">Link coming soon</span>`) + `</div>`;
}

export const waitlistSrc = (b: Bootcamp) => `${WAITLIST}?bootcamp=${encodeURIComponent(b.slug)}&name=${encodeURIComponent(b.title)}`;
export const upcoming = (all: Bootcamp[]) => all.filter((b) => b.status !== "hidden" && b.status !== "past").sort((a, b) => a.sort - b.sort);
