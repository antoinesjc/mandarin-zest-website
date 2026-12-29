// The free tools: menu, /tools hub and one page per tool (src/pages/[tool].astro).
// Each tool itself lives in public/tools/<slug>/ (copied from its own repo by scripts/import-tools.mjs,
// restyled to the website's brand) and is shown in a same-site frame that grows with its content.

export type Tool = { slug: string; title: string; zh: string; blurb: string; href?: string; seoTitle?: string; seoDesc?: string; intro?: string };
export type ToolCat = { key: string; name: string; zh: string; tools: Tool[] };

export const TOOL_CATS: ToolCat[] = [
  { key: "level", name: "Find your level", zh: "测", tools: [
    { slug: "quick-hsk-level-test", title: "Test your HSK level", zh: "测", blurb: "25 adaptive questions, your level in about 5 minutes.",
      seoTitle: "Free HSK Level Test: Find Your Chinese Level | Mandarin Zest", seoDesc: "Take our free adaptive HSK test: 25 questions on vocabulary, grammar, reading and listening. Get your level in minutes and see what to study next." },
    { slug: "hsk-level-checker-for-texts", title: "HSK level checker for texts", zh: "查", blurb: "Paste any Chinese text and see the HSK level of every word.",
      seoTitle: "HSK Level Checker for Chinese Texts | Mandarin Zest", seoDesc: "Paste any Chinese text and see the HSK level of every word, from HSK 1 to 7–9, in simplified or traditional characters. Free." },
    { slug: "chinese-learning-calculator", title: "How long to learn Chinese?", zh: "时", blurb: "An honest estimate, with real dates, for your HSK goal.",
      seoTitle: "How Long Does It Take to Learn Chinese? Calculator | Mandarin Zest", seoDesc: "Find out how long it will take you to reach your HSK goal, or how many hours a week you need to get there by a date. Free and personalised." },
  ] },
  { key: "vocab", name: "Vocabulary lists", zh: "词", tools: [
    { slug: "the-new-hsk-vocabulary-lists-2026", title: "The new HSK vocabulary lists", zh: "词", blurb: "Every HSK 3.0 level, with free PDFs to download.",
      seoTitle: "New HSK Vocabulary Lists 2026 (+ Free PDF) | Mandarin Zest", seoDesc: "Complete new HSK 3.0 vocabulary lists for 2026, updated to the latest official syllabus. Browse every level with pinyin and English, or download the PDFs." },
    { slug: "hsk-words-map", title: "HSK 2.0 to 3.0 words map", zh: "图", blurb: "Mark the words you know and see where you stand in HSK 3.0.",
      seoTitle: "HSK Map: Compare HSK 2.0 and HSK 3.0 Words | Mandarin Zest", seoDesc: "Mark the HSK 2.0 words you know and see where you stand in the new HSK 3.0. Every HSK word on one map. Free, and saves your progress." },
    { slug: "tocfl-vocab-lists-pdf", title: "TOCFL vocabulary lists", zh: "台", blurb: "Taiwan's official test lists, Novice 1 to Level 5, as PDFs.",
      seoTitle: "TOCFL Vocabulary Lists: Free PDF Downloads | Mandarin Zest", seoDesc: "Download the TOCFL vocabulary lists for free, from Novice 1 to Level 4, in traditional Chinese. See how many words each level adds. Level 5–6 also available." },
    { slug: "dictionary", title: "Chinese dictionary", zh: "典", blurb: "Look up any word or character, with HSK levels and examples.", href: "https://dictionary.mandarinzest.com/" },
  ] },
  { key: "sound", name: "Pronunciation", zh: "音", tools: [
    { slug: "learn-pinyin", title: "Learn pinyin", zh: "拼", blurb: "Every Mandarin sound with real recordings and listening games.",
      seoTitle: "Learn Pinyin: All Mandarin Sounds with Audio | Mandarin Zest", seoDesc: "Hear every pinyin initial and final with real recordings, simple tips and look-alike sounds compared. Then test your ear with free listening games." },
    { slug: "learn-bopomofo-zhuyin", title: "Learn bopomofo (zhuyin)", zh: "ㄅ", blurb: "All 37 symbols used in Taiwan, with audio and memory hooks.",
      seoTitle: "Learn Zhuyin (Bopomofo): All 37 Symbols with Audio | Mandarin Zest", seoDesc: "Learn the 37 zhuyin symbols used in Taiwan, with recordings, memory hooks and their pinyin. Then practise reading and listening with free games." },
    { slug: "pinyin-guess", title: "Pinyin Guess", zh: "猜", blurb: "A daily word game: guess the word's pinyin in 6 tries, then its tones.",
      seoTitle: "Pinyin Guess: a Daily Chinese Word Game (Pinyin Wordle) | Mandarin Zest", seoDesc: "Guess the day's Chinese word in pinyin in 6 tries, Wordle-style, then find its tones. Free daily puzzle with HSK 1 to 3 words, plus unlimited practice." },
  ] },
  { key: "write", name: "Characters & writing", zh: "写", tools: [
    { slug: "stroke-order-information", title: "Stroke order", zh: "笔", blurb: "Watch any character stroke by stroke, then write it yourself.",
      seoTitle: "Chinese Stroke Order: Watch & Practise Any Character | Mandarin Zest", seoDesc: "See the stroke order of any Chinese character, stroke by stroke, then practise writing it yourself. Free, with pinyin, meaning and audio." },
    { slug: "character-practice-sheets-generator", title: "Character practice sheets", zh: "写", blurb: "Printable writing sheets with stroke order and tracing rows.",
      seoTitle: "Chinese Character Practice Sheets: Free PDF Maker | Mandarin Zest", seoDesc: "Make printable Chinese writing sheets with stroke order, pinyin, meaning and tracing rows, in a 田 or 米 grid. Your first 3 sheets are free." },
  ] },
  { key: "life", name: "Culture & daily life", zh: "旅", tools: [
    { slug: "chinese-number-converter", title: "Chinese number converter", zh: "数", blurb: "Write and say any number in Chinese, from 万 to 亿.",
      seoTitle: "Chinese Number Converter: Write Any Number in Chinese | Mandarin Zest", seoDesc: "Type any number and see it in Chinese characters with pinyin, plus how 万 and 亿 work. Simplified and traditional, years, phone numbers and 大写." },
    { slug: "your-zodiac-sign", title: "Your Chinese zodiac sign", zh: "龙", blurb: "Find your animal and element, and learn the zodiac words.",
      seoTitle: "Chinese Zodiac Sign Calculator: Find Your Animal and Element | Mandarin Zest", seoDesc: "Enter your birthday to find your Chinese zodiac animal and element, what they say about you, and the Chinese words to talk about them. Free." },
    { slug: "china-travel-checklist", title: "China travel checklist", zh: "旅", blurb: "Visa, payments, apps and trains: get ready for your trip.",
      seoTitle: "China Travel Checklist: Visa, Payments, Apps and Trains | Mandarin Zest", seoDesc: "Everything to sort out before your trip to China: entry, Alipay and WeChat Pay, internet, DiDi, metro, trains and food, with the Chinese you'll need." },
  ] },
];

export const ALL_TOOLS = TOOL_CATS.flatMap((c) => c.tools.map((t) => ({ ...t, cat: c })));
export const toolHref = (t: Tool) => t.href || `/${t.slug}`;
// the pages this site builds (the dictionary is its own site)
export const PAGE_TOOLS = ALL_TOOLS.filter((t) => !t.href);
