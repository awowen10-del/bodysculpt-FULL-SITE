/* v389: WEEKLY · MONTHLY · QUARTERLY · YEARLY, one press apart. Ash: "Quick jump to and from so
   if I need to check something I can". Loaded by the planning pages, in the same spot on each.

   A jump lands on the period that goes with the one on screen: January opens Q1, Q1 opens
   January. Where he last was wins when the two overlap, so checking this week from January and
   pressing Monthly goes back to January, not to December. That note is kept for this tab only
   (sessionStorage); this file never talks to the store.
     BSJump.at("m", "2027-01")   a page saying what it is showing: y 2027, q 2027-Q1, m 2027-01, w its Monday */
(function () {
  var LEVELS = [["w", "Weekly"], ["m", "Monthly"], ["q", "Quarterly"], ["y", "Yearly"]];
  var SHAPE = { y: /^\d{4}$/, q: /^\d{4}-Q[1-4]$/, m: /^\d{4}-(0[1-9]|1[0-2])$/, w: /^\d{4}-\d{2}-\d{2}$/ };
  var level = "", key = "";
  function two(n) { return String(n).padStart(2, "0"); }
  function ymd(d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); }
  function day(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function plus(s, n) { var d = day(s); d.setDate(d.getDate() + n); return ymd(d); }
  function read(l) { try { var v = sessionStorage.getItem("bodysculpt:at:" + l); return v && SHAPE[l].test(v) ? v : ""; } catch (e) { return ""; } }
  function write(l, v) { try { sessionStorage.setItem("bodysculpt:at:" + l, v); } catch (e) {} }
  // first and last day
  function span(l, k) {
    if (l === "w") return [k, plus(k, 6)];
    var y = +k.slice(0, 4), a = l === "y" ? 1 : l === "q" ? +k[6] * 3 - 2 : +k.slice(5), b = l === "y" ? 12 : l === "q" ? a + 2 : a;
    return [y + "-" + two(a) + "-01", ymd(new Date(y, b, 0, 12))];
  }
  function meet(a, b) { return a[0] <= b[1] && b[0] <= a[1]; }
  // the period of a level that a day is in
  function of(l, d) {
    var m = +d.slice(5, 7);
    return l === "y" ? d.slice(0, 4) : l === "q" ? d.slice(0, 5) + "Q" + Math.ceil(m / 3) : l === "m" ? d.slice(0, 7) : plus(d, -((day(d).getDay() + 6) % 7));
  }
  function target(l) {
    var here = span(level, key), was = read(l), now = ymd(new Date());
    if (was && meet(span(l, was), here)) return was;
    if (now >= here[0] && now <= here[1]) return of(l, now);
    return of(l, level === "w" ? plus(here[0], 3) : here[0]);   // a week belongs where its Thursday is
  }
  function href(l) {
    var k = target(l);
    return l === "y" ? "/yearly.html?y=" + k : l === "m" ? "/monthly.html?ym=" + k : l === "w" ? "/index.html?week=" + k
      : (+k.slice(0, 4) < 2027 ? "/quarterly.html?q=" : "/quarter.html?q=") + k;
  }
  function draw() {
    var el = document.getElementById("planJump"); if (!el || !level) return;
    el.innerHTML = LEVELS.map(function (l) {
      return l[0] === level ? '<span aria-current="page">' + l[1] + "</span>" : '<a href="' + href(l[0]) + '">' + l[1] + "</a>";
    }).join("");
  }
  function at(l, k) {
    k = String(k || ""); if (!SHAPE[l] || !SHAPE[l].test(k)) return;
    level = l; key = k; write(l, k); draw();
  }
  // what the address asked for, once: left there, a reload would keep going back to it
  function asked(name, l) {
    var m = new RegExp("[?&]" + name + "=([^&#]+)").exec(location.search || "");
    if (!m) return "";
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {}
    return SHAPE[l].test(m[1]) ? m[1] : "";
  }
  if (document.head && document.createElement) {
    var css = document.createElement("style");
    css.textContent = ".plan-jump{display:flex;justify-content:center;gap:2px;width:max-content;max-width:100%;margin:12px auto 16px;min-height:38px;padding:3px;background:var(--card);border:1px solid var(--line);border-radius:var(--r-pill);}" +
      ".plan-jump a,.plan-jump span{font-size:13px;font-weight:600;line-height:20px;padding:5px 16px;border-radius:var(--r-pill);color:var(--ink-dim);text-decoration:none;}" +
      ".plan-jump a:hover{color:var(--ink);background:var(--navy-2);} .plan-jump a:focus-visible{outline:none;box-shadow:var(--focus);}" +
      ".plan-jump span{background:rgba(var(--teal-rgb),.14);color:var(--ink-strong);font-weight:700;}" +
      ".wrap .plan-jump{margin-top:4px;}" +   // Weekly's header starts 8px lower
      "header:has(#tabBar:not([hidden])) .plan-jump{display:none;}" +   // the numbers side has its own tabs
      "@media(max-width:520px){.plan-jump a,.plan-jump span{padding:5px 10px;}}";
    document.head.appendChild(css);
  }
  // Back brings a page out of memory with the links it had when he left it
  if (window.addEventListener) window.addEventListener("pageshow", function (e) { if (e.persisted && level) at(level, key); });
  window.BSJump = { at: at, asked: asked, target: target };
})();
