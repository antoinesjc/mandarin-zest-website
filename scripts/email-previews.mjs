// Email board › Automations: preview copies of every automatic email, rendered from the emails' own code with sample
// data (a learner called Alex), saved to public/admin/email-previews/<key>.html. The board shows them in a frame.
// Run again after changing an email:  node scripts/email-previews.mjs  (needs ../club-app and ../mandarin-zest-class-calendar)
import { transformSync } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const APP = path.resolve(ROOT, "../club-app/supabase/functions");
const WIDGETS = path.resolve(ROOT, "../mandarin-zest-class-calendar");
const OUT = path.join(ROOT, "public/admin/email-previews");
const TMP = path.join(ROOT, "node_modules/.email-previews");
mkdirSync(OUT, { recursive: true }); mkdirSync(TMP, { recursive: true });

// ---- what the email code expects around it: Deno, Supabase, web push, and fetch (Resend calls are caught, not sent)
const chain = () => { const p = new Proxy(function () {}, { get: (_, k) => (k === "then" ? (res) => res({ data: null, error: null }) : p), apply: () => p }); return p; };
let caught = [];
globalThis.Deno = { env: { get: (k) => (k === "SUPABASE_URL" ? "https://eypehvhcqzhwssydvrhn.supabase.co" : "preview") }, serve: () => {} };
globalThis.__createClient = () => chain();
globalThis.__webpush = { setVapidDetails() {}, sendNotification: async () => ({}) };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).includes("api.resend.com")) { caught.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: "preview" }), { status: 200 }); }
  return realFetch(url, init);
};

async function load(file, names) {
  let src = readFileSync(file, "utf8")
    .replace(/^import \{ createClient \} from "npm:[^"]+";$/m, "const createClient = globalThis.__createClient;")
    .replace(/^import webpush from "npm:[^"]+";$/m, "const webpush = globalThis.__webpush;")
    .replace(/^import type .*$/gm, "")
    .replace(/^import .* from "\.\/[^"]+";$/gm, "");
  const extra = names.filter((n) => !new RegExp(`^export (async )?(function|const) ${n}\\b`, "m").test(src));
  if (extra.length) src += `\nexport { ${extra.join(", ")} };\n`;
  const out = path.join(TMP, path.basename(path.dirname(file)) + "-" + path.basename(file, ".ts") + ".mjs");
  writeFileSync(out, transformSync(src, { loader: "ts", format: "esm" }).code);
  return import(pathToFileURL(out).href + "?t=" + Date.now());
}

// a full page around an email (some are fragments), never indexed
const page = (html, subject) => {
  const head = `<meta charset="utf-8"><meta name="robots" content="noindex"><title>${subject.replace(/</g, "&lt;")}</title><base target="_blank">`;
  if (/<html/i.test(html)) return html.replace(/<head>/i, `<head>${head}`);
  return `<!doctype html><html><head>${head}</head><body style="margin:0;padding:24px;background:#fff">${html}</body></html>`;
};
const save = (key, html, subject) => { writeFileSync(path.join(OUT, key + ".html"), page(html, subject)); console.log("ok ", key, "·", subject); };
const lastMail = () => caught[caught.length - 1];
const tryIt = async (key, fn) => { try { await fn(); } catch (e) { console.log("ERR", key, e.message); } };

const ALEX = "alex@example.com";

