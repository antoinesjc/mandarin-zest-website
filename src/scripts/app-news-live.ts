// "Recently added" on the app page: the page is built with the newest rows of app_news; this reads them again when
// the page opens, so a feature added in the dashboard (/admin#news) or when it ships shows up before the next build.
const MZ = (window as any).MZ;
const ICONS = ["arcade", "callig", "house", "library", "post", "temple", "tree-6", "uni-gate", "uni-gong", "uni-hall", "uni-pagoda"];
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const box = document.querySelector<HTMLElement>("[data-news]");
if (box && MZ?.sbUrl) {
  fetch(`${MZ.sbUrl}/rest/v1/app_news?select=title,text,icon&published=is.true&order=added_on.desc,id.desc&limit=4`, { headers: { apikey: MZ.sbKey } })
    .then((r) => (r.ok ? r.json() : null))
    .then((rows: { title: string; text: string; icon: string }[] | null) => {
      if (!rows?.length) return;
      box.innerHTML = rows.map((n) => `<div class="gi"><img class="px" src="/img/home/${ICONS.includes(n.icon) ? n.icon : "house"}.png" alt="" loading="lazy" /><span><b>${esc(n.title)}</b>${esc(n.text)}</span></div>`).join("");
    })
    .catch(() => {});
}
