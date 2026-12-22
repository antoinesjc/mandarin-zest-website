// Keeps the upcoming-bootcamp card inside articles current: reads the bootcamps from the database when the page
// opens, so the bootcamp shown, its dates, prices and seats follow the dashboard without waiting for the next build.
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
      const b = (want && open.find((x) => x.slug === want)) || open[0] || camps[0];
      if (!b) return;
      const s = state(b, now);
      const from = !s.waitlist ? money(b, s.earlyOpen ? b.early_price : b.regular_price) : "";
      const starts = !s.waitlist && b.start_date ? dayLabel(b.start_date, true) : "";
      const q = (k: string) => el.querySelector<HTMLElement>(`[data-cf=${k}]`);
      q("ey")!.textContent = (s.waitlist ? "Coming soon" : "Upcoming bootcamp") + (starts ? ` · starts ${starts}` : "");
      q("title")!.textContent = b.title;
      q("lead")!.textContent = b.headline;
      q("chips")!.innerHTML = `<span>${esc(b.dates_label)}</span>` + (from ? `<span>from ${esc(from)}</span>` : "") + (b.club_price != null && !s.waitlist ? `<span class="clp">Club members ${esc(money(b, b.club_price))}</span>` : "");
      const a = q("href") as HTMLAnchorElement; a.href = `/bootcamps/${b.slug}`; a.textContent = s.waitlist ? "Join the waitlist" : "See this bootcamp";
      q("seats")!.textContent = s.seats ? `${s.seats} seat${s.seats === 1 ? "" : "s"} left` : "";
      const img = q("img") as HTMLImageElement; if (b.image && img.getAttribute("src") !== b.image) img.src = b.image;
    });
  } catch {}
})();
