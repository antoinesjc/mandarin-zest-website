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
  bar.innerHTML = `<span style="flex:1 1 240px">We use Google Analytics to see which articles help learners most. Is that OK?</span>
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
