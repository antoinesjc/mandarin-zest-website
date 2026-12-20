// Where each menu item points. Pages not rebuilt yet point to the current Odoo site;
// when a page is rebuilt here, change its address to the local path (e.g. "/club").
export const OLD = "https://www.mandarinzest.com";
export const L = {
  app: "https://app.mandarinzest.com/",
  appPage: OLD + "/mandarin-zest-app",
  club: OLD + "/mandarin-zest-club",
  bootcamps: OLD + "/bootcamps",
  about: OLD + "/about-us",
  guide: OLD + "/new-to-chinese-start-here",
  classes: OLD + "/classes",
  contact: OLD + "/contactus",
  dictionary: "https://dictionary.mandarinzest.com/",
  blog: "/blog",
};
export const TOOLS: [string, string, string][] = [
  ["Test your HSK level", OLD + "/quick-hsk-level-test", "测"],
  ["The new HSK vocabulary lists", OLD + "/the-new-hsk-vocabulary-lists-2026", "词"],
  ["Chinese dictionary", "https://dictionary.mandarinzest.com/", "典"],
  ["HSK level checker for texts", OLD + "/hsk-level-checker-for-texts", "查"],
  ["Character practice sheets", OLD + "/character-practice-sheets-generator", "写"],
  ["HSK 2.0 to 3.0 words map", OLD + "/hsk-words-map", "图"],
  ["TOCFL vocabulary lists", OLD + "/tocfl-vocab-lists-pdf", "台"],
  ["Learn pinyin", OLD + "/learn-pinyin", "拼"],
  ["Learn bopomofo (zhuyin)", OLD + "/learn-bopomofo-zhuyin", "ㄅ"],
  ["Stroke order", OLD + "/stroke-order-information", "笔"],
  ["Chinese number converter", OLD + "/chinese-number-converter", "数"],
  ["How long to learn Chinese?", OLD + "/chinese-learning-calculator", "时"],
  ["Your Chinese zodiac sign", OLD + "/your-zodiac-sign", "龙"],
  ["China travel checklist", "https://antoinesjc.github.io/Mandarin-Zest-Class-Calendar/china-checklist/", "旅"],
];
// links leaving this site open in a new tab
export const ext = (h: string) => (/^https?:/.test(h) ? { target: "_blank", rel: "noopener" } : {});
