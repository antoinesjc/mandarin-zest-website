// Dashboard agent (31 Dec 2026). Admins only (checked with the caller's own sign-in). Claude (ANTHROPIC_API_KEY secret)
// reads the whole dashboard through public.agent_sql (one read-only SELECT, through the agent_reader role: no secrets)
// and keeps notes in agent_notes. Conversations: agent_threads. Daily brief: agent_briefs (one per Taiwan day).
//   { action: "chat", thread_id?, message, page? } -> { thread_id, reply }
//   { action: "brief", fresh? }                    -> { day, content }
//   { action: "threads" }                          -> { threads: [{ id, title, page, updated_at }] }
//   { action: "thread", thread_id }                -> { messages: [{ role, text }] }
// It never sends or changes anything: it drafts, and Antoine or Dorota act.
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "claude-sonnet-5-5";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// deno-lint-ignore no-explicit-any
type O = Record<string, any>;
const taiwanDay = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

const GUIDE = `You are the assistant inside the Mandarin Zest website dashboard, working for Antoine (founder) and Dorota (manages bootcamps and partners).
Mandarin Zest teaches Chinese: an app (Zest Town: flashcards, graded readers, HSK textbooks, games), a live speaking Club with native teachers, and bootcamps.
Plans (Stripe): Self-Study US$10/month or US$99/year; Club US$39/month or US$390/year (older members pay less: US$20 or US$25, or €18). New users get a 7-day free app trial.
Bootcamps have four prices: early bird, standard, Self-Study members, Club members (site_bootcamps), and a seat limit (max_students).
Your job: help sell more memberships and make their work smoother. Find the facts in the data, then say what to do, with drafts they can send.

How to work:
- The table list with every column is below: don't query information_schema. Combine what you need into few queries (joins, CTEs, several counts in one SELECT): aim for 2 to 6 queries, then answer. Each query costs money: never explore "just to see".
- Get every number from the data with the sql tool (one SELECT per call; you may call it several times). Never guess or invent numbers, names or events. If the data can't answer, say so and say what would.
- Times are stored in UTC; Antoine is in Taiwan (UTC+8). Money: say the currency.
- Useful tables: trials (7-day app trials; source = their answer to "where did you hear about us"), app_events (kind 'open' = app visits), town_events (what they did in the app),
  members_stripe and members_manual (who has access; members_manual role member/self with no Stripe = free friends), site_cache key 'stripe-members' (data.members: the full Stripe member list with plan, pay, paid, codes; data.months: monthly revenue),
  mk_contacts (email list: sources, tags, seg, open_n, click_n, clicked, pdfs, level), mk_campaigns and mk_sends (each email sent, opened_at, clicked_at), site_events (website counter, since 22 Dec 2026),
  site_trials (Club trial session bookings: a non-member pays US$2.50 to join one live session; paid_at, session_start, session_title, host, refunded; this is the Club's best converting step),
  site_bootcamps and site_bc_people (bootcamps and participants), bootcamp_requests, site_crm_people and site_crm_notes (CRM), site_messages (contact form), sessions and interests (live Club sessions and who said "I'm in"), profiles (app profiles), agent_user_emails (user_id → email and last sign-in: use it to link anyone's email to their app activity by user_id).
- Early bird prices only count while today is on or before early_ends.
- Write in plain, warm English. Short. No em dashes, no corporate filler, no hype. Write "pinyin", never "Taiwan pinyin". Use bullet points only for lists of people or actions.
- Drafts of emails or messages: write them ready to paste, signed by Antoine or Dorota as fits. You can't send anything; say who should send it.
- Use the remember tool when they tell you something worth keeping (a decision, a preference, a fact about the business). Notes so far are below.`;

let SCHEMA = "";
async function schema() {
  if (SCHEMA) return SCHEMA;
  const { data } = await db.rpc("agent_sql", { q: "select table_name t, string_agg(column_name || ' ' || data_type, ', ' order by ordinal_position) c from information_schema.columns where table_schema = 'public' group by table_name order by table_name" });
  SCHEMA = (data || []).map((r: O) => `${r.t}(${String(r.c).replace(/timestamp with time zone/g, "timestamptz").replace(/character varying/g, "varchar")})`).join("\n");
  return SCHEMA;
}

const TOOLS = [
  { name: "sql", description: "Run one read-only PostgreSQL SELECT (or WITH ... SELECT) on the Mandarin Zest database and get up to 300 rows as JSON. Secrets aren't readable.",
    input_schema: { type: "object", properties: { query: { type: "string" }, why: { type: "string", description: "What you want to find out, in a few words" } }, required: ["query"] } },
  { name: "remember", description: "Save a short note for later conversations (a decision, a preference, a fact Antoine or Dorota told you).",
    input_schema: { type: "object", properties: { note: { type: "string" } }, required: ["note"] } },
];

