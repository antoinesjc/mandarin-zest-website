// Keeps the bootcamp cards inside articles current: reads the bootcamps from the database when the page opens,
// so the next start date and prices follow the dashboard without waiting for the next build.
import { type Bootcamp, state, money, dayLabel, upcoming, esc } from "../lib/bootcamp";
const MZ = (window as any).MZ;
const cards = [...document.querySelectorAll<HTMLElement>("[data-campcta]")];
(async () => {
  if (!cards.length || !MZ) return;
  try {
    const r = await fetch(`${MZ.sbUrl}/rest/v1/site_bootcamps?select=*&status=neq.hidden`, { headers: { apikey: MZ.sbKey } });
    if (!r.ok) return;
    const camps = upcoming((await r.json()) as Bootcamp[]);
    const now = Date.now();
    const open = camps.filter((b) => !state(b, now).waitlist);
    cards.forEach((el) => {
      const want = el.dataset.campcta;
      const b = (want && camps.find((x) => x.slug === want)) || open[0] || camps[0];
      if (!b) return;
      const s = state(b, now);
      const from = !s.waitlist ? money(b, s.earlyOpen ? b.early_price : b.regular_price) : "";
      const starts = !s.waitlist && b.start_date ? dayLabel(b.start_date, true) : "";
      const ey = el.querySelector("[data-cf=ey]"); if (ey) ey.textContent = "Bootcamps" + (starts ? ` · next one starts ${starts}` : "");
      const ch = el.querySelector("[data-cf=chips]");
      if (ch) ch.innerHTML = `<span>${esc(b.title)}${from ? ` · from ${esc(from)}` : s.waitlist ? " · join the waitlist" : ""}</span>` + (b.club_price != null && !s.waitlist ? `<span class="clp">Club members ${esc(money(b, b.club_price))}</span>` : "");
      const a = el.querySelector<HTMLAnchorElement>("[data-cf=href]"); if (a && want) a.href = `/bootcamps/${b.slug}`;
    });
  } catch {}
})();
