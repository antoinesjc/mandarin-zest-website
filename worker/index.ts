// The website's Worker (Jan 2027). It runs before the static pages (not for images, scripts or styles: see
// run_worker_first in wrangler.jsonc) only to count AI crawlers and search engine bots, which never run the page's
// visit counter. It records bot name + page into site_bot_hits (Supabase, public.log_bot_hit), then serves the page
// exactly as before (redirects and headers from _redirects and _headers still apply). People are never logged here.
interface Env { ASSETS: { fetch: (r: Request) => Promise<Response> } }

const SUPABASE = "https://eypehvhcqzhwssydvrhn.supabase.co";
const KEY = "sb_publishable_sFnX5WLyN96IvLDDRY96mw_6dJaG6BG"; // public key: it can only add +1 to a bot count

// [user agent pattern, name on the dashboard, "ai" | "search"]. First match wins.
const BOTS: [RegExp, string, "ai" | "search"][] = [
  [/ChatGPT-User/i, "ChatGPT user", "ai"],
  [/OAI-SearchBot/i, "ChatGPT search", "ai"],
  [/GPTBot/i, "OpenAI GPTBot", "ai"],
  [/Claude-User/i, "Claude user", "ai"],
  [/Claude-SearchBot/i, "Claude search", "ai"],
  [/ClaudeBot|anthropic-ai/i, "Claude ClaudeBot", "ai"],
  [/Perplexity-User/i, "Perplexity user", "ai"],
  [/PerplexityBot/i, "Perplexity", "ai"],
  [/Google-CloudVertexBot/i, "Google Vertex AI", "ai"],
  [/GoogleOther/i, "GoogleOther", "ai"],
  [/meta-externalagent|meta-externalfetcher|FacebookBot/i, "Meta AI", "ai"],
  [/Bytespider|TikTokSpider/i, "ByteDance", "ai"],
  [/CCBot/i, "Common Crawl", "ai"],
  [/Amazonbot/i, "Amazon", "ai"],
  [/cohere-ai|cohere-training/i, "Cohere", "ai"],
  [/MistralAI/i, "Mistral", "ai"],
  [/DeepSeek/i, "DeepSeek", "ai"],
  [/DuckAssistBot/i, "DuckDuckGo AI", "ai"],
  [/YouBot/i, "You.com", "ai"],
  [/Diffbot/i, "Diffbot", "ai"],
  [/AI2Bot/i, "AI2", "ai"],
  [/Timpibot/i, "Timpi", "ai"],
  [/ImagesiftBot/i, "ImageSift", "ai"],
  [/Googlebot|Google-InspectionTool|Storebot-Google/i, "Google", "search"],
  [/bingbot|BingPreview/i, "Bing", "search"],
  [/Applebot/i, "Apple", "search"],
  [/DuckDuckBot/i, "DuckDuckGo", "search"],
  [/YandexBot/i, "Yandex", "search"],
  [/Baiduspider/i, "Baidu", "search"],
  [/PetalBot/i, "Huawei Petal", "search"],
  [/Bravebot/i, "Brave", "search"],
  [/Qwantbot|Qwant/i, "Qwant", "search"],
  [/SeznamBot/i, "Seznam", "search"],
];

export default {
  async fetch(req: Request, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }) {
    const ua = req.headers.get("user-agent") || "";
    if (ua && (req.method === "GET" || req.method === "HEAD")) {
      const hit = BOTS.find(([re]) => re.test(ua));
      if (hit) {
        let path = new URL(req.url).pathname;
        try { path = decodeURIComponent(path); } catch {}
        ctx.waitUntil(fetch(`${SUPABASE}/rest/v1/rpc/log_bot_hit`, {
          method: "POST",
          headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ p_bot: hit[1], p_cat: hit[2], p_path: path.slice(0, 200) }),
        }).catch(() => {}));
      }
    }
    const res = await env.ASSETS.fetch(req);
    // An unpublished (or deleted) bootcamp: send people to the bootcamps page instead of "page not found".
    if (res.status === 404 && /^\/bootcamps\/[^/]+\/?$/.test(new URL(req.url).pathname)) return Response.redirect(new URL("/bootcamps", req.url).toString(), 302);
    return res;
  },
};
