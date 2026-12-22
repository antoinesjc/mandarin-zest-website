// The mascot in each article's header: one per category, with a better match for articles on a specific topic.
// Images are in public/img/blog/ (cut out of the illustration sheets in the Drive folder).
const BY_CAT: Record<string, string> = {
  "how-to-learn-chinese": "notes", hsk: "hskcert", characters: "strokeorder", pronunciation: "talk",
  "words-and-phrases": "flashcards", culture: "greeting", "food-travel-life": "eating", podcast: "headset", news: "handshake",
};
// first matching rule wins: [slug pattern, image]
const BY_TOPIC: [RegExp, string][] = [
  // words & phrases
  [/25-chinese-culture-facts/, "lantern"], [/beijing-dialect/, "scooter"], [/difference-between-chinese-and-mandarin/, "couplets"], [/colors-to-memorize/, "colours"],
  [/chinese-numbers/, "counting"], [/animal-names/, "animals"], [/yes-and-no/, "yesno"], [/no-english-equivalent/, "untranslatable"],
  [/grammar-the-15/, "grammar"], [/measure-words/, "measure"], [/chengyu/, "chengyu"], [/sajiao/, "sajiao"],
  [/80-essential-mandarin-phrases/, "wave"], [/slang|buzzwords/, "selfie"], [/planet|star-signs/, "stargazing"],
  [/sports/, "running"], [/seaside/, "photos"], [/countries-in-chinese/, "countries"], [/buddhist/, "meditating"],
  // characters & HSK
  [/hardest-chinese-characters/, "hardest"], [/simplified-vs-traditional|taiwan-vs-hong-kong/, "simptrad"], [/how-to-type/, "typing"],
  [/214-chinese-radicals|characters-the-structured/, "radicals"], [/stroke-order/, "strokeorder"], [/^huang-/, "hardest"], [/without-memorising/, "100chars"], [/100-most-common-chinese-characters/, "100chars"],
  [/character-of-the-year/, "charyear"], [/new-hsk-\d/, "hskstairs"], [/what-is-the-hsk/, "hskcert"], [/new-hsk-levels/, "exam"], [/hsk-2-study-plan|in-3-months/, "3months"],
  // learning
  [/fluent-in-chinese-online/, "online"], [/self-study-enough/, "selfstudy"], [/with-other-learners/, "studygroup"], [/netflix/, "tv"],
  [/duolingo/, "langapp"], [/anki/, "anki"], [/teach-yourself/, "roadmap"], [/hard-to-learn|500-chinese-characters|how-many-chinese-characters/, "struggling"],
  [/embarrassed/, "shy"], [/graded-readers|advice-i-wish|philosophy-hidden|chairman/, "reading"], [/reasons-why-learning|best-free-resources/, "celebrate"],
  [/hot-water|after-50/, "tea"], [/mahjong/, "mahjong"], [/tongue-twister/, "music"],
  // culture
  [/gift-giving/, "gift"], [/number-8/, "eight"], [/number-4/, "four"], [/lucky-and-unlucky/, "colours"], [/chinese-flag/, "flag"],
  [/dragon-in-chinese/, "dragonride"], [/zodiac-all-12/, "zodiac12"], [/zodiac-and-personality/, "liondance"], [/mianzi/, "mianzi"],
  [/red-important/, "redenvelope"], [/dragon-boat/, "dragonboat"], [/valentine|i-love-you|lgbtq/, "love"], [/ghost-month/, "skylantern"],
  [/girl-names|boy-names|surnames/, "nametag"], [/mid-autumn/, "midautumn"], [/liquor|guanxi/, "toast"],
  [/say-hello|thank-you|gestures-and-body/, "greeting"], [/hand-gestures/, "wave"], [/tattoo|traditional-chinese-clothing/, "painting"],
  [/lying-flat/, "sleeping"],
  // Taiwan, food & life
  [/street-food|night-market/, "nightmarket"], [/pineapple/, "pineapple"], [/order-bubble-tea/, "boba"], [/eight-great-cuisines/, "feast"],
  [/chongqing/, "hotpot"], [/xiaohongshu/, "xhs"], [/essential-apps/, "qrpay"], [/for-travellers/, "travel"], [/taiwan|bubble-tea/, "taiwan"],
];
export function postMascot(slug: string, category?: string | null) {
  const hit = BY_TOPIC.find(([re]) => re.test(slug));
  return `/img/blog/${hit ? hit[1] : BY_CAT[category || ""] || "reading"}.webp`;
}
