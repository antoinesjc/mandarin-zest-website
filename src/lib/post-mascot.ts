// The mascot in each article's header: one per category, with a better match for articles on a specific topic.
// Images are in public/img/blog/ (cut out of the illustration sheets in the Drive folder).
const BY_CAT: Record<string, string> = {
  "how-to-learn-chinese": "desk", hsk: "exam", characters: "practice", pronunciation: "talk",
  "words-and-phrases": "flashcards", culture: "greeting", "food-travel-life": "eating", podcast: "headset", news: "handshake",
};
// first matching rule wins: [slug pattern, image]
const BY_TOPIC: [RegExp, string][] = [
  [/hard-to-learn|self-study-enough|in-3-months|fluent-in-chinese-online|500-chinese-characters|how-many-chinese-characters/, "struggling"],
  [/embarrassed/, "shy"], [/mahjong/, "mahjong"], [/chongqing|eight-great-cuisines/, "hotpot"],
  [/dragon-boat/, "dragonboat"], [/valentine|i-love-you|lgbtq/, "love"], [/ghost-month/, "skylantern"],
  [/girl-names|boy-names|surnames/, "nametag"], [/mid-autumn/, "midautumn"], [/liquor|guanxi/, "toast"],
  [/say-hello|thank-you|gestures-and-body/, "greeting"], [/gift-giving|number-8|red-important/, "redenvelope"],
  [/lucky-and-unlucky|number-4|chinese-flag/, "lantern"], [/zodiac|dragon-in-chinese/, "liondance"],
  [/for-travellers|essential-apps|xiaohongshu|countries-in-chinese/, "travel"],
  [/taiwan|bubble-tea|night-market|pineapple/, "taiwan"], [/hot-water|after-50/, "tea"],
  [/graded-readers|advice-i-wish|philosophy-hidden|chairman/, "reading"], [/buddhist/, "meditating"],
  [/tattoo|traditional-chinese-clothing/, "painting"], [/anki|duolingo|netflix/, "selfie"],
  [/slang|buzzwords/, "selfie"], [/planet|star-signs/, "stargazing"], [/sports/, "running"],
  [/seaside/, "photos"], [/lying-flat/, "sleeping"], [/reasons-why-learning|best-free-resources/, "celebrate"],
  [/tongue-twister/, "music"], [/mianzi/, "shy"], [/hand-gestures/, "wave"],
];
export function postMascot(slug: string, category?: string | null) {
  const hit = BY_TOPIC.find(([re]) => re.test(slug));
  return `/img/blog/${hit ? hit[1] : BY_CAT[category || ""] || "reading"}.webp`;
}
