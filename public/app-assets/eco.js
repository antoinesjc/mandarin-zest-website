// App page interactions (ported from club-ecosystem.html)
// The old widget sent its analytics events to the Odoo page; here the page sends them straight to Google Analytics.
window.addEventListener("message", function (e) { var d = e.data; if (d && d.mz === "track" && d.ga && window.gtag) window.gtag("event", d.ga.event, d.ga.params || {}); });

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ART = window.MZ_ART || { fruits:{}, stickers:{} };
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function every(ms, fn) { fn(); if (!calm) return setInterval(fn, ms); }
  function track(name, ga) { try { window.top.postMessage({ mz:"track", ga: ga || { event:"select_content", params:{ content_type:"club_ecosystem", item_id:name } } }, "*"); } catch (e) {} }

  // ---------- plans: same bullets and offer logic as pricing.html ----------
  var TICK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#228b22" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  if (window.CLUB_OFFER) { // seasonal Club deal (club-offer.js): first month of the monthly Club plan
    var co = CLUB_OFFER;
    $("deal").textContent = co.name + " · " + co.pct + "% off";
    $("mprice").innerHTML = '<span class="amount"><s>' + co.regular + '</s>' + co.price + '</span><span class="per">for ' + co.first + ', then ' + co.regular + ' / month</span>';
    $("msmall").innerHTML = 'Code <button type="button" class="codebtn" id="code">' + co.code + '</button> at checkout, until ' + co.ends + '. Or US$390 a year. Cancel anytime.';
    $("code").addEventListener("click", function () { clubCopy(this, co.code); });
  }
  var PL = { self:[10, "self-monthly", "Self-Study (monthly)"], "self-y":[99, "self-yearly", "Self-Study (yearly)"], club:[39, "club-monthly", "Club membership (monthly)"], "club-y":[390, "club-yearly", "Club membership (yearly)"] };
  document.querySelectorAll("a[data-plan]").forEach(function (a) {
    a.addEventListener("click", function () {
      var k = a.getAttribute("data-plan");
      if (k === "trial") { try { window.top.postMessage({ mz:"track", event:"Lead", ga:{ event:"generate_lead", params:{ lead_source:"app page trial" } } }, "*"); } catch (e) {} return; }
      var p = PL[k], v = k === "club" && window.CLUB_OFFER ? CLUB_OFFER.value : p[0];
      try { window.top.postMessage({ mz:"track", event:"InitiateCheckout", params:{ value:v, currency:"USD" }, ga:{ event:"begin_checkout", params:{ currency:"USD", value:v, items:[{ item_id:p[1], item_name:p[2], price:v, quantity:1 }] } } }, "*"); } catch (e) {}
    });
  });
  document.querySelectorAll("[data-cta]").forEach(function (a) { a.addEventListener("click", function () { track(a.getAttribute("data-cta")); }); });

  // in-page links (the widget is one tall frame, so scrolling it scrolls the page)
  document.querySelectorAll("[data-go]").forEach(function (a) {
    a.addEventListener("click", function (e) { var t = $(a.getAttribute("data-go")); if (!t) return; e.preventDefault(); t.scrollIntoView({ behavior:calm ? "auto" : "smooth", block:"start" }); track("go " + a.getAttribute("data-go")); });
  });

  // ---------- small helpers ----------
  var FR = ["orange", "mango", "lychee", "peach", "kiwi", "pineapple", "watermelon", "strawberry"];
  function fruit(k) { return ART.fruits[k] || ""; }
  $("heroFruits").innerHTML = FR.slice(0, 6).map(fruit).join("");
  $("walker").innerHTML = '<img class="px" src="/app-assets/zt/fruit-orange.png" alt="" style="width:100%">';

  // ---------- flashcards ----------
  var CARDS = [["朋友", "péngyou", "friend"], ["学习", "xuéxí", "to study"], ["喝茶", "hē chá", "to drink tea"], ["今天", "jīntiān", "today"]], ci = 0;
  every(1700, function () {
    var fc = $("fc");
    if (!fc.classList.contains("flip")) { fc.classList.add("flip"); $("fcGood").classList.add("hit"); }
    else { fc.classList.remove("flip"); $("fcGood").classList.remove("hit"); ci = (ci + 1) % CARDS.length; var c = CARDS[ci];
      setTimeout(function () { $("fcF").textContent = $("fcB").textContent = c[0]; $("fcP").textContent = c[1]; $("fcM").textContent = c[2]; }, 300); }
  });

  // ---------- HSK Temple ----------
  var W = "爱八爸杯北本不菜茶吃出打大的点电东都读对多儿二饭飞".split("");
  $("tiles").innerHTML = W.map(function (w, i) { return '<span class="' + (i % 5 === 0 ? "s2" : i % 7 === 0 ? "s1" : "") + '">' + w + "</span>"; }).join("");
  var tmapEl = $("tmap"); for (var i = 0; i < 60; i++) { var x = document.createElement("i"); x.className = i < 18 ? "k" : i < 26 ? "s" : ""; tmapEl.insertBefore(x, tmapEl.lastChild); }
  var learned = 90;
  every(900, function () {
    var ts = $("tiles").children, pick = ts[Math.floor(Math.random() * ts.length)];
    pick.className = pick.className === "" ? "s1" : "s2";
    learned = Math.min(300, learned + 3); $("tmTxt").textContent = learned + " of 300 learned"; $("tmBar").style.width = (learned / 3) + "%";
    if (learned >= 300) { learned = 90; Array.prototype.forEach.call(ts, function (t, i) { t.className = i % 5 === 0 ? "s2" : ""; }); }
  });

  // ---------- Library ----------
  var sh = $("shelf").children, bi = 0;
  every(1400, function () { Array.prototype.forEach.call(sh, function (b) { b.classList.remove("up"); }); sh[bi % sh.length].classList.add("up"); bi++; $("pop").classList.toggle("on", bi % 3 !== 0); });

  // ---------- Calligraphy ----------
  try {
    var hw = HanziWriter.create("hwz", "学", { width:150, height:150, padding:12, strokeColor:"#2a2420", outlineColor:"#f3d9cc", strokeAnimationSpeed:1.2, delayBetweenStrokes:180, showOutline:true });
    (function loop() { hw.animateCharacter({ onComplete:function () { if (!calm) setTimeout(function () { hw.hideCharacter({ duration:300 }); setTimeout(loop, 500); }, 1600); } }); })();
  } catch (e) { $("hwz").innerHTML = '<div class="zh" style="font-size:96px;text-align:center;line-height:150px">学</div>'; }

  // ---------- Arcade ----------
  var Q = [["火", 1, ["water", "fire", "tree", "mouth"]], ["水", 0, ["water", "big", "sun", "moon"]], ["口", 3, ["person", "heart", "eye", "mouth"]], ["木", 2, ["mountain", "rain", "tree", "fire"]]], qi = 0, hp = 100;
  $("arc").style.backgroundImage = "url(/app-assets/zt/arc-field2.png)";
  every(1600, function () {
    var q = Q[qi % Q.length], o = $("arcO").children;
    $("arcQ").textContent = q[0];
    Array.prototype.forEach.call(o, function (s, i) { s.textContent = q[2][i]; s.classList.remove("ok"); });
    setTimeout(function () { o[q[1]].classList.add("ok"); var imp = $("imp"); imp.classList.remove("hit"); void imp.offsetWidth; imp.classList.add("hit"); hp = hp <= 25 ? 100 : hp - 25; $("arcHp").style.width = hp + "%"; }, 800);
    qi++;
  });

  // ---------- Streak tree ----------
  var stage = 0, DAYS = ["Day 1 · a seed", "Day 3 · a sprout", "Day 7", "Day 14", "Day 21", "Day 30", "Day 45", "Day 60", "Day 100 · an orange tree 🍊"];
  every(1100, function () { $("treeImg").src = "/app-assets/zt/tree-" + stage + ".png"; $("treeD").textContent = DAYS[stage]; stage = (stage + 1) % 9; });

  // ---------- Stickers ----------
  var SK = Object.keys(ART.stickers).slice(0, 15), have = [0, 1, 2, 4, 6, 7, 10];
  $("stk").innerHTML = SK.map(function (k, i) { var s = ART.stickers[k]; return '<span class="' + (have.indexOf(i) >= 0 ? "" : "lk") + '" title="' + s.en + '">' + s.svg + "</span>"; }).join("");
  every(1500, function () { var sp = $("stk").children, lk = Array.prototype.filter.call(sp, function (x) { return x.classList.contains("lk"); });
    if (!lk.length) { Array.prototype.forEach.call(sp, function (x, i) { if (have.indexOf(i) < 0) x.className = "lk"; }); return; }
    var t = lk[Math.floor(Math.random() * lk.length)]; t.className = "pop2"; });

  // ---------- XP / levels ----------
  $("lvl").innerHTML = [["orange", "Level 1", "you start with 3 fruits"], ["mango", "Level 4", "unlocks the mango"], ["pineapple", "Level 6", "unlocks the pineapple"], ["lychee", "Level 11", "unlocks the lychee"]].map(function (r) {
    return '<div class="r">' + fruit(r[0]) + "<b>" + r[1] + "</b><em>" + r[2] + "</em></div>"; }).join("");

  // ---------- Forest ----------
  var SPOTS = [[18, 30, "Day 12"], [44, 22, "Day 3"], [70, 30, "Day 30"], [30, 58, "Day 7"], [58, 54, "Day 1"], [82, 62, "Day 21"]];
  $("forest").innerHTML += SPOTS.map(function (s, i) { return '<span class="fm" style="left:' + s[0] + "%;top:" + s[1] + '%"><em>' + s[2] + "</em>" + fruit(FR[i]) + "</span>"; }).join("");

  // ---------- leaderboard / pals ----------
  $("board").innerHTML = [["🥇", "orange", "Orange", "Lv 9 · 1,240 XP"], ["🥈", "kiwi", "Kiwi", "Lv 7 · 980 XP"], ["🥉", "peach", "Peach", "Lv 6 · 860 XP"]].map(function (r) {
    return '<div class="r"><span class="med">' + r[0] + "</span>" + fruit(r[1]) + "<b>" + r[2] + "</b><em>" + r[3] + "</em></div>"; }).join("");
  $("pals").innerHTML = [["mango", "Mango", "✉️ sent you a letter"], ["lychee", "Lychee", "🧧 sent you a hongbao"], ["strawberry", "Strawberry", "🌳 day 14 streak"]].map(function (r) {
    return '<div class="r">' + fruit(r[0]) + "<b>" + r[1] + "</b><em>" + r[2] + "</em></div>"; }).join("");

  // ---------- sessions + hosts (hosts.json, same as the Club page) ----------
  var CAT = { Conversation:"#b4512a", Culture:"#a63d6b", Grammar:"#3f63a3", Characters:"#7d5a8c" };
  function sessions(H) {
    var h = function (k) { return H[k] ? H[k].photo : ""; };
    var L = [["Tue 19:00", "Conversation", "HSK 2–4", "dorota"], ["Thu 12:00", "Culture", "All levels", "vanessa"], ["Sat 15:00", "Characters", "Beginner", "xiaojing"]];
    $("ss").innerHTML = L.map(function (s, i) {
      return '<div class="c"><img src="' + h(s[3]) + '" alt=""><div class="t"><b>' + s[0] + ' <span class="cat" style="background:' + CAT[s[1]] + '">' + s[1] + "</span></b>" + s[2] + " · with " + (H[s[3]] ? H[s[3]].name : "") + '</div><span class="im" data-i="' + i + '">I\'m in</span></div>';
    }).join("");
    $("heroFaces").innerHTML = Object.keys(H).map(function (k) { return '<img src="' + H[k].photo + '" alt="' + H[k].name + '">'; }).join("");
    $("hosts").innerHTML = Object.keys(H).map(function (k) { var x = H[k]; return '<div class="host"><img src="' + x.photo + '" alt=""><b>' + x.name + "</b><span>" + (x.bio || "") + "</span></div>"; }).join("");
  }
  fetch("/app-assets/hosts.json").then(function (r) { return r.json(); }).then(sessions).catch(function () { sessions({}); });
  var si = 0;
  every(1300, function () { var b = document.querySelectorAll(".ss .im"); if (!b.length) return; var x = b[si % b.length]; x.classList.toggle("on"); x.textContent = x.classList.contains("on") ? "✓ I'm in" : "I'm in"; si++; });
  every(2200, function () { var a = $("addw"); a.classList.toggle("done"); a.textContent = a.classList.contains("done") ? "✓ Added to your flashcards" : "+ Add 4 words to my flashcards"; });

  // ---------- your way ----------
  var pz = 0; every(1800, function () { pz = 1 - pz; var s = $("sw1").children; s[0].classList.toggle("on", !pz); s[1].classList.toggle("on", !!pz); $("pz").textContent = pz ? "ㄋㄧˇ ㄏㄠˇ" : "nǐ hǎo"; });
  var tz = 0; every(1800, function () { tz = 1 - tz; var s = $("sw2").children; s[0].classList.toggle("on", !tz); s[1].classList.toggle("on", !!tz); $("st").textContent = tz ? "學習漢語" : "学习汉语"; });
  var sn = 0; every(2200, function () { var im = $("seasons").querySelectorAll("img"); im.forEach(function (x) { x.classList.remove("on"); }); sn = (sn + 1) % im.length; im[sn].classList.add("on"); $("seasonN").textContent = im[sn].getAttribute("data-n"); });

  // ---------- height for the page ----------
  function report() {}
  if (window.ResizeObserver) new ResizeObserver(report).observe(document.body);
  window.addEventListener("load", report);
})();
