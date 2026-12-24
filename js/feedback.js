/* =========================================================
   AURA STUDIO — FEEDBACK PAGE
   1. Write: saves the name and feedback in a Google Sheet
      (through a Google Form) and shows it on the page at once.
   2. Watch: an automatic slideshow. One feedback rises up,
      waits, goes down, then the next one rises.
   The addresses come from data/feedback-data.js.
   ========================================================= */
(function () {
  "use strict";
  var A = window.AURA, $ = A.$, esc = A.esc, LINK = window.FEEDBACK_LINK || {};
  var clean = function (s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); };
  var hasLink = function (s) { return /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|info|lk|ru|xyz|top|shop|io)\b/i.test(s); };

  /* ---------- 2. Watch feedback ---------- */
  var stage = $("#fb-stage"), bar = $("#fb-bar"), num = $("#fb-num"), pauseBtn = $("#fb-pause");
  var LIST = [], items = [], now = 0, timer = 0, paused = false;

  function fit() {   /* the box is as tall as the longest feedback, so the page never jumps */
    var h = 0;
    items.forEach(function (el) { h = Math.max(h, el.offsetHeight); });
    stage.style.height = items.length ? Math.max(h + 72, 260) + "px" : "";
  }
  function readTime(i) { return Math.min(12000, 3000 + LIST[i].text.length * 45); }
  function wait(ms) { clearTimeout(timer); if (!paused) timer = setTimeout(function () { move(1); }, ms); }
  function rise() {
    items[now].classList.add("up");
    num.textContent = (now + 1) + " of " + items.length;
    wait(readTime(now));
  }
  function move(step) {   /* this one goes down, then the next one (or the one before) rises */
    clearTimeout(timer);
    items.forEach(function (el) { el.classList.remove("up"); });
    now = (now + step + items.length) % items.length;
    timer = setTimeout(rise, 750);
  }
  function show(list, first) {
    LIST = list; now = first || 0;
    clearTimeout(timer);
    stage.classList.toggle("empty", !LIST.length);
    bar.hidden = LIST.length < 2;
    if (!LIST.length) { items = []; stage.innerHTML = "<p>No feedback here yet. Be the first to write one.</p>"; fit(); return; }
    stage.innerHTML = LIST.map(function (f) {
      return '<figure class="fb-item"><blockquote>' + esc(f.text) + "</blockquote><figcaption>" + esc(f.name) + "</figcaption></figure>";
    }).join("");
    items = A.$$(".fb-item", stage);
    fit();
    timer = setTimeout(rise, 300);
  }
  $("#fb-prev").addEventListener("click", function () { move(-1); });
  $("#fb-next").addEventListener("click", function () { move(1); });
  pauseBtn.addEventListener("click", function () {
    paused = !paused;
    pauseBtn.textContent = paused ? "Play" : "Pause";
    if (items[now].classList.contains("up")) wait(1200);
  });
  window.addEventListener("resize", fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  /* Read the Google Sheet: newest feedback first */
  var same = function (a, b) { return a.name === b.name && a.text === b.text; };
  var turn = 0;
  function read(done) {
    if (!LINK.sheet) { done(null); return; }
    var cb = "auraFeedback" + (++turn), s = document.createElement("script"), over = false;
    var end = function (list) { if (over) return; over = true; clearTimeout(t); s.remove(); window[cb] = function () {}; done(list); };
    var t = setTimeout(function () { end(null); }, 12000);
    window[cb] = function (r) {
      if (!r || !r.table) { end(null); return; }
      var val = function (c) { return clean(c && c.v); };
      end((r.table.rows || []).map(function (row) { return { name: val(row.c[0]).slice(0, 60), text: val(row.c[1]).slice(0, 300) }; })
        .filter(function (f) { return f.name && f.text && !hasLink(f.name + " " + f.text); }));
    };
    s.onerror = function () { end(null); };
    s.src = "https://docs.google.com/spreadsheets/d/" + LINK.sheet + "/gviz/tq?headers=1&tq=" + encodeURIComponent("select B, C where C is not null order by A desc limit 60") + "&tqx=out:json;responseHandler:" + cb + "&t=" + Date.now();
    document.head.appendChild(s);
  }
  var mine = [];   /* what this visitor just wrote: shows at once, before Google answers */
  function merge(list) { return mine.filter(function (m) { return !list.some(function (f) { return same(f, m); }); }).concat(list); }
  function refresh() {
    read(function (list) {
      if (!list) return;
      var next = merge(list);
      if (next.length === LIST.length && next.every(function (f, i) { return same(f, LIST[i]); })) return;
      var cur = LIST[now], at = -1;
      if (cur) next.forEach(function (f, i) { if (at < 0 && same(f, cur)) at = i; });
      show(next, Math.max(at, 0));
    });
  }
  stage.classList.add("empty");
  stage.innerHTML = "<p>Loading feedback…</p>";
  read(function (list) {
    show(merge(list || []), 0);
    if (!list && !LIST.length) stage.innerHTML = "<p>Feedback can't load right now. Please refresh the page.</p>";
  });
  setInterval(function () { if (!document.hidden) refresh(); }, 60000);

  /* ---------- 1. Write feedback ---------- */
  var form = $("#fb-form"), nameIn = $("#fb-name"), textIn = $("#fb-text"), left = $("#fb-left"), status = $("#fb-status"), btn = form.querySelector("button[type=submit]");
  var MAX = Number(textIn.getAttribute("maxlength"));
  function check(input, errId, empty) {
    var v = clean(input.value), msg = !v ? empty : hasLink(v) ? "Please write without website links." : "";
    document.getElementById(errId).textContent = msg;
    input.closest(".field").classList.toggle("bad", !!msg);
    input.setAttribute("aria-invalid", String(!!msg));
    return !msg;
  }
  var checkName = function () { return check(nameIn, "e-fb-name", "Enter your name."); };
  var checkText = function () { return check(textIn, "e-fb-text", "Write your feedback."); };
  function count() { left.textContent = textIn.value.length + " of " + MAX + " letters"; }
  nameIn.addEventListener("input", function () { if (nameIn.closest(".field").classList.contains("bad")) checkName(); });
  textIn.addEventListener("input", function () { count(); if (textIn.closest(".field").classList.contains("bad")) checkText(); });
  count();
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (btn.disabled) return;
    var okName = checkName(), okText = checkText();
    if (!okName || !okText) { (okName ? textIn : nameIn).focus(); return; }
    if ($("#fb-more").value) return;   /* only robots fill this hidden box */
    var f = { name: clean(nameIn.value), text: clean(textIn.value) }, body = new URLSearchParams();
    body.append(LINK.name, f.name); body.append(LINK.text, f.text);
    btn.disabled = true; status.textContent = "Submitting…";
    var fail = function () { btn.disabled = false; status.textContent = "It didn't submit. Check your internet and try again."; };
    if (!LINK.form) { fail(); return; }
    fetch(LINK.form, { method: "POST", mode: "no-cors", body: body }).then(function () {
      mine.unshift(f);
      show(merge(LIST.filter(function (x) { return !same(x, f); })), 0);
      status.textContent = "Thank you! Your feedback is on the page now.";
      form.reset(); count();
      if (window.innerWidth < 980) stage.scrollIntoView({ block: "center" });
      setTimeout(function () { btn.disabled = false; }, 15000);   /* stops double sending */
    }, fail);
  });
})();
