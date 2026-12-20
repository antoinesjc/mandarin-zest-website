// The preview address (PREVIEW=1) tells every search engine to stay out.
export function GET() {
  const body = process.env.PREVIEW ? "User-agent: *\nDisallow: /\n" : "User-agent: *\nDisallow: /admin\nSitemap: https://www.mandarinzest.com/sitemap.xml\n";
  return new Response(body, { headers: { "Content-Type": "text/plain" } });
}
