/* Aimflick: screen, input and drawing. The rules live in game.js. */
(function () {
  "use strict";
  var G = window.AimflickGame;
  var canvas = document.getElementById("arena");
  var ctx = canvas.getContext("2d");
  var $ = function (id) { return document.getElementById(id); };
  var menu = $("menu"), result = $("result");
  var KEY = "aimflick-bests-v1";
  G.migrateKey(window.localStorage, "lumio-aimflick-bests-v1", KEY); // saved bests from before the rename

  var W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // Saved bests (this browser only). Private mode or blocked storage just means nothing is saved.
  function loadBests() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function saveBests(b) { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) { /* ignore */ } }
  var bests = loadBests();

  function showBests() {
    var f = bests.flick, t = bests.track, r = bests.reaction;
    $("best-flick").textContent = f ? "Best " + f.score + " | avg " + f.extra + " ms" : "No score yet";
    $("best-track").textContent = t ? "Best " + t.score + " | " + t.extra + "% on target" : "No score yet";
    $("best-reaction").textContent = r ? "Best avg " + r.avgMs + " ms" : "No score yet";
  }

  // Dev option: index.html?seconds=5 shortens the timed modes (used by the browser test).
  var secs = parseInt(new URLSearchParams(location.search).get("seconds"), 10);
  if (secs >= 3 && secs <= 120) { G.MODES.flick.seconds = secs; G.MODES.track.seconds = secs; }
  window.__aimflick = function () { return { screen: state.screen, run: run }; };

  var seed = (Date.now() & 0xffffffff) >>> 0;
  var rng = G.createRng(seed);
  var state = { screen: "menu", mode: null };
  var run = null;
  var pointer = { x: -100, y: -100 };
  var raf = 0, flash = 0;

  function setScreen(s) {
    state.screen = s;
    menu.classList.toggle("hidden", s !== "menu");
    result.classList.toggle("hidden", s !== "result");
    canvas.style.cursor = s === "play" || s === "count" ? "crosshair" : "default";
  }

  function start(modeId) {
    state.mode = modeId;
    setScreen("count");
    run = { mode: modeId, countAt: performance.now(), t0: 0, times: [], misses: 0, target: null, spawnAt: 0, onMs: 0, tracker: null, last: 0, rounds: [], phase: "wait", waitUntil: 0, goAt: 0, w: W, h: H };
    if (modeId === "reaction") { run.phase = "count"; }
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function begin(now) {
    var m = G.MODES[run.mode];
    setScreen("play");
    run.t0 = now; run.last = now;
    if (run.mode === "flick") { run.target = G.nextTarget(rng, W, H, m.radius, null); run.spawnAt = now; }
    if (run.mode === "track") { run.tracker = G.newTracker(rng, W, H, m.radius); }
    if (run.mode === "reaction") { armReaction(now); }
  }

  function armReaction(now) {
    run.phase = "wait";
    run.waitUntil = now + G.reactionDelay(rng);
  }

  function finish() {
    var m = G.MODES[run.mode], sum, title, rows;
    if (run.mode === "flick") {
      sum = G.summarizeFlick(run.times, run.misses, m.seconds);
      title = G.flickRank(sum.avgMs);
      rows = [["Score", sum.score], ["Hits", sum.hits], ["Accuracy", Math.round(sum.accuracy * 100) + "%"], ["Average", sum.avgMs + " ms"], ["Median", sum.medianMs + " ms"], ["Fastest", sum.bestMs + " ms"], ["Hits per second", sum.perSecond.toFixed(2)], ["Misses", sum.misses]];
    } else if (run.mode === "track") {
      sum = G.summarizeTrack(run.onMs, m.seconds * 1000);
      title = Math.round(sum.share * 100) + "% on target";
      rows = [["Score", sum.score], ["Time on target", sum.onSeconds.toFixed(1) + " s"], ["Of", m.seconds + " s"]];
    } else {
      sum = G.summarizeReaction(run.rounds);
      title = sum.avgMs ? sum.avgMs + " ms average" : "Too early every time";
      rows = [["Average", sum.avgMs ? sum.avgMs + " ms" : "none"], ["Fastest", sum.bestMs ? sum.bestMs + " ms" : "none"], ["Early clicks", sum.early], ["Rounds", sum.rounds]];
    }
    var merged = G.mergeBest(bests, run.mode, sum);
    bests = merged.bests; saveBests(bests); showBests();
    $("r-title").textContent = m.name + ": " + title;
    $("r-new").classList.toggle("hidden", !merged.isNew);
    var box = $("r-stats"); box.textContent = "";
    rows.forEach(function (r) {
      var d = document.createElement("div"); d.className = "stat";
      var b = document.createElement("b"); b.textContent = String(r[1]);
      var s = document.createElement("span"); s.textContent = r[0];
      d.appendChild(b); d.appendChild(s); box.appendChild(d);
    });
    setScreen("result");
    window.__lastResult = { mode: run.mode, sum: sum };
    $("again").focus();
  }

  function press(x, y, now) {
    if (state.screen !== "play" || !run) return;
    if (run.mode === "flick") {
      if (G.isHit(run.target, x, y)) {
        run.times.push(now - run.spawnAt);
        flash = now;
        run.target = G.nextTarget(rng, W, H, run.target.r, run.target);
        run.spawnAt = now;
      } else { run.misses++; }
    } else if (run.mode === "reaction") {
      if (run.phase === "wait") {
        run.rounds.push({ ms: 0, early: true });
        run.phase = "early"; run.waitUntil = now + 900;
      } else if (run.phase === "go") {
        run.rounds.push({ ms: Math.round(now - run.goAt) });
        run.phase = "shown"; run.waitUntil = now + 900;
        run.lastMs = run.rounds[run.rounds.length - 1].ms;
      }
    }
  }

  function loop(now) {
    if (state.screen === "menu" || state.screen === "result") return;
    var m = G.MODES[run.mode];
    if (state.screen === "count") {
      var left = 3 - (now - run.countAt) / 1000;
      if (left <= 0) begin(now);
      draw(now, Math.ceil(Math.max(left, 0.01)));
    } else {
      var dt = Math.min(0.05, (now - run.last) / 1000); run.last = now;
      var elapsed = (now - run.t0) / 1000;
      if (run.mode === "track") {
        G.stepTracker(run.tracker, dt, rng, W, H);
        if (Math.hypot(pointer.x - run.tracker.x, pointer.y - run.tracker.y) <= run.tracker.r) run.onMs += dt * 1000;
      }
      if (run.mode === "reaction") {
        if (run.phase === "wait" && now >= run.waitUntil) { run.phase = "go"; run.goAt = now; }
        if ((run.phase === "early" || run.phase === "shown") && now >= run.waitUntil) {
          if (run.rounds.length >= m.rounds) { finish(); return; }
          armReaction(now);
        }
      } else if (elapsed >= m.seconds) { finish(); return; }
      draw(now, 0);
    }
    raf = requestAnimationFrame(loop);
  }

  function circle(x, y, r, fill) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
    ctx.restore();
  }

  function text(s, x, y, size, color, align) {
    ctx.font = "600 " + size + "px system-ui, Segoe UI, sans-serif";
    ctx.textAlign = align || "center"; ctx.fillStyle = color; ctx.fillText(s, x, y);
  }

  function draw(now, count) {
    ctx.fillStyle = "#1c1917"; ctx.fillRect(0, 0, W, H);
    if (state.screen === "count") { text(String(count), W / 2, H / 2 + 36, 110, "#f5f1ea"); text(G.MODES[run.mode].help, W / 2, H / 2 + 90, 18, "#a8a29e"); return; }
    var m = G.MODES[run.mode], el = (now - run.t0) / 1000;
    if (run.mode === "flick") {
      var t = run.target, age = Math.min(1, (now - run.spawnAt) / 1000);
      circle(t.x, t.y, t.r, "#6fae4f");
      circle(t.x, t.y, t.r * 0.62, "#f5f1ea");
      circle(t.x, t.y, t.r * 0.24, "#1c1917");
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - age)); ctx.stroke();
      hud("Time " + Math.max(0, Math.ceil(m.seconds - el)) + "s", run.times.length + " hits | " + run.misses + " misses");
    } else if (run.mode === "track") {
      var k = run.tracker, on = Math.hypot(pointer.x - k.x, pointer.y - k.y) <= k.r;
      circle(k.x, k.y, k.r, on ? "#6fae4f" : "#78716c");
      circle(k.x, k.y, k.r * 0.2, "#1c1917");
      hud("Time " + Math.max(0, Math.ceil(m.seconds - el)) + "s", Math.round(Math.min(1, run.onMs / Math.max(1, el * 1000)) * 100) + "% on target");
    } else {
      var go = run.phase === "go", early = run.phase === "early";
      ctx.fillStyle = go ? "#6fae4f" : early ? "#78716c" : "#44403c"; ctx.fillRect(0, 0, W, H);
      var msg = go ? "CLICK!" : early ? "Too early" : run.phase === "shown" ? run.lastMs + " ms" : "Wait for green...";
      text(msg, W / 2, H / 2 + 20, 72, go ? "#1c1917" : "#f5f1ea");
      hud("Round " + Math.min(run.rounds.length + (go || run.phase === "wait" ? 1 : 0), m.rounds) + " of " + m.rounds, "");
    }
  }

  function hud(left, right) {
    text(left, 24, 40, 22, "#f5f1ea", "left");
    text(right, W - 24, 40, 18, "#a8a29e", "right");
    text("Esc to quit", W / 2, H - 20, 13, "rgba(168,162,158,0.7)");
  }

  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener("pointermove", function (e) { var p = pos(e); pointer.x = p.x; pointer.y = p.y; });
  canvas.addEventListener("pointerdown", function (e) { var p = pos(e); pointer.x = p.x; pointer.y = p.y; press(p.x, p.y, performance.now()); e.preventDefault(); });
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && (state.screen === "play" || state.screen === "count")) { setScreen("menu"); cancelAnimationFrame(raf); backdrop(); }
  });
  Array.prototype.forEach.call(document.querySelectorAll(".mode"), function (b) {
    b.addEventListener("click", function () { start(b.getAttribute("data-mode")); });
  });
  $("again").addEventListener("click", function () { start(state.mode); });
  $("back").addEventListener("click", function () { setScreen("menu"); backdrop(); });
  $("reset").addEventListener("click", function () {
    if (window.confirm("Delete your saved Aimflick scores from this browser?")) { bests = {}; saveBests(bests); showBests(); }
  });

  showBests();
  // Menu backdrop: a flat dark fill.
  function backdrop() {
    ctx.fillStyle = "#1c1917"; ctx.fillRect(0, 0, W, H);
  }
  backdrop();
  window.addEventListener("resize", function () { if (state.screen === "menu") backdrop(); });
})();
