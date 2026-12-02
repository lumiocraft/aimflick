const test = require("node:test");
const assert = require("node:assert");
const G = require("../src/game.js");

test("rng is repeatable and in [0,1)", () => {
  const a = G.createRng(7), b = G.createRng(7);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.strictEqual(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test("targets stay inside the arena and away from the previous one", () => {
  const rng = G.createRng(1);
  let prev = null;
  for (let i = 0; i < 500; i++) {
    const t = G.nextTarget(rng, 1000, 600, 34, prev);
    assert.ok(t.x >= 34 && t.x <= 966 && t.y >= 34 && t.y <= 566);
    if (prev) assert.ok(Math.hypot(t.x - prev.x, t.y - prev.y) >= 600 * 0.22 - 1e-9);
    prev = t;
  }
});

test("tiny arena still returns a valid target", () => {
  const t = G.nextTarget(G.createRng(2), 120, 120, 34, { x: 60, y: 60, r: 34 });
  assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y));
});

test("hit test uses the circle edge", () => {
  const t = { x: 100, y: 100, r: 30 };
  assert.ok(G.isHit(t, 100, 130));
  assert.ok(!G.isHit(t, 100, 131));
});

test("points fall with slower reactions", () => {
  assert.strictEqual(G.flickPoints(0), 200);
  assert.strictEqual(G.flickPoints(500), 150);
  assert.strictEqual(G.flickPoints(1000), 100);
  assert.strictEqual(G.flickPoints(5000), 100);
});

test("median handles empty, odd and even lists", () => {
  assert.strictEqual(G.median([]), 0);
  assert.strictEqual(G.median([5, 1, 3]), 3);
  assert.strictEqual(G.median([4, 1, 3, 2]), 2.5);
});

test("flick summary: accuracy, average, per second", () => {
  const s = G.summarizeFlick([300, 400, 500], 1, 30);
  assert.strictEqual(s.hits, 3);
  assert.strictEqual(s.misses, 1);
  assert.strictEqual(s.accuracy, 0.75);
  assert.strictEqual(s.avgMs, 400);
  assert.strictEqual(s.medianMs, 400);
  assert.strictEqual(s.bestMs, 300);
  assert.strictEqual(s.perSecond, 0.1);
  assert.strictEqual(s.score, 170 + 160 + 150);
});

test("empty flick run does not divide by zero", () => {
  const s = G.summarizeFlick([], 0, 30);
  assert.deepStrictEqual([s.hits, s.accuracy, s.avgMs, s.score], [0, 0, 0, 0]);
});

test("tracker stays inside the arena for a long run", () => {
  const rng = G.createRng(3);
  const s = G.newTracker(rng, 800, 500, 44);
  for (let i = 0; i < 20000; i++) {
    G.stepTracker(s, 1 / 60, rng, 800, 500);
    assert.ok(s.x >= 44 && s.x <= 756 && s.y >= 44 && s.y <= 456, "out at step " + i);
  }
});

test("track summary caps at 100 percent", () => {
  assert.strictEqual(G.summarizeTrack(10000, 20000).share, 0.5);
  assert.strictEqual(G.summarizeTrack(25000, 20000).share, 1);
  assert.strictEqual(G.summarizeTrack(0, 0).score, 0);
});

test("reaction delay is between 1.2 and 4 seconds", () => {
  const rng = G.createRng(9);
  for (let i = 0; i < 300; i++) {
    const d = G.reactionDelay(rng);
    assert.ok(d >= 1200 && d <= 4000);
  }
});

test("reaction summary ignores early clicks in the average", () => {
  const s = G.summarizeReaction([{ ms: 300 }, { ms: 0, early: true }, { ms: 200 }]);
  assert.deepStrictEqual(s, { rounds: 3, early: 1, avgMs: 250, bestMs: 200 });
});

test("rank labels", () => {
  assert.strictEqual(G.flickRank(0), "No hits");
  assert.strictEqual(G.flickRank(300), "Lightning");
  assert.strictEqual(G.flickRank(700), "Take your time");
});

test("personal bests only change when beaten", () => {
  let r = G.mergeBest({}, "flick", { score: 3000, avgMs: 420 });
  assert.ok(r.isNew);
  r = G.mergeBest(r.bests, "flick", { score: 2000, avgMs: 500 });
  assert.ok(!r.isNew);
  assert.strictEqual(r.bests.flick.score, 3000);
  r = G.mergeBest(r.bests, "reaction", { avgMs: 280, bestMs: 240 });
  assert.ok(r.isNew);
  r = G.mergeBest(r.bests, "reaction", { avgMs: 300, bestMs: 200 });
  assert.ok(!r.isNew);
  r = G.mergeBest({}, "track", { score: 0, share: 0 });
  assert.ok(!r.isNew);
});

test("migrateKey copies the old key once and never overwrites or deletes", () => {
  const mk = (o) => ({ d: Object.assign({}, o), getItem(k) { return k in this.d ? this.d[k] : null; }, setItem(k, v) { this.d[k] = String(v); } });
  const a = mk({ old: "1" });
  assert.strictEqual(G.migrateKey(a, "old", "new"), true);
  assert.strictEqual(a.d.new, "1");
  assert.strictEqual(a.d.old, "1");
  const b = mk({ old: "1", new: "2" });
  assert.strictEqual(G.migrateKey(b, "old", "new"), false);
  assert.strictEqual(b.d.new, "2");
  const c = mk({});
  assert.strictEqual(G.migrateKey(c, "old", "new"), false);
  assert.ok(!("new" in c.d));
  assert.strictEqual(G.migrateKey(null, "old", "new"), false);
});
