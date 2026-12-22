// Article authors: photo and bio (from the old Odoo author blocks). Posts by "Mandarin Zest" show no author box.
import { posts } from "./data";
export type Author = { slug: string; name: string; img: string; bio: string };
export const AUTHORS: Author[] = [
  { slug: "antoine-collard", name: "Antoine Collard", img: "/img/authors/antoine-collard.webp", bio: "Originally from Belgium, Antoine lived more than 5 years in Taipei, Taiwan. He graduated from a Chinese-taught master's program in Political Science at National Taiwan University." },
  { slug: "dorota-maczuga", name: "Dorota Maczuga", img: "/img/authors/dorota-maczuga.webp", bio: "Originally from Poland, Dorota developed a passion for Chinese in high school and spent several years in mainland China and Taiwan. She earned a Chinese-taught Master's in Political Science from National Taiwan University." },
  { slug: "alice-oconnor", name: "Alice O'Connor", img: "/img/authors/alice-oconnor.webp", bio: "Alice is a UK-based writer and University of Leeds graduate in Asia Pacific Studies and Chinese. From her time living and studying in Taipei, she combines her studies with firsthand experience to cover contemporary Chinese culture, trends and Mandarin learning." },
  { slug: "xinyan-gong", name: "Xinyan Gong", img: "/img/authors/xinyan-gong.webp", bio: "Xinyan, originally from Xiamen, focuses on SEO and content creation, with experience in optimising online content and developing engaging digital materials." },
  { slug: "emma-huang", name: "Emma Huang", img: "/img/authors/emma-huang.webp", bio: "Emma is originally from Sichuan, China, and is studying Sociology at UCLA. As a native Mandarin speaker living in an English-speaking academic environment, she understands the challenges and rewards of language learning, and enjoys cultural communication and creating engaging digital materials." },
  { slug: "yu-lin", name: "Yu Lin", img: "/img/authors/yu-lin.webp", bio: "Yu is originally from Shenzhen and is pursuing a three-year degree to become a certified Chinese teacher. She helps Mandarin Zest proofread its teaching materials." },
];
export const authorOf = (name?: string | null) => AUTHORS.find((a) => a.name === name);
export const postsBy = (a: Author) => posts.filter((p) => p.author === a.name && p.status === "published");
