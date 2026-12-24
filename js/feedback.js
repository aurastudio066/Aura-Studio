/* =========================================================
   AURA STUDIO — FEEDBACK PAGE
   1. Write: sends the customer's name and feedback to WhatsApp.
   2. Watch: one feedback rises up, waits, goes down, then the
      next one rises. The words come from data/feedback-data.js.
   ========================================================= */
(function () {
  "use strict";
  var A = window.AURA, $ = A.$, esc = A.esc, wa = A.wa;

  /* ---------- 1. Write feedback ---------- */
  var form = $("#fb-form"), nameIn = $("#fb-name"), textIn = $("#fb-text"), left = $("#fb-left");
  var MAX = Number(textIn.getAttribute("maxlength"));
  function check(input, errId, msg) {
    var bad = !input.value.trim();
    document.getElementById(errId).textContent = bad ? msg : "";
    input.closest(".field").classList.toggle("bad", bad);
    input.setAttribute("aria-invalid", String(bad));
    return !bad;
  }
  var checkName = function () { return check(nameIn, "e-fb-name", "Enter your name."); };
  var checkText = function () { return check(textIn, "e-fb-text", "Write your feedback."); };
  function count() { left.textContent = textIn.value.length + " of " + MAX + " letters"; }
  nameIn.addEventListener("input", function () { if (nameIn.closest(".field").classList.contains("bad")) checkName(); });
  textIn.addEventListener("input", function () { count(); if (textIn.closest(".field").classList.contains("bad")) checkText(); });
  count();
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var okName = checkName(), okText = checkText();
    if (!okName || !okText) { (okName ? textIn : nameIn).focus(); return; }
    var link = wa("Hi Aura Studio, here is my feedback for your website.\n\nName: " + nameIn.value.trim() + "\n\nFeedback: " + textIn.value.trim());
    var w = window.open(link, "_blank");
    if (w) { try { w.opener = null; } catch (err) { /* ignore */ } }
    $("#fb-status").innerHTML = 'Thank you. Press send in WhatsApp to finish. If it didn\'t open, <a href="' + esc(link) + '" target="_blank" rel="noopener">tap here to send it</a>.';
    if (!w) window.location.href = link;
  });

  /* ---------- 2. Watch feedback: an automatic slideshow, with buttons too ---------- */
  var LIST = (window.FEEDBACK || []).filter(function (f) { return f && f.name && f.text; });
  var stage = $("#fb-stage"), bar = $("#fb-bar"), num = $("#fb-num"), pauseBtn = $("#fb-pause");
  if (!LIST.length) {
    stage.classList.add("empty");
    stage.innerHTML = "<p>No feedback here yet. Be the first to write one.</p>";
    return;
  }
  stage.innerHTML = LIST.map(function (f) {
    return "<figure class=\"fb-item\"><blockquote>" + esc(f.text) + "</blockquote><figcaption>" + esc(f.name) + "</figcaption></figure>";
  }).join("");
  var items = A.$$(".fb-item", stage), now = 0, timer = 0, paused = false;

  /* The box is as tall as the longest feedback, so the page never jumps */
  function fit() {
    var h = 0;
    items.forEach(function (el) { h = Math.max(h, el.offsetHeight); });
    stage.style.height = Math.max(h + 72, 260) + "px";
  }
  /* Longer feedback stays up longer, so people can finish reading */
  function readTime(i) { return Math.min(12000, 3000 + LIST[i].text.length * 45); }
  function wait(ms) { clearTimeout(timer); if (!paused) timer = setTimeout(function () { move(1); }, ms); }
  function rise() {
    items[now].classList.add("up");
    num.textContent = (now + 1) + " of " + items.length;
    wait(readTime(now));
  }
  /* This one goes down, then the next one (or the one before) rises */
  function move(step) {
    clearTimeout(timer);
    items.forEach(function (el) { el.classList.remove("up"); });
    now = (now + step + items.length) % items.length;
    timer = setTimeout(rise, 750);
  }
  $("#fb-prev").addEventListener("click", function () { move(-1); });
  $("#fb-next").addEventListener("click", function () { move(1); });
  pauseBtn.addEventListener("click", function () {
    paused = !paused;
    pauseBtn.textContent = paused ? "Play" : "Pause";
    if (items[now].classList.contains("up")) wait(paused ? 0 : 1200);
  });
  bar.hidden = items.length < 2;

  fit();
  window.addEventListener("resize", fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  setTimeout(rise, 300);
})();