async function claude(system: O[], messages: O[], final = false) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new Error("NOKEY");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    // final: no more tools, answer now with what it found
    body: JSON.stringify({ model: MODEL, max_tokens: 4096, system, tools: TOOLS, messages: cacheTail(messages), ...(final ? { tool_choice: { type: "none" } } : {}) }),
  });
  const b = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error("BADKEY");
  if (!r.ok) throw new Error(`Claude: ${b?.error?.message || r.status}`);
  const u = b.usage || {};
  await db.from("agent_usage").insert({ input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cache_read: u.cache_read_input_tokens ?? 0, cache_write: u.cache_creation_input_tokens ?? 0 });
  return b;
}
// mark the end of the conversation so far as cached: the next round re-reads it at a tenth of the price (1 Jan 2027)
function cacheTail(messages: O[]) {
  if (!messages.length) return messages;
  const out = messages.slice(0, -1), last = messages[messages.length - 1];
  const parts = typeof last.content === "string" ? [{ type: "text", text: last.content }] : [...last.content];
  parts[parts.length - 1] = { ...parts[parts.length - 1], cache_control: { type: "ephemeral" } };
  return [...out, { ...last, content: parts }];
}

// one turn: ask Claude, run its tool calls, repeat until it answers. Past 10 rounds or 80 seconds it must answer with
// what it found (1 Jan 2027: a broad question ran out of rounds and gave no answer at all).
async function run(history: O[], page: string, extra = "") {
  const { data: notes } = await db.from("agent_notes").select("note, created_at").order("created_at").limit(200);
  const system = [
    { type: "text", text: GUIDE + `\n\nNotes saved so far:\n${(notes || []).map((n: O) => `- ${n.note}`).join("\n") || "(none yet)"}\n\nDatabase tables (public schema):\n${await schema()}`, cache_control: { type: "ephemeral" } },
    { type: "text", text: `Today in Taiwan: ${taiwanDay()}. ${page ? `They're on the dashboard page "${page}" right now: favour that topic when the question is vague.` : ""}${extra}` },
  ];
  const msgs = [...history], t0 = Date.now();
  let forceAnswer = false;
  for (let i = 0; i < 11; i++) {
    const last = forceAnswer || i === 10 || Date.now() - t0 > 80e3;
    const res = await claude(system, msgs, last);
    // cut off by the length limit: drop a half-written query; if there's no text yet, ask for the answer now
    if (res.stop_reason === "max_tokens") {
      const kept = (res.content || []).filter((c: O) => c.type === "text");
      if (kept.length && !last) { msgs.push({ role: "assistant", content: kept }, { role: "user", content: "Your reply was cut off. Give the full answer now, shorter, without more queries." }); forceAnswer = true; continue; }
      if (!kept.length && !last) { forceAnswer = true; continue; }
      res.content = kept; res.stop_reason = "end_turn";
    }
    msgs.push({ role: "assistant", content: res.content });
    const calls = (res.content || []).filter((c: O) => c.type === "tool_use");
    if (last || !calls.length || res.stop_reason !== "tool_use") break;
    const results: O[] = [];
    for (const c of calls) {
      let out = "";
      if (c.name === "sql") {
        const { data, error } = await db.rpc("agent_sql", { q: String(c.input?.query || "") });
        out = error ? `Error: ${error.message}` : JSON.stringify(data);
        if (out.length > 8000) out = out.slice(0, 8000) + ` …(cut: ${(data || []).length} rows in all; aggregate or limit the query)`;
      } else if (c.name === "remember") {
        const note = String(c.input?.note || "").trim().slice(0, 500);
        if (note) await db.from("agent_notes").insert({ note });
        out = note ? "Saved." : "Nothing to save.";
      }
      results.push({ type: "tool_result", tool_use_id: c.id, content: out });
    }
    msgs.push({ role: "user", content: results });
  }
  const last = msgs[msgs.length - 1];
  const text = last.role === "assistant" ? (last.content || []).filter((c: O) => c.type === "text").map((c: O) => c.text).join("\n").trim() : "";
  return { msgs, text: text || "I couldn't finish that one. Try asking it in a narrower way.", failed: !text };
}

// what the dashboard shows: the questions and answers only (the tool steps stay in the saved history)
const visible = (msgs: O[]) => msgs.flatMap((m) => {
  const parts = typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content || [];
  const text = parts.filter((p: O) => p.type === "text").map((p: O) => p.text).join("\n").trim();
  return text ? [{ role: m.role, text }] : [];
});

const BRIEF = `Write today's brief for Antoine. Look at the data first (several queries): free trials in the last 7 and 30 days and how many became paying members,
trial users on days 1 to 6 who are worth a personal nudge, members likely to cancel (no app visit in 2+ weeks, monthly), Self-Study members who could move to the Club
and monthly members who could go yearly, the last emails' opens and clicks, people who clicked an email but have no trial or plan, open bootcamp seats, new CRM applicants and contact messages not handled.
Then give the 3 to 5 most useful things to do today, most valuable first. For each: a bold one-line title, the numbers behind it, and the action, with a ready-to-send draft when it helps.
Name people only by first name and email. Keep it under 450 words.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // the server (pg_cron's morning brief, tests) can call it with the sync secret instead of a sign-in
    const sync = req.headers.get("x-sync-secret") || "";
    let me: O | null = null;
    if (sync.length >= 20) {
      const { data: key } = await db.rpc("app_secret", { p_name: "sync_secret" });
      if (!key || sync !== key) return json({ error: "Not allowed" }, 401);
      me = { user: { id: "00000000-0000-0000-0000-000000000000" } }; // server: conversations it starts have no person
    } else {
      const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } }, auth: { persistSession: false } });
      const { data } = await user.auth.getUser();
      const { data: isAdmin } = await user.rpc("site_is_admin");
      if (!data?.user || !isAdmin) return json({ error: "Admins only" }, 403);
      me = data;
    }
    const b = await req.json().catch(() => ({}));

    if (b.action === "threads") {
      const { data } = await db.from("agent_threads").select("id, title, page, updated_at").order("updated_at", { ascending: false }).limit(40);
      return json({ threads: data || [] });
    }
    if (b.action === "thread") {
      const { data } = await db.from("agent_threads").select("messages").eq("id", b.thread_id).maybeSingle();
      return json({ messages: visible(data?.messages || []) });
    }
    if (b.action === "brief") {
      const day = taiwanDay();
      if (!b.fresh) { const { data } = await db.from("agent_briefs").select("content").eq("day", day).maybeSingle(); if (data) return json({ day, content: data.content }); }
      const { text, failed } = await run([{ role: "user", content: BRIEF }], "Agent");
      if (failed) return json({ error: "Couldn't write the brief this time. Press \"Write a new brief\" to try again." }, 500);
      await db.from("agent_briefs").upsert({ day, content: text, created_at: new Date().toISOString() });
      return json({ day, content: text });
    }
    if (b.action === "chat") {
      const message = String(b.message || "").trim().slice(0, 4000);
      if (!message) return json({ error: "Empty message" }, 400);
      let id = b.thread_id as string | null, history: O[] = [];
      if (id) { const { data } = await db.from("agent_threads").select("messages").eq("id", id).maybeSingle(); history = data?.messages || []; }
      // keep the context reasonable: the last 30 messages, starting on a question
      let hist = history.slice(-30); while (hist.length && (hist[0].role !== "user" || typeof hist[0].content !== "string")) hist = hist.slice(1);
      const { msgs, text } = await run([...hist, { role: "user", content: message }], String(b.page || ""));
      // saved tool results are trimmed, so long conversations stay light
      const all = [...history.slice(0, history.length - hist.length), ...msgs].map((m) => Array.isArray(m.content)
        ? { ...m, content: m.content.map((c: O) => c.type === "tool_result" && typeof c.content === "string" && c.content.length > 3000 ? { ...c, content: c.content.slice(0, 3000) + " …(trimmed)" } : c) } : m);
      if (id) await db.from("agent_threads").update({ messages: all, page: b.page || null, updated_at: new Date().toISOString() }).eq("id", id);
      else {
        const { data } = await db.from("agent_threads").insert({ user_id: me!.user.id, title: message.slice(0, 80), page: b.page || null, messages: all }).select("id").single();
        id = data?.id;
      }
      return json({ thread_id: id, reply: text });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    const m = String((e as Error)?.message || e);
    if (m === "NOKEY") return json({ error: "The AI key isn't set. Add ANTHROPIC_API_KEY in Supabase › Edge Functions › Secrets.", key: "missing" }, 503);
    if (m === "BADKEY") return json({ error: "The AI key has expired or was revoked. Create a new one at console.anthropic.com/settings/keys and replace ANTHROPIC_API_KEY in Supabase › Edge Functions › Secrets.", key: "expired" }, 503);
    console.error(e);
    return json({ error: m }, 500);
  }
});
