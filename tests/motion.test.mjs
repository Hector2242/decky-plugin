// Trophy reveals end clean: node --test tests/ (compiles motion.ts with the project's tsc).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {test} from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-motion-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [join(root, 'src/motion.ts'), '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--jsx', 'react-jsx', '--strict', '--skipLibCheck', '--moduleResolution', 'node']);
// pixel_art.tsx draws its sprites as elements; the reveals only use its tables.
mkdirSync(join(out, 'node_modules/react'), {recursive: true});
writeFileSync(join(out, 'node_modules/react/jsx-runtime.js'), 'exports.jsx = exports.jsxs = () => null; exports.Fragment = null;');
const M = createRequire(import.meta.url)(join(out, 'motion.js'));
const full = (style) => M.revealCss(style, 5000).full;

test("Laser Blast's flash ends hidden instead of returning to the icon's corner", () => {
  const flash = full('bullets').match(/@keyframes ac-flash \{(.*)\}/s)[1];
  assert.match(flash.trim(), /100% \{ opacity: 0; \} *$/);
});

test('a reveal leaves no fill on the trophy once it is the side on show', () => {
  // A trophy left in a transformed layer is drawn resampled, a pixel soft.
  assert.match(full('spin'), /ac-face-in-\d+ [^;]* backwards;/);
  assert.match(full('bullets'), /ac-settle [^;]* backwards;/);
});

const STYLES = ['pop', 'slide', 'fade', 'bounce', 'unfold', 'drop', 'flip', 'retro', null];

test('every exit is over before Steam hides the window', () => {
  // Steam hides it 600 ms after the display time; the exit starts at that time.
  for (const style of STYLES) {
    const css = M.motionCss(style).full;
    const [, ms] = css.match(/\.ac-toast:not\(\.ac-preview\) \{[^}]*animation: [\w-]+ (\d+)ms[^}]*var\(--toast-duration, 6000ms\) forwards !important/);
    assert.ok(Number(ms) >= 300 && Number(ms) <= 460, `${style}: ${ms} ms`);
  }
});

test('an entrance leaves no fill on the content its exit animates', () => {
  // Two animations in effect on one property are both taken off the compositor.
  for (const style of ['unfold', 'retro']) {
    const css = M.motionCss(style).full;
    assert.doesNotMatch(css, /ac-(text-rise|retro-show)(?:\([^)]*\)|[^,;(])*\b(both|forwards)\b/, style);
  }
});

test('a folded loop repeats its frames and nothing else', () => {
  const stops = M.cycled([[0, 'opacity: 1;'], [50, 'opacity: 0;']]).split('\n');
  assert.equal(stops.length, 2 * M.LOOP_CYCLES);
  assert.equal(stops[0], '0% { opacity: 1; }');
  assert.equal(stops[1], `${50 / M.LOOP_CYCLES}% { opacity: 0; }`);
  assert.equal(stops.at(-1), `${100 - 50 / M.LOOP_CYCLES}% { opacity: 0; }`);
});

