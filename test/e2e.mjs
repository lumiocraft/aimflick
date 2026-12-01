// Drives the real page in headless Chrome over the DevTools protocol. No dependencies.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert";

const chrome = process.env.CHROME || "google-chrome";
const outDir = process.env.SHOTS || "";
if (outDir) mkdirSync(outDir, { recursive: true });
const url = "file://" + resolve("index.html") + "?seconds=4";
const port = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "af-"))}`, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome did not start");
}

const ws = new WebSocket(await connect());
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description || ""));
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push("console.error");
};
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.result.value;
const shot = async (name) => { if (!outDir) return; const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outDir, name), Buffer.from(r.result.data, "base64")); };
const click = async (x, y) => { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); };
const move = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });

await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url }); await sleep(800);
await ev("localStorage.clear()");
await send("Page.reload"); await sleep(800);

const tests = [];
const t = async (name, fn) => { try { await fn(); tests.push("ok   " + name); } catch (e) { tests.push("FAIL " + name + ": " + e.message); process.exitCode = 1; } };

await t("menu shows three modes", async () => {
  assert.strictEqual(await ev('document.querySelectorAll(".mode").length'), 3);
  await shot("menu.png");
});

await t("flick: hit targets, one miss, result screen, best saved", async () => {
  await ev('document.querySelector("[data-mode=flick]").click()');
  await sleep(3300);
  assert.strictEqual(await ev("__aimflick().screen"), "play");
  await shot("flick-play.png");
  for (let i = 0; i < 4; i++) {
    const tg = await ev("(() => { const r = __aimflick().run.target; return {x: r.x, y: r.y}; })()");
    await click(tg.x, tg.y); await sleep(120);
  }
  const tg = await ev("(() => { const r = __aimflick().run.target; return {x: r.x, y: r.y}; })()");
  await click(Math.max(5, tg.x < 640 ? tg.x + 400 : tg.x - 400), tg.y < 360 ? 650 : 60);
  assert.strictEqual(await ev("__aimflick().run.times.length"), 4);
  assert.strictEqual(await ev("__aimflick().run.misses"), 1);
  await sleep(4200);
  assert.strictEqual(await ev("__aimflick().screen"), "result");
  assert.strictEqual(await ev('document.getElementById("r-new").classList.contains("hidden")'), false);
  await shot("flick-result.png");
  assert.ok((await ev("localStorage.getItem('lumio-aimflick-bests-v1')")).includes('"flick"'));
});

await t("track: cursor on target scores time", async () => {
  await ev('document.getElementById("back").click()');
  await ev('document.querySelector("[data-mode=track]").click()');
  await sleep(3300);
  const until = Date.now() + 4200;
  while (Date.now() < until) {
    const k = await ev("(() => { const r = __aimflick().run; return r && r.tracker ? {x: r.tracker.x, y: r.tracker.y} : null; })()");
    if (!k) break;
    await move(k.x, k.y); await sleep(30);
    if (Date.now() - (until - 2000) > 0 && Date.now() - (until - 1990) < 60) await shot("track-play.png");
  }
  await sleep(500);
  assert.strictEqual(await ev("__aimflick().screen"), "result");
  const share = await ev("window.__lastResult.sum.share");
  assert.ok(share > 0.5, "share " + share);
  await shot("track-result.png");
});

await t("reaction: early click is flagged, then a real reaction is timed", async () => {
  await ev('document.getElementById("back").click()');
  await ev('document.querySelector("[data-mode=reaction]").click()');
  await sleep(3300);
  await click(300, 300);
  assert.strictEqual(await ev("__aimflick().run.rounds[0].early"), true);
  await shot("reaction-early.png");
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < 80 && (await ev("__aimflick().run.phase")) !== "go"; i++) await sleep(100);
    assert.strictEqual(await ev("__aimflick().run.phase"), "go");
    if (round === 0) await shot("reaction-go.png");
    await click(300, 300); await sleep(1000);
  }
  await sleep(1500);
  assert.strictEqual(await ev("__aimflick().screen"), "result");
  const s = await ev("window.__lastResult.sum");
  assert.strictEqual(s.early, 1);
  assert.ok(s.avgMs > 0 && s.avgMs < 600, "avg " + s.avgMs);
});

await t("escape leaves a run; no page errors", async () => {
  await ev('document.getElementById("back").click()');
  await ev('document.querySelector("[data-mode=flick]").click()');
  await sleep(500);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(200);
  assert.strictEqual(await ev("__aimflick().screen"), "menu");
  assert.deepStrictEqual(errors, []);
});

console.log(tests.join("\n"));
ws.close(); proc.kill();
process.exit(process.exitCode || 0);