await tryIt("pdf", async () => {
  const m = await load(path.join(ROOT, "supabase/functions/pdf-send/index.ts"), ["render"]);
  const GHP = "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/";
  const r = m.render([{ id: "hsk-3", title: "New HSK 3 vocabulary list", file: GHP + "downloads/hsk/New-HSK-3-Vocab-List-Mandarin-Zest.pdf", cover: GHP + "downloads/hsk/cover-hsk-3.jpg", hsk: 3 }], { attached: true, unsub: "#" });
  save("pdf", r.html, r.subject);
});
await tryIt("nologin", async () => { const m = await load(path.join(APP, "trial-nologin/index.ts"), ["html", "SUBJECT"]); save("nologin", m.html(ALEX), m.SUBJECT); });
await tryIt("journey", async () => {
  const m = await load(path.join(APP, "trial-journey/index.ts"), ["mail", "html"]);
  for (const [k, words, days] of [["d1", 12, 1], ["d3", 34, 2], ["d5", 58, 4]]) {
    const r = { email: ALEX, name: "Alex", step: k, words, days, level: "hsk12" }, mm = m.mail(r);
    save(k, m.html(r, mm), mm.subject);
  }
});
await tryIt("ending", async () => { const m = await load(path.join(APP, "trial-ending/index.ts"), ["html", "SUBJECT"]); save("ending", m.html("Alex", { words: 58, days: 5 }), m.SUBJECT); });
await tryIt("comeback", async () => { const m = await load(path.join(APP, "trial-comeback/index.ts"), ["html", "SUBJECT"]); save("comeback", m.html("Alex"), m.SUBJECT); });
await tryIt("letters", async () => {
  const m = await load(path.join(APP, "letter-notify/index.ts"), ["sendEmail"]);
  await m.sendEmail(ALEX, "Alex", "✉️ A letter from Mei", "Mei wrote you a short letter in Chinese at the Zest Town Post Office. Open the app to read it and write back.", "https://app.mandarinzest.com/");
  save("letters", lastMail().html, lastMail().subject);
});
await tryIt("hongbao", async () => {
  const m = await load(path.join(APP, "hongbao-notify/index.ts"), ["email"]);
  await m.email(ALEX, "Alex", { title: "🧧 You received a hongbao!", body: "Mei sent you a hongbao: +30 XP. Open the app to see it.", url: "https://app.mandarinzest.com/#/me" });
  save("hongbao", lastMail().html, lastMail().subject);
});
await tryIt("sessions", async () => {
  const m = await load(path.join(APP, "_shared/notify.ts"), ["message", "sendEmail"]);
  const s = { id: "s1", title: "HSK 2 Conversation", starts_at: new Date(Date.now() + 36e5).toISOString(), meet_url: "#", host_name: "Vanessa" };
  const t = { user_id: "u1", email: ALEX, name: "Alex", timezone: "Europe/Brussels", allow_email: true };
  await m.sendEmail(ALEX, "reminder", s, t, m.message("reminder", s, t));
  save("sessions", lastMail().html, lastMail().subject);
});
await tryIt("cancel", async () => {
  const m = await load(path.join(APP, "_shared/cancel.ts"), ["cancelEmail"]);
  const r = m.cancelEmail({ id: "preview", email: ALEX, name: "Alex", tier: "club", plan: "monthly", price_cents: 3900, currency: "usd", ends_at: new Date(Date.now() + 20 * 864e5).toISOString() });
  save("cancel", r.html, r.subject);
});

// the US$2.50 class emails live in a Google Apps Script: run its two email functions with Google's services stubbed
await tryIt("class", async () => {
  const sent = [];
  const pad = (n) => String(n).padStart(2, "0");
  const ctx = {
    console, encodeURIComponent, String, Date,
    Utilities: { formatDate: (d, tz, f) => { const x = new Date(d.toLocaleString("en-US", { timeZone: tz })); const D = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      return f.replace("EEEE", D[x.getDay()]).replace("EEE", D[x.getDay()].slice(0, 3)).replace("MMMM", M[x.getMonth()]).replace("MMM", M[x.getMonth()].slice(0, 3)).replace(/\bd\b/, x.getDate()).replace("HH", pad(x.getHours())).replace("mm", pad(x.getMinutes())); } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(WIDGETS, "apps-script/trial-bookings.gs"), "utf8"), ctx);
  ctx.mzSend = (o) => sent.push(o);
  const start = new Date(Date.now() + 2 * 864e5); start.setUTCHours(18, 0, 0, 0);
  ctx.sendConfirmation(ALEX, "Alex", { summary: "HSK 2 Conversation", hangoutLink: "https://meet.google.com/" }, start, null, "Europe/Brussels");
  ctx.sendThankYou(ALEX, "Alex", "HSK 2 Conversation", null);
  save("booked", sent[0].htmlBody, sent[0].subject);
  save("thanks", sent[1].htmlBody, sent[1].subject);
});
