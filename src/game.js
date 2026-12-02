/* Aimflick: game rules. Pure functions, no DOM, so they can be tested in Node.
   Works as a plain <script> (window.AimflickGame) and with require() in tests. */
(function (root) {
  "use strict";

  // Small seeded random generator (mulberry32) so runs can be replayed in tests.
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const MODES = {
    flick: { id: "flick", name: "Flick", seconds: 30, radius: 34, help: "Click each target as fast as you can." },
    track: { id: "track", name: "Track", seconds: 20, radius: 44, help: "Keep your cursor on the moving target." },
    reaction: { id: "reaction", name: "Reaction", rounds: 5, help: "Click the moment the screen turns green." },
  };

  // Next flick target: inside the arena, away from the edges, and not right on top of the last one.
  function nextTarget(rng, w, h, r, prev) {
    const pad = r + 12;
    const minDist = Math.min(w, h) * 0.22;
    for (let i = 0; i < 40; i++) {
      const x = pad + rng() * (w - 2 * pad);
      const y = pad + rng() * (h - 2 * pad);
      if (!prev || Math.hypot(x - prev.x, y - prev.y) >= minDist) return { x, y, r };
    }
    // Arena too small to satisfy the distance: take the far corner from the previous target.
    const x = prev && prev.x > w / 2 ? pad : w - pad;
    const y = prev && prev.y > h / 2 ? pad : h - pad;
    return { x, y, r };
  }

  function isHit(target, px, py) {
    return Math.hypot(px - target.x, py - target.y) <= target.r;
  }

  // Points for one flick hit: 100 plus a bonus that shrinks from +100 (instant) to 0 at 1 second.
  function flickPoints(reactionMs) {
    const bonus = Math.max(0, Math.round(100 * (1 - reactionMs / 1000)));
    return 100 + bonus;
  }

  function median(values) {
    if (!values.length) return 0;
    const s = values.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  // Summary of a flick run. times: reaction time in ms for each hit. misses: clicks that hit nothing.
  function summarizeFlick(times, misses, seconds) {
    const hits = times.length;
    const clicks = hits + misses;
    return {
      hits,
      misses,
      accuracy: clicks ? hits / clicks : 0,
      avgMs: hits ? Math.round(times.reduce((a, b) => a + b, 0) / hits) : 0,
      medianMs: Math.round(median(times)),
      bestMs: hits ? Math.round(Math.min.apply(null, times)) : 0,
      perSecond: seconds ? hits / seconds : 0,
      score: times.reduce((a, t) => a + flickPoints(t), 0),
    };
  }

  // Moving target for Track mode: it drifts, bounces off the walls and changes direction now and then.
  function newTracker(rng, w, h, r) {
    const a = rng() * Math.PI * 2;
    return { x: w / 2, y: h / 2, r, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, turnIn: 0.6 + rng() * 0.8 };
  }

  function stepTracker(s, dt, rng, w, h) {
    s.turnIn -= dt;
    if (s.turnIn <= 0) {
      const speed = 150 + rng() * 170;
      const a = rng() * Math.PI * 2;
      s.vx = Math.cos(a) * speed;
      s.vy = Math.sin(a) * speed;
      s.turnIn = 0.5 + rng() * 1.1;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const lo = s.r + 8;
    if (s.x < lo) { s.x = lo; s.vx = Math.abs(s.vx); }
    if (s.x > w - lo) { s.x = w - lo; s.vx = -Math.abs(s.vx); }
    if (s.y < lo) { s.y = lo; s.vy = Math.abs(s.vy); }
    if (s.y > h - lo) { s.y = h - lo; s.vy = -Math.abs(s.vy); }
    return s;
  }

  function summarizeTrack(onMs, totalMs) {
    const share = totalMs ? Math.min(1, onMs / totalMs) : 0;
    return { onSeconds: onMs / 1000, share, score: Math.round(share * 1000) };
  }

  // Reaction mode: wait between 1.2 and 4 seconds before the screen turns green.
  function reactionDelay(rng) {
    return Math.round(1200 + rng() * 2800);
  }

  function summarizeReaction(results) {
    const good = results.filter((r) => !r.early).map((r) => r.ms);
    return {
      rounds: results.length,
      early: results.filter((r) => r.early).length,
      avgMs: good.length ? Math.round(good.reduce((a, b) => a + b, 0) / good.length) : 0,
      bestMs: good.length ? Math.round(Math.min.apply(null, good)) : 0,
    };
  }

  // A plain-words label for an average flick time. These are for fun, not a benchmark.
  function flickRank(avgMs) {
    if (!avgMs) return "No hits";
    if (avgMs < 350) return "Lightning";
    if (avgMs < 450) return "Sharp";
    if (avgMs < 600) return "Warming up";
    return "Take your time";
  }

  // Personal bests. Lower is better for time, higher for the rest. Returns { bests, isNew }.
  function mergeBest(bests, mode, run) {
    const out = Object.assign({}, bests);
    const old = out[mode];
    let isNew = false;
    if (mode === "reaction") {
      if (run.bestMs && (!old || run.avgMs < old.avgMs)) { out[mode] = { avgMs: run.avgMs, bestMs: run.bestMs }; isNew = true; }
    } else if (!old || run.score > old.score) {
      out[mode] = { score: run.score, extra: mode === "flick" ? run.avgMs : Math.round(run.share * 100) };
      isNew = run.score > 0;
    }
    return { bests: out, isNew };
  }

  // Copies a saved value from an old storage key to a new one, once. It never
  // overwrites the new key and never removes the old one. Returns true if it copied.
  function migrateKey(storage, oldKey, newKey) {
    try {
      if (storage.getItem(newKey) !== null) return false;
      const v = storage.getItem(oldKey);
      if (v === null) return false;
      storage.setItem(newKey, v);
      return true;
    } catch (e) { return false; }
  }

  const api = {
    createRng, MODES, nextTarget, isHit, flickPoints, median, summarizeFlick,
    newTracker, stepTracker, summarizeTrack, reactionDelay, summarizeReaction, flickRank, mergeBest, migrateKey,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AimflickGame = api;
})(typeof window !== "undefined" ? window : globalThis);
