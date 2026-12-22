// Blog sections: which categories show on the blog (news lives on the About page), and a mascot for each header.
import { posts, categories } from "./data";
export const HIDDEN = ["news", "chinese-zodiac"];
export const blogPosts = posts.filter((p) => !HIDDEN.includes(p.category || ""));
export const blogCats = categories.filter((c) => !HIDDEN.includes(c.slug) && blogPosts.some((p) => p.category === c.slug));
export const newsPosts = posts.filter((p) => p.category === "news");
export const count = (slug: string) => blogPosts.filter((p) => p.category === slug).length;
export const MASCOT: Record<string, string> = {
  all: "/img/about/mz-read.webp",
  "how-to-learn-chinese": "/img/tools/mz-desk.webp",
  hsk: "/img/tools/mz-ready.webp",
  characters: "/img/tools/mz-practice.webp",
  pronunciation: "/img/tools/mz-talk.webp",
  "words-and-phrases": "/img/home/mascot-flashcards.webp",
  culture: "/img/about/mz-celebrate.webp",
  "food-travel-life": "/img/tools/mz-map.webp",
  podcast: "/img/about/mz-talking.webp",
};