test('no entrance or exit travels further up or down than the window has room for', () => {
  // The toast window is 128px tall: a centred Slide used to move by the card's own height and was sliced.
  for (const style of STYLES) {
    const css = M.motionCss(style).full;
    assert.doesNotMatch(css, /var\(--ac-dy\) \* (115%|20px)/, String(style));
  }
  assert.match(M.motionCss('slide').full, /ac-in-slide \{\s*from \{ translate: calc\(var\(--ac-dx\) \* 115%\) calc\(var\(--ac-dy\) \* var\(--ac-fall\)\)/);
});

/** Every animation in a stylesheet as [name, duration, delay] (ms). */
const animations = (css) => [...css.matchAll(/animation:([^;]*);/g)].flatMap(([, list]) =>
  list.split(/,(?![^(]*\))/).map((item) => {
    const [duration, delay = 0] = [...item.matchAll(/(\d+)ms/g)].map(([, ms]) => Number(ms));
    return [item.trim().split(/\s+/)[0], duration, delay];
  }));

test('Laser Blast keeps transparent face art clear until the fireball peaks', () => {
  const css = full('bullets');
  const list = animations(css);
  const [, , firstShot] = list.find(([name]) => name === 'ac-laser-0');
  const [, fireFrameLength, fireStart] = list.find(([name]) => name === 'ac-fireball');
  const [, gateLength, gateStart] = list.find(([name]) => name === 'ac-unseen');
  const [, , faceGone] = list.find(([name]) => name === 'ac-gone');
  assert.match(css, /\.ac-trophy \{[^}]*ac-unseen 1ms \d+ms backwards,[^}]*ac-settle/s);
  assert.equal(firstShot, 1935);
  assert.equal(gateStart + gateLength, fireStart + fireFrameLength / 3);
  assert.equal(gateStart + gateLength, faceGone);
  assert.equal(M.revealSettledMs('bullets', 5000), 3065);
  const hoth = M.revealCss('bullets', 5000, false, {preserveHoth: true}).full;
  assert.doesNotMatch(hoth, /ac-unseen/);
  assert.equal(animations(hoth).find(([name]) => name === 'ac-laser-0')[2], 1830);
});

test('Pixel Eater centers its actual length and the jaws follow the stair edge', () => {
  const css = full('pixels');
  const [, length, start] = animations(css).find(([name]) => name === 'ac-eaten');
  assert.equal(length, 945);
  assert.equal(start, 2028);
  for (const size of [24, 40, 48, 80]) {
    for (const alien of css.matchAll(/@keyframes ac-alien-\d \{(.*?)100% \{ opacity: 0; \} \}/gs)) {
      const poses = [...alien[1].matchAll(/([\d.]+)% \{\s*opacity: 1;\s*translate: calc\(var\(--ac-icon-size\) \/ 8 \* ([\d.]+) - 5px\) calc\(var\(--ac-icon-size\) \/ 8 \* ([\d.]+) - 5px\);/g)];
      assert.ok(poses.length > 0);
      for (const [, percent, x, y] of poses) {
        const bite = Math.min(12, Math.round(Number(percent) * length / 7000));
        assert.equal(Number(x) * size / 8, (Math.floor(Number(y)) + bite - 7) * size / 8);
      }
    }
  }
});

test('Retro shows the semantic rows together with the established 33ms beats', () => {
  const css = M.motionCss('retro').full;
  assert.match(css, /\.ac-text > \.ac-eyebrow \{ animation: ac-retro-show 466ms/);
  assert.match(css, /\.ac-text > \.ac-title \{ animation: ac-retro-show 500ms/);
  assert.match(css, /\.ac-text > :is\(\.ac-desc, \.ac-progress\) \{ animation: ac-retro-show 533ms/);
  assert.match(css, /round\(nearest, var\(--ac-retro-w, 292\)/);
  assert.match(css, /round\(nearest, var\(--ac-retro-h, 87\)/);
  assert.doesNotMatch(css, /nth-child/);
  assert.equal(M.RETRO_PROGRESS_MS, 533);
  const hoth = M.motionCss('retro', undefined, {preserveHoth: true}).full;
  assert.match(hoth, /:nth-child\(3\) \{ animation: ac-retro-show 533ms/);
  assert.doesNotMatch(hoth, /round\(nearest/);
});

test('Blood keeps the released drips; outside platinum the trophy comes as soon as the art is covered', () => {
  // The user rejected a redesign of it on sight (2026-12-13): the drips stay as released. Their Phase 3.5 brief
  // (2026-12-18: "swap once the artwork is fully concealed ... remove unnecessary red hold") changed its timing
  // only, and only outside platinum, which keeps the released reveal whole.
  const columns = (text) => [...text.matchAll(/i:nth-child\((\d)\) \{\s*left: ([\d.-]+)%;\s*width: calc\(([\d.]+)% \+ 1px\)/g)].map((m) => m.slice(1).join(' '));
  const backgrounds = (text) => [...text.matchAll(/background:([^;}]*)/g)].map(([, value]) => value.replace(/\s+/g, ' ').trim());
  for (const ms of [3000, 3600, 5000, 8000, 12000, 30000]) {
    const css = M.revealCss('blood', ms);
    const released = M.revealCss('blood', ms, true);
    assert.deepEqual({...css, full: ''}, {...released, full: ''});
    // The same eight columns in the same places, on one keyframe set.
    assert.equal(columns(css.full).length, 8);
    assert.deepEqual(columns(css.full), columns(released.full));
    assert.equal([...css.full.matchAll(/@keyframes ac-blood-pour /g)].length, 1);
    // The released paint with a darker red in place of #9f0000: no shading, highlights or streaks (all rejected
    // by the user on sight).
    const releasedPaint = new Set(backgrounds(released.full));
    for (const paint of backgrounds(css.full)) {
      assert.ok(releasedPaint.has(paint.replaceAll('#780000', '#9f0000')), paint);
    }
    assert.doesNotMatch(css.full, /#9f0000/);
    // The trophy steps in as the red starts to clear; neither it nor the curtain is left filling at rest (a
    // filling animation keeps a compositor layer, and the trophy over it was drawn soft).
    const list = animations(css.full);
    const [, covered] = list.find(([name]) => name === 'ac-fade-in');
    const [, , clears] = list.find(([name]) => name === 'ac-fx-life');
    assert.equal(clears, covered);
    assert.match(css.full, /\.ac-trophy \{\s*animation: ac-fade-in \d+ms steps\(1, end\) backwards;/);
    assert.match(css.full, /ac-tidy 1ms \d+ms forwards/);
    // Every column's front has left the icon before the swap, and the whole thing fits the display time.
    const pours = list.filter(([name]) => name === 'ac-blood-pour');
    assert.equal(pours.length, 8);
    assert.ok(Math.min(...pours.map(([, , delay]) => delay)) >= 1100, `${ms}: waits until entrance settles`);
    assert.ok(Math.min(...pours.map(([, duration, delay]) => duration + delay)) < covered);
    assert.ok(Math.max(...pours.map(([, , delay]) => delay)) < covered);
    const end = Math.max(...list.map(([, duration, delay]) => duration + delay));
    assert.ok(end <= ms - 300 + 1, `${ms}: ends at ${end}`);
  }
});

test('Blood uses the visible icon height to determine when the curtain clears', () => {
  const sizes = [24, 40, 48, 80];
  const swaps = (ms, preserveHoth = false) => sizes.map((iconSize) => {
    const css = M.revealCss('blood', ms, false, {iconSize, preserveHoth}).full;
    const [, fade, covered] = animations(css).find(([name]) => name === 'ac-fx-life');
    assert.equal(M.revealSettledMs('blood', ms, false, {iconSize, preserveHoth}), covered + fade);
    return covered;
  });
  assert.deepEqual(swaps(6000), swaps(6000).sort((a, b) => a - b));
  assert.equal(new Set(swaps(6000)).size, sizes.length);
  assert.equal(new Set(swaps(3000, true)).size, 1);
  assert.equal(animations(M.revealCss('blood', 3000, false, {preserveHoth: true}).full).find(([name]) => name === 'ac-blood-pour')[2], 675);
});

test('A finished reveal leaves nothing filling under the icon (outside platinum)', () => {
  // Seen only in real playback (2026-12-18): Chrome keeps an element with a filling compositor animation as a
  // layer, the trophy over it gets a layer of its own and is drawn resampled at Steam's 1.5x UI scale.
  for (const style of ['spin', 'pixels', 'bullets', 'blood']) {
    const css = M.revealCss(style, 6000).full;
    assert.match(css, /@keyframes ac-tidy \{ to \{ visibility: hidden; \} \}/, style);
    assert.match(css, /ac-tidy 1ms \d+ms forwards/, style);
    const trophy = [...css.matchAll(/\.ac-reveal \.ac-trophy \{([^}]*)\}/g)].map(([, body]) => body).join(' ');
    assert.doesNotMatch(trophy, /\b(forwards|both)\b/, `${style}: the trophy keeps a fill`);
    assert.doesNotMatch(trophy, /backface-visibility|mask-image/, `${style}: the trophy keeps a layer or a mask at rest`);
  }
  // A platinum toast keeps the reveals it was signed off with.
  for (const style of ['spin', 'pixels', 'bullets', 'blood']) {
    assert.doesNotMatch(M.revealCss(style, 6000, true).full, /ac-tidy/, style);
  }
});

test('A card that has arrived is not held by its entrance, and no exit waits with a plain scale above 1', () => {
  // Real playback, 2026-12-18: a root exit with scale(1.03) waiting made Chrome draw the whole toast at 1.03 and
  // show it shrunk (soft type until the exit); a Slide or Pop card left filling was shown half a pixel off at 1x, an
  // Xbox One, Flip or Retro card in game (bottom anchor, half a pixel) resampled. Drop, Bounce and Fade measured clean.
  for (const style of ['slide', 'pop', 'unfold', 'flip', 'retro']) {
    const card = M.motionCss(style).full.match(new RegExp(`\\.ac-card \\{\\s*animation:([^;]*ac-in-${style} [^;]*);`));
    assert.ok(card, style);
    assert.doesNotMatch(card[1], /\b(forwards|both)\b/, style);
  }
  for (const style of ['pop', 'slide', 'fade', 'bounce', 'unfold', 'drop', 'flip', 'retro', false]) {
    const css = M.motionCss(style).full;
    for (const [, name] of css.matchAll(/animation: (ac-out[\w-]*) /g)) {
      const frames = css.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n      \\}`));
      if (!frames) continue;
      // A transform that Chrome cannot composite (with a clip-path) or cannot size up (after a perspective) is fine.
      if (/clip-path|perspective\(/.test(frames[1])) continue;
      for (const [, scale] of frames[1].matchAll(/scale\(([\d.]+)/g)) {
        assert.ok(Number(scale) <= 1, `${String(style)}: ${name} waits with scale(${scale})`);
      }
    }
  }
});

test('Spin winds up, lifts and settles flat', () => {
  const css = full('spin');
  assert.match(css, /@keyframes ac-face-in-180 \{ 0% \{ transform: perspective\(300px\) rotateY\(-180deg\) scale\(1\)/);
  assert.match(css, /100% \{ transform: perspective\(300px\) rotateY\(0deg\) scale\(1\); [^}]*\} \}/, 'the trophy ends untransformed');
  // The turning tile stays close to its seat: lifted further, it left its glow behind as an empty hoop.
  assert.ok(Math.max(...[...css.matchAll(/scale\(([\d.]+)\)/g)].map(([, size]) => Number(size))) <= 1.06);
});
