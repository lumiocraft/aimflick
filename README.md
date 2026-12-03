<h1 align="center">Aimflick</h1>

<p align="center">
  <a href="https://github.com/lumiocraft/aimflick/actions/workflows/ci.yml"><img src="https://github.com/lumiocraft/aimflick/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/lumiocraft/aimflick?color=555555" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/dependencies-none-2ea44f" alt="No dependencies">
</p>

<p align="center"><img src="assets/menu.png" alt="Aimflick menu with the three modes" width="720"></p>

**A 30-second warm-up before you game: hit targets, track a moving one, test your reaction. One folder, no install, no account, nothing leaves your device.**

Aimflick is three short aim and reaction games in one web page. Open `index.html` and play. Your personal bests are saved in your own browser only.

## Start here

1. Download `aimflick-1.0.1-offline.zip` from the [latest release](https://github.com/lumiocraft/aimflick/releases/latest) and unzip it.

2. Open `index.html` in a browser. There is no build step and no server.

3. Move the mouse and click. Everything runs on your machine; nothing is uploaded.

## The three modes

| Mode | What you do | Score |
|---|---|---|
| **Flick** (30 s) | A target appears. Click it. A new one appears somewhere else. | 100 points per hit plus up to 100 for speed. Shows accuracy, average, median and fastest time. |
| **Track** (20 s) | A target drifts around and changes direction. Keep your cursor on it. | Share of the time you stayed on target, out of 1000. |
| **Reaction** (5 rounds) | The screen waits a random 1.2 to 4 seconds, then turns green. Click at once. Clicking early counts as a miss. | Average and fastest time. |

<p align="center">
  <img src="assets/flick-play.png" alt="Flick mode in play" width="48%">
  <img src="assets/flick-result.png" alt="Flick result screen" width="48%">
  <img src="assets/track-play.png" alt="Track mode in play" width="48%">
  <img src="assets/reaction-go.png" alt="Reaction mode, green screen" width="48%">
</p>

These screenshots are taken from the repo's automated browser test (headless Chrome, with a script doing the clicking). The numbers in them are the script's, not a person's.

## Play it

1. Download this repo (green **Code** button, then **Download ZIP**) and unzip it.
2. Double-click `index.html`. It works from a plain file, no web server needed.

Or serve the folder with any static host. Nothing is built and nothing is installed.

## Honest limits

- It is a warm-up toy, not a measuring instrument. Your times include your screen, your mouse and your browser, and a browser clock can be off by a few milliseconds. The rank names ("Lightning", "Sharp") are for fun and are not a standard.
- Tested in headless Chrome (desktop size) by the automated test below. I have not tested other browsers or phones by hand. Touch is wired up through pointer events but is not tested on a real device.
- The tracker only checks the cursor position, so on touch screens you have to keep your finger down and moving.
- Your best scores live in your browser's local storage. Clearing site data, using private mode, or another browser means they are gone. There are no leaderboards and no online features.

## Look

Warm charcoal with one green accent, solid fills only. Green is the signal for "go" and "on target", which is what the Reaction and Track modes ask you to react to. No gradients or glows.

## Privacy

No network requests, no analytics, no cookies, no accounts. The only thing stored is your best scores, in your browser's local storage under `aimflick-bests-v1`. **Clear saved scores** on the menu deletes them. The game never reads your files, camera, microphone or location.

## How it was built and tested

- `src/game.js`: all the rules (target placement, scoring, tracker physics, reaction timing, personal bests) as plain functions with no page code. 14 unit tests in `test/game.test.js` run with `npm test` (Node 18 or newer, no packages).
- `test/e2e.mjs`: opens the real page in headless Chrome over the DevTools protocol, plays every mode with real mouse events (hits, a miss, tracking, an early click and green-screen clicks), checks the result screens and the saved score, and fails on any page error. It needs Chrome and no npm packages.
- Both run on every push in CI, and the screenshots are kept as a CI artifact.
- Dev option: `index.html?seconds=5` shortens Flick and Track (3 to 120 seconds). The tests use it.

## Why another aim trainer?

Aim trainers already exist: Aim Lab and KovaaK's are full desktop programs, and sites like Human Benchmark and aimtrainer.io are online. Aimflick is not trying to beat them at depth. It is for the quick case: no download, no sign-up, no ads, three short games, and a folder you can read in ten minutes. If you want routines, 3D scenarios or stats over months, use one of those.

## License

MIT, see [LICENSE](LICENSE). All code and art in this repo are original.

---

Made by Lumiocraft - https://github.com/lumiocraft
