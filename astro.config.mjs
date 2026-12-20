// @ts-check
import { defineConfig } from "astro/config";

// The new mandarinzest.com (Dec 2026): a static site built from the database (blog articles written in /admin),
// served by Cloudflare. Every page is plain HTML, so it's fast and fully indexable.
export default defineConfig({
  site: "https://www.mandarinzest.com",
  trailingSlash: "ignore",
  build: { format: "directory" },
  compressHTML: true,
});
