/* =========================================================
   AURA STUDIO — PAGE SECTIONS
   Builds the services, featured work, categories, typesetting
   samples and packages from the data files, and sends the
   contact form to WhatsApp. Every page uses this file; each part
   runs only on the page that has it. You shouldn't need to edit this file.
   ========================================================= */
(function () {
  "use strict";
  var A = window.AURA, $ = A.$, $$ = A.$$, esc = A.esc, wa = A.wa, svg = A.svg, paintIcons = A.paintIcons;
  var PORTFOLIO = (window.PORTFOLIO || []).filter(function (p) { return p.visible !== false; });
  var DOCS = (window.TYPESETTING || []).filter(function (d) { return d.visible !== false; });
  var src = function (p) { return (window.IMAGE_MAP && window.IMAGE_MAP[p]) || p; };
  var PORTFOLIO_URL = window.PORTFOLIO_URL || "portfolio.html";
  var PLATFORM_ICON = { Facebook: window.FB_PATH, TikTok: window.TT_PATH, Instagram: window.IG_PATH };
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* ---------- 4. Services ---------- */
  var SERVICES = window.SERVICES || [];
  function symbolHtml(s) {
    return esc(s).replace(/([\u0D80-\u0DFF\u200D]+)/g, '<span class="si">$1</span>');
  }
  if ($("#services-list")) $("#services-list").innerHTML = SERVICES.map(function (s) {
    var hasEx = !!s.examples;
    var href = hasEx ? PORTFOLIO_URL + "#" + s.examples : wa("Hi Aura Studio, I'd like to ask about " + s.title + ".");
    return '<li><a class="svc" href="' + esc(href) + '"' + (hasEx ? "" : ' target="_blank" rel="noopener"') + ">" +
      '<span class="sym" aria-hidden="true"><span class="sym-in">' + symbolHtml(s.symbol || "") + "</span></span>" +
      "<b>" + esc(s.title) + '</b><span class="tx">' + esc(s.text) + "</span>" +
      '<span class="go">' + (hasEx ? "See examples" : "Ask about this") + "</span></a></li>";
  }).join("");
  /* Phones show the first 6 services, with a button for the rest */
  var svcList = $("#services-list");
  if (svcList && SERVICES.length > 6) {
    svcList.classList.add("collapsed");
    var more = document.createElement("button");
    more.type = "button"; more.className = "btn btn-line more-svc";
    more.textContent = "Show all " + SERVICES.length + " services";
    more.addEventListener("click", function () {
      svcList.classList.remove("collapsed"); more.remove();
      var next = svcList.querySelectorAll(".svc")[6]; if (next) next.focus();
    });
    svcList.insertAdjacentElement("afterend", more);
  }
  var select = $("#f-service");
  if (select) SERVICES.forEach(function (s) {
    var o = document.createElement("option"); o.value = s.title; o.textContent = s.title; select.appendChild(o);
  });

  /* ---------- 5. Featured work ---------- */
  if ($("#featured")) $("#featured").innerHTML = PORTFOLIO.filter(function (p) { return p.featured; }).slice(0, 8).map(function (p, i) {
    return '<a class="wk" href="' + esc(PORTFOLIO_URL + "#p-" + p.id) + '">' +
      '<span class="mat"><img src="' + esc(src(p.thumb || p.image)) + '" alt="' + esc(p.title) + '" loading="' + (i < 2 ? "eager" : "lazy") + '" decoding="async"></span>' +
      '<span class="t">' + esc(p.title) + '</span><span class="m">' + esc(p.size || "") + "</span></a>";
  }).join("");

  /* ---------- 6. Design categories ---------- */
  function countFor(f) {
    if (f === "typesetting") return DOCS.length;
    return PORTFOLIO.filter(function (p) {
      var c = Array.isArray(p.categories) ? p.categories : [p.categories || p.category];
      return c.indexOf(f) !== -1;
    }).length;
  }
  if ($("#cats")) $("#cats").innerHTML = (window.DESIGN_CATEGORIES || []).map(function (c) {
    var n = countFor(c.filter);
    var unit = c.filter === "video" ? (n === 1 ? "video" : "videos") : c.filter === "typesetting" ? (n === 1 ? "document" : "documents") : (n === 1 ? "design" : "designs");
    return '<li><a class="cat" href="' + esc(PORTFOLIO_URL + "#" + c.filter) + '">' +
      '<span class="mat"><img src="' + esc(src(c.cover)) + '" alt="" loading="lazy" decoding="async"></span>' +
      "<b>" + esc(c.title) + '</b><span class="n">' + n + " " + unit + "</span></a></li>";
  }).join("");

  /* ---------- 7. Typesetting & academic work ---------- */
  var PACKS = window.STUDY_PACKS || [];
  function rs(n) { return "Rs.\u00a0" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function was(p) { return p.was ? '<s><span class="sr-only">Was </span>' + rs(p.was) + "</s>" : ""; }
  if ($("#papers") && !PACKS.length) $("#papers").hidden = true;
  function packId(p) { return "pack-" + p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }
  function posterOf(p) { return PORTFOLIO.filter(function (x) { return x.id === p.poster; })[0]; }
  function packHtml(p) {
    var b = p.bundle, art = posterOf(p);
    return '<a class="btn btn-line pack-back" href="#subjects"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>All subjects</a>' +
      '<div class="pack-view"><article class="pack">' +
      '<ul class="pack-points">' + (p.points || []).map(function (x) { return "<li>" + CHECK + "<span>" + esc(x) + "</span></li>"; }).join("") + "</ul>" +
      '<ul class="pack-prices">' + (p.prices || []).map(function (r) {
        return "<li><span>" + esc(r.item) + (r.note ? "<small>" + esc(r.note) + "</small>" : "") + '</span><span class="pr">' + was(r) + "<b>" + rs(r.now) + "</b></span></li>";
      }).join("") + "</ul>" +
      (b ? '<div class="pack-bundle"><p><b>' + esc(b.name) + "</b><small>" + esc(b.note || "") + '</small></p><p class="pr">' + was(b) + "<b>" + rs(b.now) + "</b>" +
        (b.was ? "<small>Save " + rs(b.was - b.now) + "</small>" : "") + "</p></div>" : "") +
      '<div class="pack-actions"><a class="btn btn-solid" href="' + esc(wa("Hi Aura Studio, I'd like to order the " + p.order + ". Please send me the details and a sample.")) + '" target="_blank" rel="noopener"><span class="i-wa"></span>Order on WhatsApp</a>' +
      (p.video ? '<a class="text-link" href="' + esc(PORTFOLIO_URL + "#p-" + p.video) + '">Watch the video</a>' : "") + "</div></article>" +
      (art ? '<a class="pack-poster" href="' + esc(PORTFOLIO_URL + "#p-" + p.poster) + '"><img src="' + esc(src(art.image)) + '" alt="' + esc(p.name) + ' poster. Open it full size." width="1600" height="2000" decoding="async"></a>' : "") + "</div>";
  }
  var packBox = $("#packs"), subjects = $("#subjects");
  if (packBox && subjects) {
    var packTitle = $("#papers-title .hl"), packLede = $("#papers-lede"), listTitle = packTitle.textContent, listLede = packLede.textContent, pageTitle = document.title;
    var tileHtml = function (p) {
      var art = posterOf(p);
      return '<li><a class="tile" href="#' + packId(p) + '"><span class="tile-pic poster" aria-hidden="true">' + (art ? '<img src="' + esc(src(art.thumb || art.image)) + '" alt="" width="640" height="800" decoding="async">' : "") + "</span>" +
        "<b>" + esc(p.name) + "</b></a></li>";
    };
    var groups = [];
    PACKS.forEach(function (p) {
      var name = p.group || "Other subjects", g = groups.filter(function (x) { return x.name === name; })[0];
      if (!g) groups.push(g = { name: name, packs: [] });
      g.packs.push(p);
    });
    subjects.innerHTML = groups.map(function (g) {
      return '<section class="subject-group"><h2 class="pk-title"><span class="hl">' + esc(g.name) + '</span></h2><ul class="tiles subjects">' + g.packs.map(tileHtml).join("") + "</ul></section>";
    }).join("");
    /* The address decides what shows: papers.html is the list, papers.html#pack-physics is one subject */
    var showPack = function (move) {
      var p = PACKS.filter(function (x) { return "#" + packId(x) === location.hash; })[0];
      subjects.hidden = !!p; packBox.hidden = !p;
      packBox.innerHTML = p ? packHtml(p) : "";
      packTitle.textContent = p ? p.name : listTitle;
      packLede.textContent = p ? p.about : listLede;
      document.title = p ? p.name + " tute pack | Aura Studio" : pageTitle;
      if (p) paintIcons(packBox);
      if (move) {
        window.scrollTo({ top: 0, behavior: "instant" });
        var t = $("#papers-title"); t.tabIndex = -1; t.focus({ preventScroll: true });
      }
    };
    window.addEventListener("hashchange", function () { showPack(true); });
    showPack(false);
  }

  /* ---------- Reels row ---------- */
  var REELS = (window.HOME_REELS || []).map(function (id) { return PORTFOLIO.filter(function (p) { return p.id === id && p.video; })[0]; }).filter(Boolean);
  if ($("#reels-block") && !REELS.length) $("#reels-block").hidden = true;
  if ($("#reels")) $("#reels").innerHTML = REELS.map(function (p) {
    return '<a class="reel" href="' + esc(PORTFOLIO_URL + "#p-" + p.id) + '"><span class="reel-ph"><img src="' + esc(src(p.thumb || p.image)) + '" alt="" loading="lazy" decoding="async">' +
      '<span class="play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg></span></span>' +
      '<span class="t">' + esc(p.title) + '</span><span class="m">' + esc(p.size || "") + "</span></a>";
  }).join("");

  var tabs = $$(".seg [role=tab]"), panel = $("#ts-panel");
  function listJoin(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function renderTs(medium) {
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-medium") === medium;
      t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
      if (on) panel.setAttribute("aria-labelledby", t.id);
    });
    if (medium === "Campus") {
      panel.innerHTML =
        '<ul class="campus">' +
        "<li><b>Assignment formatting and typesetting</b><span>Clean headings, tables, figures, references and page layout.</span></li>" +
        "<li><b>Presentation slide design</b><span>Clear, well-designed slides for your presentations and vivas.</span></li>" +
        "<li><b>Academic posters</b><span>Research and project posters, ready to print.</span></li></ul>" +
        '<p class="ts-note">Formatting and design only. The content stays yours.</p>' +
        '<div class="ts-actions"><a class="btn btn-solid" href="' + esc(wa("Hi Aura Studio, I'd like help with a campus assignment, presentation or poster.")) + '" target="_blank" rel="noopener"><span class="i-wa"></span>Send your draft on WhatsApp</a></div>';
      paintIcons(panel);
      return;
    }
    var docs = DOCS.filter(function (d) { return d.medium === medium; });
    var types = [];
    docs.forEach(function (d) { var t = /^[A-Z]{2}/.test(d.type) ? d.type : d.type.charAt(0).toLowerCase() + d.type.slice(1); if (types.indexOf(t) === -1) types.push(t); });
    var feats = [];
    docs.forEach(function (d) { (d.features || []).forEach(function (f) { if (feats.indexOf(f) === -1) feats.push(f); }); });
    panel.innerHTML =
      '<div class="pages">' + docs.slice(0, 3).map(function (d) {
        var th = (d.thumbs && d.thumbs[0]) || d.pages[0];
        return '<a href="' + esc(PORTFOLIO_URL + "#p-" + d.id) + '" aria-label="' + esc(d.title) + '"><img src="' + esc(src(th)) + '" alt="" loading="lazy" decoding="async"></a>';
      }).join("") + "</div>" +
      '<p class="ts-sum">' + docs.length + " " + medium + "-medium sample" + (docs.length === 1 ? "" : "s") + ": " + listJoin(types.slice(0, 4).map(function (t) { return /s$/.test(t) ? t : t + "s"; })) + ".</p>" +
      '<ul class="tags">' + feats.slice(0, 6).map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
      '<div class="ts-actions"><a class="btn btn-line" href="' + esc(PORTFOLIO_URL + "#typesetting") + '">See typing samples</a>' +
      '<a class="btn btn-solid" href="' + esc(wa("Hi Aura Studio, I'd like " + medium + " typing done.")) + '" target="_blank" rel="noopener"><span class="i-wa"></span>Ask about typing</a></div>';
    paintIcons(panel);
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { renderTs(t.getAttribute("data-medium")); });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      var n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); renderTs(n.getAttribute("data-medium"));
    });
  });
  if (panel) renderTs("Sinhala");

  /* ---------- Typing samples: 4 Sinhala and 4 English, after the 3 shown above ---------- */
  if ($("#typing-samples")) {
    var pick = function (m) { return DOCS.filter(function (d) { return d.medium === m; }).slice(3, 7); };
    $("#typing-samples").innerHTML = pick("Sinhala").concat(pick("English")).map(function (d) {
      return '<a class="wk" href="' + esc(PORTFOLIO_URL + "#p-" + d.id) + '"><span class="mat"><img src="' + esc(src((d.thumbs && d.thumbs[0]) || d.pages[0])) + '" alt="" loading="lazy" decoding="async"></span>' +
        '<span class="t">' + esc(d.title) + '</span><span class="m">' + esc(d.medium) + "</span></a>";
    }).join("");
  }

  /* ---------- 8. Build your own package ---------- */
  var PB = window.PACKAGE_BUILDER;
  if ($("#builder-block") && !PB) $("#builder-block").hidden = true;
  if ($("#builder") && PB) {
    var pb = $("#builder");
    var tick = function (group, list, icons) {
      return list.map(function (x, i) {
        return '<label class="pb-tick"><input type="checkbox" name="' + group + '" value="' + esc(x.name) + '"' + (x.on ? " checked" : "") + '><span>' +
          (icons ? svg(PLATFORM_ICON[x.name]) : "") + esc(x.name) + "</span></label>";
      }).join("");
    };
    pb.innerHTML =
      '<div class="pb-choices">' +
      '<fieldset><legend>Pages we look after</legend><div class="pb-ticks">' + tick("platform", PB.platforms || [], true) + "</div></fieldset>" +
      '<fieldset><legend>How many each month</legend>' + (PB.amounts || []).map(function (x, i) {
        return '<div class="pb-row"><label for="pb-n' + i + '">' + esc(x.title) + '</label><div class="pb-step">' +
          '<button type="button" data-i="' + i + '" data-d="-1" aria-label="Fewer ' + esc(x.many) + '">\u2212</button>' +
          '<input id="pb-n' + i + '" type="number" inputmode="numeric" min="0" max="' + x.max + '" value="' + x.start + '">' +
          '<button type="button" data-i="' + i + '" data-d="1" aria-label="More ' + esc(x.many) + '">+</button></div></div>';
      }).join("") + "</fieldset>" +
      ((PB.extras || []).length ? '<fieldset><legend>Add if you need</legend><div class="pb-ticks">' + tick("extra", PB.extras, false) + "</div></fieldset>" : "") +
      '</div><div class="pb-sum"><p class="pb-h">Your package</p><ul id="pb-list" aria-live="polite"></ul><p class="pb-err" id="pb-err" role="alert"></p>' +
      '<button class="btn btn-mist" type="submit"><span class="i-wa"></span>Send my package</button></div>';

    var pbNum = function (i) {
      var n = parseInt($("#pb-n" + i).value, 10);
      return isNaN(n) ? 0 : Math.max(0, Math.min(PB.amounts[i].max, n));
    };
    var pbTicked = function (group) { return $$('input[name="' + group + '"]:checked', pb).map(function (x) { return x.value; }); };
    var pbLines = function () {
      var out = [], pages = pbTicked("platform");
      if (pages.length) out.push((pages.length > 1 ? "Pages: " : "Page: ") + listJoin(pages));
      (PB.amounts || []).forEach(function (x, i) { var n = pbNum(i); if (n) out.push(n + " " + (n === 1 ? x.one : x.many) + " each month"); });
      return out.concat(pbTicked("extra"));
    };
    var pbDraw = function () {
      $("#pb-list").innerHTML = pbLines().map(function (l) { return "<li>" + CHECK + "<span>" + esc(l) + "</span></li>"; }).join("") || "<li>Nothing chosen yet</li>";
      $("#pb-err").textContent = "";
    };
    pb.addEventListener("click", function (e) {
      var b = e.target.closest("[data-d]"); if (!b) return;
      var i = Number(b.getAttribute("data-i"));
      $("#pb-n" + i).value = Math.max(0, Math.min(PB.amounts[i].max, pbNum(i) + Number(b.getAttribute("data-d"))));
      pbDraw();
    });
    pb.addEventListener("input", pbDraw);
    pb.addEventListener("change", function (e) {
      if (e.target.type === "number") { var i = Number(e.target.id.slice(4)); e.target.value = pbNum(i); pbDraw(); }
    });
    pb.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!pbTicked("platform").length) { $("#pb-err").textContent = "Choose at least one page."; $('input[name="platform"]', pb).focus(); return; }
      if (!(PB.amounts || []).some(function (x, i) { return pbNum(i) > 0; }) && !pbTicked("extra").length) { $("#pb-err").textContent = "Choose how many posts or videos you need."; $("#pb-n0").focus(); return; }
      var link = wa("Hi Aura Studio, I'd like this social media package:\n\n- " + pbLines().join("\n- ") + "\n\nPlease send me a price.");
      var w = window.open(link, "_blank");
      if (w) { try { w.opener = null; } catch (err) { /* ignore */ } } else window.location.href = link;
    });
    pbDraw();
  }

  /* ---------- 12. Contact form → WhatsApp ---------- */
  var form = $("#form");
  var rules = [
    ["f-name", "e-name", function (v) { return v.trim() ? "" : "Enter your name."; }],
    ["f-phone", "e-phone", function (v) { return v.replace(/\D/g, "").length >= 9 ? "" : "Enter a phone number we can reach you on."; }],
    ["f-email", "e-email", function (v) { return !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? "" : "Check the email address, or leave it empty."; }],
    ["f-service", "e-service", function (v) { return v ? "" : "Choose the service you need."; }],
    ["f-msg", "e-msg", function (v) { return v.trim() ? "" : "Tell us a little about what you need."; }]
  ];
  function check(r) {
    var input = document.getElementById(r[0]), msg = r[2](input.value);
    document.getElementById(r[1]).textContent = msg;
    input.closest(".field").classList.toggle("bad", !!msg);
    input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (msg) input.setAttribute("aria-describedby", r[1]); else input.removeAttribute("aria-describedby");
    return !msg;
  }
  if (form) rules.forEach(function (r) {
    var input = document.getElementById(r[0]);
    input.addEventListener("input", function () { if (input.closest(".field").classList.contains("bad")) check(r); });
    input.addEventListener("change", function () { if (input.closest(".field").classList.contains("bad")) check(r); });
  });
  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault();
    var firstBad = null;
    rules.forEach(function (r) { if (!check(r) && !firstBad) firstBad = document.getElementById(r[0]); });
    if (firstBad) { firstBad.focus(); return; }
    var v = function (id) { return document.getElementById(id).value.trim(); };
    var text = "Hi Aura Studio,\n\nName: " + v("f-name") + "\nPhone: " + v("f-phone") +
      (v("f-email") ? "\nEmail: " + v("f-email") : "") + "\nService: " + v("f-service") + "\n\n" + v("f-msg");
    var link = wa(text);
    var w = window.open(link, "_blank");
    if (w) { try { w.opener = null; } catch (err) { /* ignore */ } }
    var status = $("#form-status");
    status.innerHTML = 'WhatsApp should now be open with your message. If it didn\'t open, <a href="' + esc(link) + '" target="_blank" rel="noopener">tap here to send it</a>.';
    if (!w) window.location.href = link;
  });

  /* Paint icons inside the sections built above */
  paintIcons(document);

  /* Reveal sections once as they reach the screen */
  if ("IntersectionObserver" in window) {
    var targets = $$(".sec > .wrap, .sec > .cats-scroll, .cta-inner");
    targets.forEach(function (t) { t.classList.add("rv"); });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("seen"); io.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    targets.forEach(function (t) { io.observe(t); });
  }
})();
