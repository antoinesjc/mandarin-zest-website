// Keeps the cohort details on the bootcamp pages up to date: reads the bootcamps from the database when the page
// opens and redraws dates, time, prices, early bird, seats and status. The page was built with the same data, so
// visitors see it straight away; this only matters after a dashboard edit, before the next build.
// Also shows the session times and calendar in the visitor's time zone, which they can change.
import { tags, glance, tickets, cardPrice, clubBanner, clubLine, state, ZONES, type Bootcamp } from "../lib/bootcamp";

const MZ = (window as any).MZ;
const slugs = [...new Set([...document.querySelectorAll<HTMLElement>("[data-bc]")].map((e) => e.dataset.bc!))];
const rows = new Map<string, Bootcamp>();

let tz = "";
try { tz = localStorage.getItem("mz-tz") || ""; } catch {}
if (!tz) { try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {} }
if (tz && !ZONES.some(([z]) => z === tz)) { try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { tz = ""; } }

function draw(b: Bootcamp) {
  const s = state(b);
  document.querySelectorAll<HTMLElement>(`[data-bc="${b.slug}"]`).forEach((el) => {
    const f = el.dataset.f;
    if (f === "tags") el.innerHTML = tags(b);
    else if (f === "glance") el.innerHTML = glance(b, Date.now(), tz || b.session_tz);
    else if (f === "tickets") el.innerHTML = tickets(b);
    else if (f === "clubban") el.innerHTML = clubBanner(b);
    else if (f === "cardprice") el.innerHTML = cardPrice(b);
    else if (f === "clubline") { el.innerHTML = clubLine(b); el.hidden = s.waitlist || b.club_price === null; }
    else if (f === "dates") el.textContent = b.dates_label || "Dates to be announced";
    else if (f === "level") el.textContent = b.level;
    else if (f === "format") el.textContent = b.format;
    else if (f === "open") el.hidden = s.waitlist;
    else if (f === "wait") el.hidden = !s.waitlist;
    else if (f === "cta") el.textContent = s.waitlist ? "Join the waitlist" : "Save my spot";
  });
}

// changing the time zone redraws every glance box on the page
document.addEventListener("change", (e) => {
  const t = e.target as HTMLSelectElement;
  if (!t.matches("[data-tz]")) return;
  tz = t.value; try { localStorage.setItem("mz-tz", tz); } catch {}
  rows.forEach(draw);
});

// the page's own data first (in the visitor's time zone), then the live data from the database
const own = document.getElementById("bc-data");
if (own) { try { (JSON.parse(own.textContent || "[]") as Bootcamp[]).forEach((b) => { rows.set(b.slug, b); draw(b); }); } catch {} }
(async () => {
  if (!slugs.length || !MZ) return;
  const r = await fetch(`${MZ.sbUrl}/rest/v1/site_bootcamps?select=*&slug=in.(${slugs.join(",")})`, { headers: { apikey: MZ.sbKey } });
  if (!r.ok) return;
  const got = await r.json() as Bootcamp[];
  got.forEach((b) => { rows.set(b.slug, b); draw(b); });
  // Unpublished on the bootcamp board (hidden rows aren't returned) or finished: take it off the page right away,
  // without waiting for the next website build.
  const off = slugs.filter((s) => !got.some((b) => b.slug === s && b.status !== "hidden" && b.status !== "past"));
  off.forEach((s) => document.querySelectorAll<HTMLElement>(`[data-bccard="${s}"]`).forEach((el) => (el.hidden = true)));
  const own = location.pathname.match(/^\/bootcamps\/([^/]+)/);
  if (own && off.includes(own[1]) && !got.some((b) => b.slug === own[1] && b.status === "past")) location.replace("/bootcamps");
})().catch(() => {});
