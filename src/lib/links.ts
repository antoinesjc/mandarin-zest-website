import { ALL_TOOLS, toolHref } from "./tools";
// Where each menu item points. Pages not rebuilt yet point to the current Odoo site;
// when a page is rebuilt here, change its address to the local path (e.g. "/club").
export const OLD = "https://www.mandarinzest.com";
export const L = {
  app: "https://app.mandarinzest.com/",
  appPage: "/app",
  club: "/club",
  bootcamps: "/bootcamps",
  about: OLD + "/about-us",
  guide: OLD + "/new-to-chinese-start-here",
  classes: OLD + "/classes",
  contact: OLD + "/contactus",
  dictionary: "https://dictionary.mandarinzest.com/",
  blog: "/blog",
};
// [title, address, icon] for every free tool, in menu order (the categories are in tools.ts)
export const TOOLS: [string, string, string][] = ALL_TOOLS.map((t) => [t.title, toolHref(t), t.zh]);
// links leaving this site open in a new tab
export const ext = (h: string) => (/^https?:/.test(h) ? { target: "_blank", rel: "noopener" } : {});
