// Dashboard › What's new (29 Dec 2026): the app's new features (table app_news). The 4 newest published rows show on the
// app page ("New things in Zest Town all the time"), live, no build needed. A row is added each time a feature ships
// (club-app CLAUDE.md); here you can add one yourself, fix the wording, change the date or icon, hide or delete it.
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string; setDirty: (d: boolean) => void };

const ICONS: [string, string][] = [["house", "House"], ["library", "Library"], ["uni-hall", "University"], ["uni-gate", "Campus gate"],
  ["uni-pagoda", "Grammar Pagoda"], ["uni-gong", "Pronunciation Gong"], ["temple", "HSK Temple"], ["callig", "Calligraphy School"],
  ["arcade", "Arcade"], ["post", "Post Office"], ["tree-6", "Streak tree"]];
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });

export async function newsView(c: Ctx) {
  const { sb, esc, toast } = c;
  const view = document.createElement("div"); c.view.innerHTML = ""; c.view.appendChild(view);
  view.innerHTML = `<p class="note">Loading…</p>`;
  const load = async () => {
    const { data, error } = await sb.from("app_news").select("*").order("added_on", { ascending: false }).order("id", { ascending: false });
    if (error) { view.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return null; }
    return data as any[];
  };
  let rows = await load(); if (!rows) return;

  const iconSel = (v: string, id = "") => `<select ${id ? `id="${id}"` : 'data-k="icon"'} class="nwico">${ICONS.map(([k, l]) => `<option value="${k}" ${k === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  const row = (n: any, i: number) => {
    const live = n.published && rows!.filter((x) => x.published).indexOf(n) < 4;
    return `<div class="nwrow${n.published ? "" : " off"}" data-id="${n.id}">
      <img class="nwimg" src="/img/home/${esc(n.icon)}.png" alt="">
      <div class="nwtxt"><input data-k="title" value="${esc(n.title)}" maxlength="80" aria-label="Title"><input data-k="text" value="${esc(n.text)}" maxlength="200" aria-label="Short description"></div>
      <div class="nwmeta">${iconSel(n.icon)}<input type="date" data-k="added_on" value="${esc(n.added_on)}" aria-label="Date added"></div>
      <div class="nwact">${live ? `<span class="nwlive">On the app page</span>` : n.published ? `<span class="note">Older</span>` : `<span class="note">Hidden</span>`}
        <button class="btn alt sm" type="button" data-a="save" hidden>Save</button>
        <button class="btn alt sm" type="button" data-a="pub">${n.published ? "Hide" : "Show"}</button>
        <button class="btn alt sm" type="button" data-a="del">Delete</button></div></div>`;
  };
  const draw = () => {
    view.innerHTML = `
      <div class="bar"><h1>What's new in the app</h1></div>
      <p class="note" style="margin:-6px 0 14px">The 4 newest items show on the <a href="/app#growing" target="_blank" rel="noopener">app page</a> under “New things in Zest Town all the time”, straight away, no build needed. An item is added here each time a new feature ships in the app. Change the wording, date or icon, or hide one, whenever you like.</p>
      <section class="sc"><header><h2>Add a new feature</h2></header>
        <div class="nwrow nwnew"><img class="nwimg" id="nimg" src="/img/home/house.png" alt="">
          <div class="nwtxt"><input id="ntitle" maxlength="80" placeholder="Title, e.g. House pets"><input id="ntext" maxlength="200" placeholder="One short line, e.g. Adopt a cat, dog, parrot or hamster"></div>
          <div class="nwmeta">${iconSel("house", "nicon")}<input type="date" id="ndate" value="${today()}"></div>
          <div class="nwact"><button class="btn sm" type="button" id="nadd">Add</button></div></div></section>
      <section class="sc"><header><h2>All items (${rows!.length})</h2></header>${rows!.map(row).join("") || `<p class="note">Nothing yet.</p>`}</section>`;
    const $ = (s: string) => view.querySelector<HTMLInputElement>(s)!;
    $("#nicon").addEventListener("change", () => { (view.querySelector("#nimg") as HTMLImageElement).src = `/img/home/${$("#nicon").value}.png`; });
    $("#nadd").addEventListener("click", async () => {
      const title = $("#ntitle").value.trim(); if (!title) return toast("Give it a title.", true);
      const { error } = await sb.from("app_news").insert({ title, text: $("#ntext").value.trim(), icon: $("#nicon").value, added_on: $("#ndate").value || today() });
      if (error) return toast(error.message, true);
      toast("Added. It's on the app page now."); rows = (await load()) || rows; draw();
    });
    view.querySelectorAll<HTMLElement>(".nwrow[data-id]").forEach((el) => {
      const id = +el.dataset.id!, n = rows!.find((x) => x.id === id)!, save = el.querySelector<HTMLButtonElement>('[data-a="save"]')!;
      el.querySelectorAll<HTMLInputElement>("[data-k]").forEach((inp) => inp.addEventListener("input", () => {
        save.hidden = false; c.setDirty(true);
        if (inp.dataset.k === "icon") (el.querySelector(".nwimg") as HTMLImageElement).src = `/img/home/${inp.value}.png`;
      }));
      save.addEventListener("click", async () => {
        const patch: any = {}; el.querySelectorAll<HTMLInputElement>("[data-k]").forEach((inp) => { patch[inp.dataset.k!] = inp.value.trim(); });
        if (!patch.title) return toast("The title can't be empty.", true);
        const { error } = await sb.from("app_news").update(patch).eq("id", id);
        if (error) return toast(error.message, true);
        c.setDirty(false); toast("Saved."); rows = (await load()) || rows; draw();
      });
      el.querySelector('[data-a="pub"]')!.addEventListener("click", async () => {
        const { error } = await sb.from("app_news").update({ published: !n.published }).eq("id", id);
        if (error) return toast(error.message, true);
        toast(n.published ? "Hidden from the app page." : "Shown again."); rows = (await load()) || rows; draw();
      });
      const del = el.querySelector<HTMLButtonElement>('[data-a="del"]')!; let armed = 0;
      del.addEventListener("click", async () => {
        if (!armed) { del.textContent = "Sure? Click again"; armed = window.setTimeout(() => { armed = 0; del.textContent = "Delete"; }, 4000); return; }
        clearTimeout(armed);
        const { error } = await sb.from("app_news").delete().eq("id", id);
        if (error) return toast(error.message, true);
        toast("Deleted."); rows = (await load()) || rows; draw();
      });
    });
  };
  draw();
}
