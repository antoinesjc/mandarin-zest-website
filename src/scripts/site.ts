// Small site-wide behaviours: mobile menu, self-resizing widget iframes, analytics consent.

// mobile menu
const menu = document.querySelector<HTMLButtonElement>(".menu");
const nav = document.getElementById("nav");
menu?.addEventListener("click", () => {
  const open = nav!.classList.toggle("open");
  menu.setAttribute("aria-expanded", String(open));
});

// Mandarin Zest widgets (GitHub Pages) report their height with postMessage({ mz: "height", h })
window.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || d.mz !== "height" || typeof d.h !== "number") return;
  for (const f of document.querySelectorAll<HTMLIFrameElement>("iframe")) {
    // the free tools measure their own frame (see [tool].astro): their reports would make it grow forever
    if (f.contentWindow === e.source) { if (!f.closest(".tframe")) f.style.height = Math.ceil(d.h) + "px"; break; }
  }
});

// analytics consent (Google Analytics stays off until the visitor agrees)
const w = window as any;
let choice: string | null = null;
try { choice = localStorage.getItem("mz-consent"); } catch {}
if (w.gtag && !choice && !location.pathname.startsWith("/admin")) {
  const bar = document.createElement("div");
  bar.setAttribute("role", "dialog");
  bar.setAttribute("aria-label", "Cookies");
  bar.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:50;max-width:620px;margin:0 auto;background:#173f17;color:#fff;border-radius:18px;padding:14px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:15px;box-shadow:0 10px 30px rgba(0,0,0,.25)";
  bar.innerHTML = `<span style="flex:1 1 240px">We use Google Analytics to see which articles help learners most. Is that OK? <a href="/cookie-policy" style="color:#ffd9c2">Cookie policy</a></span>
    <button data-c="no" style="border:1.5px solid rgba(255,255,255,.4);background:none;color:#fff;border-radius:99px;padding:8px 14px;font-weight:700;cursor:pointer">Only essentials</button>
    <button data-c="yes" style="border:0;background:#ec7a36;color:#fff;border-radius:99px;padding:8px 16px;font-weight:800;cursor:pointer">I agree</button>`;
  bar.addEventListener("click", (e) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>("[data-c]")?.dataset.c;
    if (!c) return;
    try { localStorage.setItem("mz-consent", c); } catch {}
    if (c === "yes") w.gtag("consent", "update", { analytics_storage: "granted" });
    bar.remove();
  });
  document.body.appendChild(bar);
}

// "Free tools" dropdown: click to open, click outside or Escape to close
document.querySelectorAll<HTMLElement>(".dd").forEach((dd) => {
  const b = dd.querySelector("button")!;
  b.addEventListener("click", (e) => { e.stopPropagation(); const o = dd.classList.toggle("open"); b.setAttribute("aria-expanded", String(o)); });
  document.addEventListener("click", (e) => { if (!dd.contains(e.target as Node)) { dd.classList.remove("open"); b.setAttribute("aria-expanded", "false"); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { dd.classList.remove("open"); b.setAttribute("aria-expanded", "false"); } });
});

// leaves drifting in the wind across the dark green town bands, in the open space above and below the content
{
  const cols = ["#7cbf55", "#5c9e3e", "#a6d46e", "#ec7a36", "#7cbf55", "#b9e08a", "#5c9e3e", "#f2a65a", "#a6d46e", "#7cbf55", "#ec7a36", "#8fcc60"];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelectorAll<HTMLElement>("[data-leaves]").forEach((band) => {
    const setW = () => band.style.setProperty("--lw", band.offsetWidth + "px");
    setW(); addEventListener("resize", setW);
    const n = band.offsetWidth < 700 ? 8 : 12;
    for (let i = 0; i < n; i++) {
      const d = document.createElement("div");
      d.className = "leaf"; d.setAttribute("aria-hidden", "true");
      const s = 20 + Math.random() * 14;
      d.style.width = d.style.height = s + "px";
      const top = i % 2 ? 2 + Math.random() * 9 : 88 + Math.random() * 8;
      d.style.top = top + "%";
      if (still) d.style.left = Math.random() * 95 + "%";
      d.style.animationDuration = 14 + Math.random() * 10 + "s";
      d.style.animationDelay = -Math.random() * 22 + "s";
      d.innerHTML = `<svg viewBox="0 0 24 24" style="animation-duration:${(1.6 + Math.random() * 1.8).toFixed(2)}s"><path d="M3 21C3 11 10 3 21 3c0 11-8 18-18 18z" fill="${cols[i % cols.length]}"/><path d="M4 20L18 6" stroke="#173f17" stroke-opacity=".4" stroke-width="1.3" fill="none"/></svg>`;
      band.appendChild(d);
    }
  });
}

// Cookie-free stats (Dec 2026): page views, leads, checkouts and clicks to the app go to our own counter
// (Supabase function site-hit). No cookie, no personal data; see /cookie-policy. Widget events also go to GA, which
// follows the visitor's consent.
const HIT = `${w.MZ?.sbUrl}/functions/v1/site-hit`;
const isAdmin = location.pathname.startsWith("/admin");
function hit(k: string, n?: string) {
  if (isAdmin || !w.MZ?.sbUrl) return;
  const q = new URLSearchParams(location.search);
  let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
  const body = JSON.stringify({ k, n, p: location.pathname, h: location.host, r: k === "view" ? document.referrer : "", us: q.get("utm_source"), um: q.get("utm_medium"), uc: q.get("utm_campaign"), tz });
  try { fetch(HIT, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {}); } catch {}
}
(w as any).mzHit = hit;
hit("view");
// widgets (GitHub Pages iframes) post {mz:"track", ga:{event, params}}: same events as on the old site
window.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || d.mz !== "track" || !d.ga?.event) return;
  const ev = String(d.ga.event), p = d.ga.params || {};
  if (w.gtag) w.gtag("event", ev, p);
  if (ev === "generate_lead") hit("lead", p.lead_source);
  else if (ev === "begin_checkout") hit("checkout", p.item_name || p.items?.[0]?.item_name || p.plan || "");
  else if (ev === "purchase") hit("purchase", p.item_name || p.items?.[0]?.item_name || p.plan || "");
  else hit("event", ev);
});
// clicks to the app (the main thing the site sells)
document.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest?.("a") as HTMLAnchorElement | null;
  if (!a || !/app\.mandarinzest\.com/.test(a.href)) return;
  const label = (a.closest("[data-cta]") as HTMLElement | null)?.dataset.cta || (a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60);
  hit("app_click", label);
  if (w.gtag) w.gtag("event", "app_click", { link_text: label });
}, { capture: true });
