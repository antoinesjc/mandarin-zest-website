// Dashboard › Agent (31 Dec 2026): today's brief, conversations, and the floating "Ask" chat on every page.
// Backend: supabase/functions/agent (Claude, reads the whole dashboard read-only, never sends anything).
type Ctx = { sb: any; view: HTMLElement; toast: (t: string, bad?: boolean) => void; esc: (s: any) => string };

const PAGES: Record<string, string> = { stats: "Website stats", members: "Members", crm: "CRM", email: "Email", list: "Articles", edit: "Articles", bootcamp: "Bootcamps", bcpeople: "Bootcamp participants", trials: "Club trials", images: "Images", agent: "Agent" };
const pageName = () => { const h = location.hash.slice(1) || "stats"; const k = Object.keys(PAGES).find((p) => h === p || h.startsWith(p + "-") || (p === "bootcamp" && h.startsWith("bootcamps"))); return k ? PAGES[k] : h; };

// small, safe markdown: **bold**, `code`, lists, ### headings, links
export function md(src: string, esc: (s: any) => string) {
  const inline = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const out: string[] = []; let list: string | null = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of String(src || "").split("\n")) {
    const l = raw.trimEnd();
    const ul = /^\s*[-•*]\s+(.*)/.exec(l), ol = /^\s*\d+[.)]\s+(.*)/.exec(l), h = /^#{1,4}\s+(.*)/.exec(l);
    if (ul || ol) { const t = ul ? "ul" : "ol"; if (list !== t) { close(); out.push(`<${t}>`); list = t; } out.push(`<li>${inline((ul || ol)![1])}</li>`); continue; }
    close();
    if (h) out.push(`<h4>${inline(h[1])}</h4>`); else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  close();
  return out.join("");
}

async function call(sb: any, body: any) {
  const { data, error } = await sb.functions.invoke("agent", { body });
  if (data?.error) throw new Error(data.error);
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep */ }
    throw new Error(msg);
  }
  return data;
}

/* ---------------- a chat box (used by the tab and the floating panel) ---------------- */
function chatBox(c: Ctx, el: HTMLElement, opts: { key: string; page?: () => string; placeholder: string }) {
  let thread: string | null = sessionStorage.getItem(opts.key);
  el.innerHTML = `<div class="agmsgs" aria-live="polite"></div><form class="aginp"><textarea rows="1" placeholder="${c.esc(opts.placeholder)}" aria-label="Ask the agent"></textarea><button class="btn" type="submit">Ask</button></form>`;
  const box = el.querySelector<HTMLElement>(".agmsgs")!, form = el.querySelector("form")!, ta = el.querySelector("textarea")!;
  const add = (role: string, text: string, cls = "") => { const d = document.createElement("div"); d.className = `agm ${role} ${cls}`; d.innerHTML = role === "assistant" ? md(text, c.esc) : c.esc(text).replace(/\n/g, "<br>"); box.appendChild(d); box.scrollTop = box.scrollHeight; return d; };
  const load = async (id: string | null) => {
    thread = id; box.innerHTML = "";
    if (id) sessionStorage.setItem(opts.key, id); else sessionStorage.removeItem(opts.key);
    if (!id) { box.innerHTML = `<p class="agempty">Ask about your trials, members, emails, website, bootcamps or CRM. It reads the dashboard's data and can draft messages for you. It never sends anything.</p>`; return; }
    try { const d = await call(c.sb, { action: "thread", thread_id: id }); (d.messages || []).forEach((m: any) => add(m.role, m.text)); } catch (e: any) { add("assistant", e.message, "err"); }
  };
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 160) + "px"; });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const q = ta.value.trim(); if (!q) return;
    box.querySelector(".agempty")?.remove();
    add("user", q); ta.value = ""; ta.style.height = "auto";
    const wait = add("assistant", "Looking at the data…", "wait");
    (form.querySelector("button") as HTMLButtonElement).disabled = true;
    try {
      const d = await call(c.sb, { action: "chat", thread_id: thread, message: q, page: opts.page?.() || "" });
      wait.remove(); add("assistant", d.reply);
      if (d.thread_id && d.thread_id !== thread) { thread = d.thread_id; sessionStorage.setItem(opts.key, d.thread_id); }
      el.dispatchEvent(new CustomEvent("agent:saved"));
    } catch (err: any) { wait.remove(); add("assistant", err.message, "err"); }
    (form.querySelector("button") as HTMLButtonElement).disabled = false; ta.focus();
  };
  load(thread);
  return { load, newChat: () => load(null), get id() { return thread; } };
}

