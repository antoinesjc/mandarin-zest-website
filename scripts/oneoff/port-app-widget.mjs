// One-time port of the widgets repo's club-ecosystem.html (the old /mandarin-zest-app page) into this site:
// CSS scoped under .eco and switched to the site's fonts/colours, markup and script kept, asset paths moved to /app-assets/.
import fs from "node:fs";
import postcss from "postcss";
import prefixer from "postcss-prefix-selector";
const src = fs.readFileSync(process.argv[2], "utf8");
let css = src.match(/<style>([\s\S]*?)<\/style>/)[1];
css = css.replace(/:root\s*\{/, ".eco {").replace(/html, body \{ margin:0; \}/, "")
  .replace(/body \{ background:var\(--cream\);/, ".eco { background:var(--cream);")
  .replace(/'Outfit','Noto Sans SC',system-ui,sans-serif/g, "'Nunito','Noto Sans SC',system-ui,sans-serif")
  .replace(/'Noto Sans SC','Outfit',sans-serif/g, "'Noto Sans SC','Nunito',sans-serif")
  .replace(/'Outfit'/g, "'Montserrat'");
css += `
.eco h1, .eco h2, .eco h3, .eco .btn, .eco .eb, .eco .lay b, .eco .nav a { font-family:'Montserrat','Noto Sans SC',sans-serif; }
.eco { --o:#ec7a36; --od:#d9662a; --g:#2b8a3e; --gd:#173f17; }
.eco .btn { color:#fff; } .eco .lay.l1 { color:#fff; }
.eco .w { padding-top:34px; }
`;
const out = postcss([prefixer({ prefix: ".eco", transform(prefix, sel, prefixed) {
  if (sel.startsWith(".eco")) return sel;
  if (sel === "*") return ".eco, .eco *";
  if (/^(html|body)$/.test(sel)) return prefix;
  if (sel.startsWith("@") || sel === "from" || sel === "to" || /^\d+%$/.test(sel)) return sel;
  return prefixed; } })]).process(css).css;
let body = src.match(/<body[^>]*>([\s\S]*?)<script src=/)[1];
const scripts = src.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/)[1];
const fix = (s) => s.replace(/(["'(])app\//g, "$1/app-assets/");
fs.writeFileSync("src/styles/app-page.css", "/* App page (ported from the widgets repo's club-ecosystem.html), scoped under .eco */\n" + fix(out));
fs.writeFileSync("src/components/AppEco.html", fix(body).trim());
fs.writeFileSync("public/app-assets/eco.js", "// App page interactions (ported from club-ecosystem.html)\n" + fix(scripts));
console.log("ok", out.length, body.length, scripts.length);
