/* Nezha Builds: a kid-friendly picture book for the Nezha Inventor's Kit builds. */
(function () {
  "use strict";

  const app = document.getElementById("app");
  const PROGRESS_KEY = "nezha-progress";
  const FILTER_KEY = "nezha-filter";
  const OFFLINE_KEY = "nezha-offline";

  const FILTERS = [
    { id: "all", label: "All", icon: "🧱" },
    { id: "easy", label: "Easy", icon: "⭐" },
    { id: "vehicles", label: "Vehicles", icon: "🚗" },
    { id: "creatures", label: "Creatures", icon: "🦀" },
    { id: "lights", label: "Lights", icon: "💡" },
    { id: "music", label: "Music", icon: "🎵" },
    { id: "home", label: "Home", icon: "🏠" },
    { id: "built", label: "Built", icon: "🏆" },
  ];

  let data = null;
  let byId = {};
  let current = null; // { build, pages, index }
  let wakeLock = null;

  // ---------- storage ----------
  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }
  const progress = () => readJSON(PROGRESS_KEY, {});
  function saveProgress(id, patch) {
    const all = progress();
    all[id] = Object.assign({}, all[id], patch, { at: Date.now() });
    writeJSON(PROGRESS_KEY, all);
  }

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const src = (name) => (!name ? "" : /^https?:/.test(name) ? name : data.imageBase + name);
  const stars = (n) => "★".repeat(n) + '<span class="dim">' + "★".repeat(3 - n) + "</span>";
  const levelName = (n) => ["", "Easy", "Medium", "Tricky"][n];

  function pagesFor(b) {
    const pages = [];
    if (b.parts || b.materials.length) pages.push({ kind: "parts" });
    b.steps.forEach((img, i) => pages.push({ kind: "step", img, n: i + 1 }));
    if (b.wiring) pages.push({ kind: "wiring", img: b.wiring });
    if (b.code || b.makecode) pages.push({ kind: "code", img: b.code });
    pages.push({ kind: "done" });
    return pages;
  }

  function imagesFor(b) {
    return [b.cover, b.parts, ...b.steps, b.wiring, b.code, b.result].filter(Boolean).map(src);
  }

  // ---------- routing ----------
  function go(hash, replace) {
    if (replace) location.replace(hash); else location.hash = hash;
  }

  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    releaseWakeLock();
    if (parts[0] === "b" && byId[parts[1]]) {
      const b = byId[parts[1]];
      if (parts[2]) return showPage(b, Math.max(1, parseInt(parts[2], 10) || 1));
      return showStart(b);
    }
    showHome();
  }

  // ---------- home ----------
  function showHome() {
    current = null;
    document.title = "Nezha Builds";
    const filter = localStorage.getItem(FILTER_KEY) || "all";
    const prog = progress();
    const list = data.builds.filter((b) => {
      if (filter === "all") return true;
      if (filter === "easy") return b.level === 1 && b.steps.length > 0;
      if (filter === "built") return prog[b.id] && prog[b.id].done;
      return b.tags.indexOf(filter) >= 0;
    });

    const recent = Object.keys(prog)
      .filter((id) => byId[id] && !prog[id].done && prog[id].page > 0)
      .sort((a, z) => prog[z].at - prog[a].at)[0];

    app.className = "home";
    app.innerHTML = `
      <header class="top">
        <h1><span class="logo" aria-hidden="true">🧱</span> What shall we build?</h1>
      </header>
      ${recent ? continueCard(byId[recent], prog[recent]) : ""}
      <nav class="chips" aria-label="Filter builds">
        ${FILTERS.map((f) => `<button class="chip${f.id === filter ? " on" : ""}" data-filter="${f.id}"
          aria-pressed="${f.id === filter}"><span aria-hidden="true">${f.icon}</span> ${f.label}</button>`).join("")}
      </nav>
      <section class="grid">
        ${list.length ? list.map((b) => card(b, prog[b.id])).join("")
          : `<p class="empty">Nothing here yet. Pick another button above!</p>`}
      </section>
      <footer class="credit">
        Build pictures from the <a href="${esc(data.source)}" target="_blank" rel="noopener">Elecfreaks wiki</a>.
      </footer>`;

    app.querySelectorAll("[data-filter]").forEach((el) => el.addEventListener("click", () => {
      localStorage.setItem(FILTER_KEY, el.dataset.filter);
      showHome();
    }));
    window.scrollTo(0, readJSON("nezha-scroll", 0));
  }

  function continueCard(b, p) {
    const pages = pagesFor(b);
    return `<a class="continue" href="#/b/${b.id}/${p.page}">
      <img src="${esc(src(b.cover))}" alt="" loading="lazy">
      <span><small>Keep building</small><strong>${esc(b.title)}</strong>
      <em>${pageLabel(pages[p.page - 1], pages)}</em></span>
      <span class="go" aria-hidden="true">▶</span></a>`;
  }

  function card(b, p) {
    let badge = "";
    if (p && p.done) badge = `<span class="badge done">🏆 Built!</span>`;
    else if (p && p.page) badge = `<span class="badge">▶ Keep going</span>`;
    const info = b.steps.length ? `🧱 ${b.steps.length} steps` : "🔌 Wires only";
    return `<a class="card" href="#/b/${b.id}" aria-label="${esc(b.title)}, ${levelName(b.level)}">
      <span class="pic"><img src="${esc(src(b.cover))}" alt="" loading="lazy"></span>
      <span class="num">${b.number}</span>${badge}
      <span class="title">${esc(b.title)}</span>
      <span class="meta"><span class="stars" title="${levelName(b.level)}">${stars(b.level)}</span>${info}</span>
    </a>`;
  }

  // ---------- build start ----------
  function showStart(b) {
    current = null;
    document.title = b.title + " · Nezha Builds";
    const p = progress()[b.id] || {};
    const pages = pagesFor(b);
    const resume = p.page && !p.done && p.page > 1;
    app.className = "start";
    app.innerHTML = `
      <header class="bar">
        <a class="round" href="#/" aria-label="All builds">🏠</a>
        <h1>${esc(b.title)}</h1>
        <span class="offline" id="offline"></span>
      </header>
      <div class="start-body">
        <div class="hero"><img src="${esc(src(b.cover))}" alt="The finished ${esc(b.title)}"></div>
        <div class="about">
          <p class="lvl"><span class="stars">${stars(b.level)}</span> ${levelName(b.level)}
            ${b.steps.length ? `· ${b.steps.length} steps` : "· wires only"}</p>
          ${b.intro ? `<p class="intro">${esc(b.intro)}</p>` : ""}
          ${resume ? `<a class="big go" href="#/b/${b.id}/${p.page}">▶ Keep going <small>${pageLabel(pages[p.page - 1], pages)}</small></a>
                      <a class="big ghost" href="#/b/${b.id}/1">Start again</a>`
                   : `<a class="big go" href="#/b/${b.id}/1">Let's build! ▶</a>`}
          ${p.done ? `<p class="built">🏆 You built this one before!</p>` : ""}
        </div>
      </div>`;
    saveForOffline(b);
  }

  // ---------- step pages ----------
  function pageLabel(page, pages) {
    if (!page) return "";
    const total = pages.filter((x) => x.kind === "step").length;
    switch (page.kind) {
      case "parts": return "Get your parts";
      case "step": return `Step ${page.n} of ${total}`;
      case "wiring": return "Plug in the wires";
      case "code": return "Code it";
      default: return "Finished!";
    }
  }

  function showPage(b, n) {
    const pages = pagesFor(b);
    n = Math.min(n, pages.length);
    const prev = current && current.build === b ? current.index : 0;
    current = { build: b, pages, index: n };
    const page = pages[n - 1];
    const p = progress()[b.id] || {};
    saveProgress(b.id, { page: n, done: p.done || page.kind === "done" });
    document.title = `${pageLabel(page, pages)} · ${b.title}`;
    requestWakeLock();

    app.className = "steps";
    app.innerHTML = `
      <header class="bar">
        <a class="round" href="#/b/${b.id}" aria-label="Back to ${esc(b.title)}">✕</a>
        <div class="where">
          <strong>${esc(b.title)}</strong>
          <div class="track" role="progressbar" aria-valuemin="1" aria-valuemax="${pages.length}" aria-valuenow="${n}">
            <div style="width:${(n / pages.length) * 100}%"></div></div>
        </div>
        <span class="offline" id="offline"></span>
      </header>
      <section class="stage ${n > prev ? "from-right" : n < prev ? "from-left" : ""}" id="stage">
        ${pageBody(b, page)}
      </section>
      <footer class="nav">
        <button class="arrow back" id="back" ${n === 1 ? "disabled" : ""} aria-label="Back">◀</button>
        <span class="label">${pageLabel(page, pages)}</span>
        ${page.kind === "done"
          ? `<span class="arrow spacer" aria-hidden="true"></span>`
          : `<button class="arrow next" id="next" aria-label="Next">▶</button>`}
      </footer>`;

    const back = document.getElementById("back");
    const next = document.getElementById("next");
    back.addEventListener("click", () => step(-1));
    if (next) next.addEventListener("click", () => step(1));
    wireStage();
    preload(pages.slice(n, n + 3));
    if (page.kind === "done") confetti();
    saveForOffline(b);
  }

  function pageBody(b, page) {
    switch (page.kind) {
      case "parts":
        return `<h2>Get these parts ready</h2>
          ${b.parts ? picture(b.parts, "Parts you need") : ""}
          ${b.materials.length ? `<ul class="materials">${b.materials.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}`;
      case "step":
        return picture(page.img, "Build step " + page.n);
      case "wiring":
        return `<h2>Plug in the wires 🔌</h2>${picture(page.img, "Wiring diagram")}`;
      case "code":
        return `<h2>Now let's code it! 💻</h2>
          ${page.img ? picture(page.img, "The program") : ""}
          ${b.makecode ? `<a class="big go" href="${esc(b.makecode)}" target="_blank" rel="noopener">Open in MakeCode</a>` : ""}`;
      default:
        return `<div class="finish">
          <div class="cheer">🎉</div>
          <h2>You built the ${esc(b.title)}!</h2>
          ${b.result ? `<img class="result" src="${esc(src(b.result))}" alt="The ${esc(b.title)} in action">` : ""}
          <a class="watch" href="${esc(b.wiki)}" target="_blank" rel="noopener">🎬 See it move on the wiki</a>
          <div class="finish-actions">
            ${b.makecode ? `<a class="big ghost" href="${esc(b.makecode)}" target="_blank" rel="noopener">💻 Open the code</a>` : ""}
            <a class="big go" href="#/">Build something else 🧱</a>
          </div>
        </div>`;
    }
  }

  function picture(name, alt) {
    return `<figure class="pic-wrap"><img class="shot" src="${esc(src(name))}" alt="${esc(alt)}" draggable="false">
      <button class="zoom" aria-label="Zoom picture">🔍</button>
      <p class="oops" hidden>This picture needs the internet the first time.<br><button class="retry">Try again</button></p>
    </figure>`;
  }

  function step(delta) {
    if (!current) return;
    const n = current.index + delta;
    if (n < 1 || n > current.pages.length) return;
    go(`#/b/${current.build.id}/${n}`, true);
  }

  function wireStage() {
    const stage = document.getElementById("stage");
    stage.querySelectorAll("img.shot, img.result").forEach((img) => {
      const wrap = img.closest(".pic-wrap");
      img.addEventListener("error", () => {
        if (!wrap) return;
        wrap.classList.add("broken");
        wrap.querySelector(".oops").hidden = false;
      });
      if (wrap) {
        wrap.querySelector(".retry").addEventListener("click", () => {
          wrap.classList.remove("broken");
          wrap.querySelector(".oops").hidden = true;
          img.src = img.src.split("#")[0] + "#" + Date.now();
        });
        const toggle = () => stage.classList.toggle("zoomed");
        wrap.querySelector(".zoom").addEventListener("click", toggle);
        img.addEventListener("dblclick", toggle);
      }
    });

    // Swipe left / right to turn the page.
    let x0 = null, y0 = 0, t0 = 0;
    stage.addEventListener("pointerdown", (e) => { x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); });
    stage.addEventListener("pointerup", (e) => {
      if (x0 === null || stage.classList.contains("zoomed")) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - t0 < 800) step(dx < 0 ? 1 : -1);
    });
    stage.addEventListener("pointercancel", () => { x0 = null; });
  }

  function preload(pages) {
    pages.forEach((p) => { if (p.img) new Image().src = src(p.img); });
  }

  // ---------- offline ----------
  const saving = {};
  function saveForOffline(b) {
    const el = () => document.getElementById("offline");
    const ready = readJSON(OFFLINE_KEY, {});
    const show = (html, cls) => { const e = el(); if (e) { e.innerHTML = html; e.className = "offline " + (cls || ""); } };
    if (ready[b.id]) return show("✓ Offline", "ok");
    if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) return;
    if (saving[b.id]) return show(`📥 ${saving[b.id].done}/${saving[b.id].total}`);
    const urls = imagesFor(b);
    const job = (saving[b.id] = { done: 0, total: urls.length, failed: 0 });
    show(`📥 0/${job.total}`);
    let i = 0;
    const worker = () => {
      if (i >= urls.length) return Promise.resolve();
      const url = urls[i++];
      return fetch(url)
        .then((r) => { if (!r.ok) job.failed++; })
        .catch(() => { job.failed++; })
        .then(() => { job.done++; if (current ? current.build === b : true) show(`📥 ${job.done}/${job.total}`); })
        .then(worker);
    };
    Promise.all([worker(), worker(), worker(), worker()]).then(() => {
      delete saving[b.id];
      if (!job.failed) {
        const r = readJSON(OFFLINE_KEY, {});
        r[b.id] = Date.now();
        writeJSON(OFFLINE_KEY, r);
        show("✓ Offline", "ok");
      } else show("", "");
    });
  }

  // ---------- extras ----------
  function confetti() {
    const box = document.createElement("div");
    box.className = "confetti";
    const colors = ["#ff5a5f", "#ffcc33", "#3ec1d3", "#7bd389", "#9b6bff", "#ff9f43"];
    for (let i = 0; i < 80; i++) {
      const s = document.createElement("i");
      s.style.left = Math.random() * 100 + "%";
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = Math.random() * 0.8 + "s";
      s.style.animationDuration = 2 + Math.random() * 1.5 + "s";
      s.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4500);
  }

  async function requestWakeLock() {
    try {
      if ("wakeLock" in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; });
      }
    } catch (e) { /* not allowed, fine */ }
  }
  function releaseWakeLock() {
    if (wakeLock && !(location.hash.split("/").length > 3)) { wakeLock.release(); wakeLock = null; }
  }

  document.addEventListener("keydown", (e) => {
    if (!current) return;
    if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); step(1); }
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "Escape") go(`#/b/${current.build.id}`);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && current) requestWakeLock();
  });
  window.addEventListener("scroll", () => {
    if (app.className === "home") writeJSON("nezha-scroll", window.scrollY);
  }, { passive: true });

  // ---------- start ----------
  window.addEventListener("hashchange", route);
  fetch("data/builds.json")
    .then((r) => r.json())
    .then((json) => {
      data = json;
      data.builds.forEach((b) => { byId[b.id] = b; });
      route();
    })
    .catch(() => {
      app.innerHTML = `<p class="loading">Could not load the builds. Check the internet and try again.</p>`;
    });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