/* ---------------- the Agent tab ---------------- */
export async function agentView(c: Ctx) {
  const { sb, view, esc } = c;
  view.innerHTML = `
    <div class="bar"><h1>Agent</h1><span class="grow"></span><span class="note">Reads the whole dashboard. It drafts, you decide: it never sends or changes anything.</span></div>
    <section class="sc agbrief"><header><h2>Today</h2><span class="grow"></span><button class="btn alt sm" id="agRe" type="button">Write a new brief</button></header><div id="agB"><p class="note">Writing today's brief (about a minute the first time each day)…</p></div></section>
    <div class="aggrid">
      <section class="sc agthreads"><header><h2>Conversations</h2><button class="btn alt sm" id="agNew" type="button">+ New</button></header><div id="agT"><p class="note">Loading…</p></div></section>
      <section class="sc agchat"><header><h2>Ask</h2></header><div id="agC"></div></section>
    </div>`;
  const brief = async (fresh = false) => {
    const b = view.querySelector<HTMLElement>("#agB")!;
    if (fresh) b.innerHTML = `<p class="note">Writing a new brief…</p>`;
    try { const d = await call(sb, { action: "brief", fresh }); b.innerHTML = `<div class="agmd">${md(d.content, esc)}</div>`; }
    catch (e: any) { b.innerHTML = `<p class="msg">${esc(e.message)}</p>`; }
  };
  const chat = chatBox(c, view.querySelector("#agC")!, { key: "mz-agent-tab", page: () => "Agent", placeholder: "Ask anything about your business…" });
  const threads = async () => {
    const t = view.querySelector<HTMLElement>("#agT")!;
    try {
      const d = await call(sb, { action: "threads" });
      t.innerHTML = (d.threads || []).length ? `<ul class="agtl">${d.threads.map((x: any) => `<li><button type="button" data-th="${x.id}" class="${x.id === chat.id ? "on" : ""}"><b>${esc(x.title || "Conversation")}</b><small>${esc(x.page || "")}${x.page ? " · " : ""}${new Date(x.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small></button></li>`).join("")}</ul>` : `<p class="note">No conversations yet.</p>`;
    } catch (e: any) { t.innerHTML = `<p class="msg">${esc(e.message)}</p>`; }
  };
  view.querySelector("#agC")!.addEventListener("agent:saved", threads);
  view.querySelector("#agT")!.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-th]"); if (b) { chat.load(b.dataset.th!); view.querySelectorAll("[data-th]").forEach((x) => x.classList.toggle("on", x === b)); } });
  (view.querySelector("#agNew") as HTMLElement).onclick = () => { chat.newChat(); view.querySelectorAll("[data-th]").forEach((x) => x.classList.remove("on")); };
  (view.querySelector("#agRe") as HTMLElement).onclick = () => brief(true);
  threads(); brief();
}

/* ---------------- the floating "Ask" button on every page ---------------- */
let floatOn = false;
export function agentFloat(c: Ctx) {
  if (floatOn) return; floatOn = true;
  const fab = document.createElement("button");
  fab.type = "button"; fab.className = "agfab"; fab.textContent = "Ask"; fab.title = "Ask the agent";
  const pop = document.createElement("div");
  pop.className = "agpop"; pop.hidden = true;
  pop.innerHTML = `<header><span><b>Agent</b><small>on: <span class="agpg"></span></small></span><span><button type="button" class="agx" data-new title="New conversation">New</button><button type="button" class="agx" data-close aria-label="Close">✕</button></span></header><div class="agbody"></div>`;
  document.body.append(fab, pop);
  const chat = chatBox(c, pop.querySelector(".agbody")!, { key: "mz-agent-float", page: pageName, placeholder: "Ask about this page or anything else…" });
  const sync = () => { fab.hidden = location.hash.slice(1) === "agent"; if (fab.hidden) pop.hidden = true; pop.querySelector(".agpg")!.textContent = pageName(); };
  fab.onclick = () => { pop.hidden = !pop.hidden; sync(); if (!pop.hidden) pop.querySelector("textarea")?.focus(); };
  pop.querySelector("[data-close]")!.addEventListener("click", () => (pop.hidden = true));
  pop.querySelector("[data-new]")!.addEventListener("click", () => chat.newChat());
  window.addEventListener("hashchange", sync); sync();
}
