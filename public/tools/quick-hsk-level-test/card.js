/* Share card for the quick HSK level test, in the new website branding (Dec 2026).
   Loaded after the test's own script: replaces its drawCard(). Uses R, LEVELS, LINKS, levelName and $ from that script. */
const cardMascot = new Image(); cardMascot.src = "/img/blog/hskcert.webp";
const cardLogo = new Image(); cardLogo.src = "/img/logo-orange.png";
function cardRR(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function cardLeaf(ctx, cx, cy, s, rot, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-20, 0); ctx.quadraticCurveTo(0, -14, 20, 0); ctx.quadraticCurveTo(0, 14, -20, 0); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.stroke();
  ctx.restore();
}
const cardReady = (img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; });
async function drawCard() {
  try { await Promise.all([document.fonts.load("900 100px Montserrat"), document.fonts.load("800 30px Montserrat"), document.fonts.load("600 30px Montserrat")]); } catch (e) {}
  await Promise.all([cardReady(cardMascot), cardReady(cardLogo)]);
  const c = $("card"), x = c.getContext("2d"), info = LEVELS[R.lv];
  const G = "#173f17", GR = "#2b8a3e", OR = "#ec7a36", INK = "#1f2a24";
  x.clearRect(0, 0, 1080, 1350);
  // background: cream with a soft green glow and a peach blob behind the mascot
  x.fillStyle = "#fffaf5"; x.fillRect(0, 0, 1080, 1350);
  let g = x.createRadialGradient(900, 160, 0, 900, 160, 520); g.addColorStop(0, "#e4f1e1"); g.addColorStop(1, "rgba(228,241,225,0)");
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = "#fbe3d6"; x.beginPath(); x.ellipse(905, 330, 175, 165, -0.2, 0, Math.PI * 2); x.fill();
  [[700, 120, 1.0, 0.5, "#9cc79a"], [1020, 560, 0.8, -0.7, "#9cc79a"], [610, 215, 0.8, 2.4, "#f5b48a"], [960, 1050, 1.0, 0.9, "#9cc79a"], [860, 900, 0.8, 2.0, "#f5b48a"], [1010, 120, 0.7, 1.2, "#f5b48a"]]
    .forEach(([lx, ly, s, r, col]) => cardLeaf(x, lx, ly, s, r, col));
  // brand
  if (cardLogo.naturalWidth) x.drawImage(cardLogo, 74, 58, 78, 78);
  x.fillStyle = OR; x.font = "900 34px Montserrat"; x.fillText("MANDARIN ZEST", 164, 112);
  // level
  x.fillStyle = OR; x.font = "800 30px Montserrat";
  if (x.letterSpacing !== undefined) x.letterSpacing = "4px";
  x.fillText("MY CHINESE LEVEL", 80, 236);
  if (x.letterSpacing !== undefined) x.letterSpacing = "0px";
  x.fillStyle = G; x.font = `900 ${info.name.length > 5 ? 160 : 220}px Montserrat`; x.fillText(info.name, 66, 440);
  let top = 500;
  if (R.close) { x.fillStyle = "#d9602e"; x.font = "800 38px Montserrat"; x.fillText("and close to " + levelName(R.lv + 1), 82, 500); top = 540; }
  // skills panel
  const colors = { Vocabulary: OR, Listening: GR, Reading: "#f2a541", Grammar: "#5e9e57" };
  const names = Object.keys(R.sk), ph = 70 + names.length * 62;
  x.save(); x.shadowColor = "rgba(23,63,23,.10)"; x.shadowBlur = 30; x.shadowOffsetY = 10;
  x.fillStyle = "#fff"; cardRR(x, 60, top, 960, ph, 36); x.fill(); x.restore();
  x.strokeStyle = "#e6ddd5"; x.lineWidth = 2; cardRR(x, 60, top, 960, ph, 36); x.stroke();
  let y = top + 78;
  names.forEach((n) => {
    x.fillStyle = G; x.font = "800 32px Montserrat"; x.fillText(n, 104, y);
    x.fillStyle = "#f1ebe5"; cardRR(x, 370, y - 26, 460, 28, 14); x.fill();
    x.fillStyle = colors[n] || OR; cardRR(x, 370, y - 26, Math.max(28, 4.6 * R.sk[n]), 28, 14); x.fill();
    x.fillStyle = G; x.font = "900 32px Montserrat"; x.textAlign = "right"; x.fillText(R.sk[n] + "%", 970, y); x.textAlign = "left";
    y += 62;
  });
  // I can
  let cy = top + ph + 78;
  x.fillStyle = OR; x.font = "800 28px Montserrat"; if (x.letterSpacing !== undefined) x.letterSpacing = "3px";
  x.fillText("I CAN", 80, cy); if (x.letterSpacing !== undefined) x.letterSpacing = "0px";
  cy += 58;
  info.can.slice(0, R.close ? 2 : 3).forEach((line) => {
    x.fillStyle = GR; x.beginPath(); x.arc(98, cy - 11, 18, 0, Math.PI * 2); x.fill();
    x.strokeStyle = "#fff"; x.lineWidth = 5; x.lineCap = "round"; x.lineJoin = "round";
    x.beginPath(); x.moveTo(89, cy - 11); x.lineTo(96, cy - 3); x.lineTo(108, cy - 19); x.stroke();
    x.fillStyle = INK; x.font = "600 33px Montserrat";
    const words = line.split(" "); let cur = "";
    words.forEach((wd) => { const t = cur ? cur + " " + wd : wd; if (x.measureText(t).width > 840 && cur) { x.fillText(cur, 134, cy); cy += 44; cur = wd; } else cur = t; });
    x.fillText(cur, 134, cy); cy += 64;
  });
  // mascot holding the HSK certificate
  if (cardMascot.naturalWidth) { const h = 340, w = h * cardMascot.naturalWidth / cardMascot.naturalHeight; x.drawImage(cardMascot, 905 - w / 2, 150, w, h); }
  // footer
  x.fillStyle = G; cardRR(x, 60, 1150, 960, 148, 40); x.fill();
  x.fillStyle = "#fff"; x.font = "900 40px Montserrat"; x.fillText("What's your level?", 104, 1212);
  x.fillStyle = "#ffc49f"; x.font = "600 30px Montserrat"; x.fillText(LINKS.test, 104, 1260);
  x.fillStyle = OR; cardRR(x, 726, 1186, 254, 76, 38); x.fill();
  x.fillStyle = "#fff"; x.font = "900 29px Montserrat"; x.textAlign = "center"; x.fillText("Free test →", 853, 1236); x.textAlign = "left";
}
