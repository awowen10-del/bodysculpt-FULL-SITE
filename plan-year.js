/* v369: WHICH YEAR ASH IS PLANNING. Loaded by yearly.html, monthly.html and quarterly.html.

   Every month, week and quarter is already stored under its own date, so a new year is empty
   until something is typed in it and the old one stays where it is. "Start a new year" is
   therefore only a choice of which year the planning pages OPEN on. This file never talks to
   the store: it keeps two small notes in this browser and nothing else.
     bodysculpt:planYear  the year he has started planning ("2027")
     bodysculpt:lookYear  "2026|2026-12-29": a different year he is looking at today. It runs
                          out overnight, so a look back never leaves the pages stuck there. */
(function () {
  var FIRST = 2026;   // the first year with records
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function calendar() { return new Date().getFullYear(); }
  // the year he started, or 0. Never further off than next year, whatever the note says.
  function started() {
    var y = Number(read("bodysculpt:planYear"));
    return (y >= FIRST && y <= calendar() + 1) ? y : 0;
  }
  function home() { return Math.max(started(), calendar()); }
  function years() { var out = []; for (var y = FIRST; y <= home(); y++) out.push(y); return out; }
  function get() {
    var p = String(read("bodysculpt:lookYear") || "").split("|"), y = Number(p[0]);
    return (p[1] === today() && years().indexOf(y) >= 0) ? y : home();
  }
  function look(y) { if (years().indexOf(y) >= 0) write("bodysculpt:lookYear", y === home() ? null : y + "|" + today()); }
  function start(y) { if (y === calendar() + 1) { write("bodysculpt:planYear", String(y)); write("bodysculpt:lookYear", null); } }
  // the same switch on each page: one button a year, nothing at all while there is only one
  function draw(el, onPick, shown) {   // shown: the year on screen, when it isn't the planning year
    if (!el) return;
    var ys = years(), cur = shown || get();
    el.hidden = ys.length < 2;
    el.innerHTML = ys.map(function (y) {
      return '<button type="button" data-year="' + y + '" aria-pressed="' + (y === cur) + '">' + y + "</button>";
    }).join("");
    el.onclick = function (e) {
      var b = e.target.closest("[data-year]"); if (!b) return;
      var y = Number(b.getAttribute("data-year"));
      look(y);
      if (y === home()) write("bodysculpt:planYear", String(y));   // v370: picking the newest year by hand is starting it
      draw(el, onPick); onPick(get());
    };
  }
  window.BSYear = { get: get, look: look, start: start, started: started, years: years, calendar: calendar, draw: draw };
})();
