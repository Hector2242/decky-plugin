// Platinum celebration tests: node --test tests/ (compiles platinum.tsx and what it imports with the project's tsc).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-fx-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [join(root, 'src/platinum.tsx'), '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--jsx', 'react-jsx', '--strict', '--skipLibCheck']);
// motion.ts pulls in the pixel art helpers, which only need JSX to load.
mkdirSync(join(out, 'node_modules/react'), {recursive: true});
writeFileSync(join(out, 'node_modules/react/jsx-runtime.js'), 'exports.jsx = exports.jsxs = () => null; exports.Fragment = null;');
const load = createRequire(import.meta.url);
const {sheetSteps} = load(join(out, 'motion.js'));
const FX = load(join(out, 'platinum_fx.js'));
const PLATINUM = load(join(out, 'platinum.js'));

test('a sheet animation holds each frame for its own time, then rests on the empty frame', () => {
  const {keyframes, ms} = sheetSteps('x', 5, 4, {from: 5, durations: [40, 40, 20]}, 100);
  assert.equal(ms, 200);
  assert.equal(
    keyframes,
    '@keyframes x { 0% { translate: 0% -25%; } 20% { translate: -20% -25%; } 40% { translate: -40% -25%; } 50% { translate: 0 0; } 100% { translate: 0 0; } }',
  );
  assert.equal(sheetSteps('x', 5, 4, {from: 9, durations: [30]}).ms, 30);
});

test('the inlined sheet is the one exported from the Aseprite source', () => {
  const {frames, meta} = JSON.parse(readFileSync(join(root, 'art/platinum_fx.json'), 'utf8'));
  assert.equal(FX.FX_SHEET, `data:image/png;base64,${readFileSync(join(root, 'art/platinum_fx.png')).toString('base64')}`);
  const png = readFileSync(join(root, 'art/platinum_fx.png'));
  assert.equal(FX.FX_ROWS, Math.ceil(frames.length / FX.FX_COLUMNS));
  assert.equal(FX.FX_FRAME, frames[0].frame.w);
  // The sheet's size in its PNG header: whole frames, as the CSS assumes.
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [FX.FX_COLUMNS * FX.FX_FRAME, FX.FX_ROWS * FX.FX_FRAME]);
  assert.deepEqual(Object.keys(FX.FX_TAGS), meta.frameTags.map(({name}) => name));
  for (const {name, from, to} of meta.frameTags) {
    assert.equal(FX.FX_TAGS[name].from, from);
    assert.deepEqual([...FX.FX_TAGS[name].durations], frames.slice(from, to + 1).map(({duration}) => duration));
  }
  // Animations rest on frame 0, which no tag may use (art/check_fx.lua checks it is empty at export).
  assert.equal(meta.frameTags[0].from, 1);
});

test('the celebration runs forward and settles well before the toast leaves', () => {
  const {always, full, reduced} = PLATINUM.platinumCss();
  for (const css of [always, full, reduced]) {
    assert.doesNotMatch(css, /NaN|undefined|Infinity/);
    assert.equal(css.split('{').length, css.split('}').length);
  }
  const frames = [...full.matchAll(/@keyframes ([\w-]+) \{((?:[^{}]|\{[^{}]*\})*)\}/g)];
  assert.ok(frames.length > 10);
  for (const [, name, body] of frames) {
    const stops = [...body.matchAll(/([\d.]+)%\s*\{/g)].map(([, stop]) => Number(stop));
    assert.deepEqual(stops, [...new Set(stops)].sort((a, b) => a - b), name);
  }
  // The settled toast is read for at least 3 s of the shortest display time.
  assert.ok(PLATINUM.PLATINUM_SETTLED_MS + 3000 <= PLATINUM.PLATINUM_MIN_MS);
});

test('the cast chalice stays inside the card and never smaller than its seat', () => {
  for (const [iconSize, cardHeight] of [[48, 72], [36, 52], [24, 88], [80, 48]]) {
    const tokens = PLATINUM.platinumTokens({iconSize, homeX: 100, homeY: 4, cardHeight, textX: 70});
    const scale = Number(tokens['--ac-hero-scale']);
    const seat = (iconSize - 4) * 0.78;
    assert.ok(scale >= 1, `${iconSize} in ${cardHeight}`);
    // The drawing is 0.914 of its box; at least the seat's own size is kept.
    assert.ok(scale * seat * 0.914 <= Math.max(cardHeight - 10, seat * 0.914) + 0.5, `${iconSize} in ${cardHeight}`);
    for (const value of Object.values(tokens)) {
      assert.doesNotMatch(value, /NaN|undefined|Infinity/);
    }
  }
});

test('every light of the burst is drawn, and no element runs two animations on one compositor property', () => {
  const {always, full} = PLATINUM.platinumCss();
  // Animated but never given a size, they were invisible on the Deck.
  for (const light of ['charge', 'ember', 'halo', 'ring', 'gather', 'pressure', 'shell']) {
    assert.match(always, new RegExp(`\\.ac-plat-${light}[^{]*\\{[^}]*width:`), light);
  }
  // Chrome keeps both animations of such a pair on the main thread.
  const moved = (name) => {
    const body = full.match(new RegExp(`@keyframes ${name} \\{((?:[^{}]|\\{[^{}]*\\})*)\\}`))?.[1] ?? '';
    return new Set([...body.matchAll(/(opacity|transform|scale|translate|rotate|filter)\s*:/g)].map(([, property]) => property));
  };
  let pairs = 0;
  for (const [, selector, value] of full.matchAll(/([^{}]+)\{[^{}]*?animation:([^;]+);/g)) {
    const names = [...value.matchAll(/ac-[\w-]+/g)].map(([name]) => name);
    if (names.length > 1) pairs++;
    const seen = new Set();
    for (const name of names) {
      for (const property of moved(name)) {
        assert.ok(!seen.has(property), `${selector.trim()}: ${property} twice`);
        seen.add(property);
      }
    }
  }
  assert.ok(pairs >= 3);
});
