// Grows a free tool's frame with its content (same site, so the page can measure it directly).
const f = document.querySelector<HTMLIFrameElement>(".tframe iframe");
if (f) {
  let ro: ResizeObserver | null = null;
  const fit = () => { try { const h = f.contentDocument!.body.scrollHeight; if (Math.abs(f.offsetHeight - h) > 2) f.style.height = h + "px"; } catch {} };
  f.addEventListener("load", () => {
    ro?.disconnect();
    try { const d = f.contentDocument!; d.documentElement.style.overflow = "hidden"; ro = new ResizeObserver(fit); ro.observe(d.body); fit(); setTimeout(fit, 400); setTimeout(fit, 1500); } catch {}
  });
}
