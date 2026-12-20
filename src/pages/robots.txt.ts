export function GET() {
  return new Response("User-agent: *\nDisallow: /admin\nSitemap: https://www.mandarinzest.com/sitemap.xml\n", { headers: { "Content-Type": "text/plain" } });
}
