// Keeps the cohort details on the bootcamp pages up to date: reads the bootcamps from the database when the page
// opens and redraws dates, time, prices, early bird, seats and status. The page was built with the same data, so
// visitors see it straight away; this only matters after a dashboard edit, before the next build.
import { tags, glance, tickets, cardPrice, state, type Bootcamp } from "../lib/bootcamp";

const MZ = (window as any).MZ;
const slugs = [...new Set([...document.querySelectorAll<HTMLElement>("[data-bc]")].map((e) => e.dataset.bc!))];

async function refresh() {
  if (!slugs.length || !MZ) return;
  const r = await fetch(`${MZ.sbUrl}/rest/v1/site_bootcamps?select=*&slug=in.(${slugs.join(",")})`, { headers: { apikey: MZ.sbKey } });
  if (!r.ok) return;
  const rows: Bootcamp[] = await r.json();
  for (const b of rows) {
    const s = state(b);
    document.querySelectorAll<HTMLElement>(`[data-bc="${b.slug}"]`).forEach((el) => {
      const f = el.dataset.f;
      if (f === "tags") el.innerHTML = tags(b);
      else if (f === "glance") el.innerHTML = glance(b);
      else if (f === "tickets") el.innerHTML = tickets(b);
      else if (f === "cardprice") el.innerHTML = cardPrice(b);
      else if (f === "dates") el.textContent = b.dates_label || "Dates to be announced";
      else if (f === "level") el.textContent = b.level;
      else if (f === "format") el.textContent = b.format;
      else if (f === "open") el.hidden = s.waitlist;           // shown while registration is open
      else if (f === "wait") el.hidden = !s.waitlist;          // shown on the waitlist
      else if (f === "cta") { el.textContent = s.waitlist ? "Join the waitlist" : "Save my spot"; }
    });
  }
}
refresh().catch(() => {});
