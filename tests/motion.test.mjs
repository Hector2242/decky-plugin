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

test('Blood is the released curtain of drips for every tier, and fits inside the display time', () => {
  // The user rejected a redesign of it on sight (2026-12-13): the drips stay as released.
  for (const ms of [3000, 3600, 5000, 8000, 12000, 30000]) {
    const css = M.revealCss('blood', ms);
    // The same motion as released; only a darker red is laid on top (the user's choice).
    const released = M.revealCss('blood', ms, true);
    assert.ok(css.full.startsWith(released.full));
    const paint = css.full.slice(released.full.length);
    // That paint is the released one with a darker red in place of #9f0000: no shading, highlights or streaks
    // (all rejected by the user on sight).
    const rules = (text) => [...text.matchAll(/(\.ac-reveal-fx i(?:::before)?) \{\s*background:([^}]*)\}/g)].map((m) => m[1] + m[2].replace(/\s+/g, ' '));
    const releasedPaint = rules(released.full).filter((rule) => !/nth-child/.test(rule));
    assert.equal(releasedPaint.length, 0, 'released rules carry more than a background, so they are compared below');
    for (const rule of rules(paint)) {
      assert.ok(released.full.replace(/\s+/g, ' ').includes(rule.split(' ').slice(2).join(' ').replaceAll('#780000', '#9f0000').trim()), rule);
    }
    assert.equal(rules(paint).length, 2);
    assert.doesNotMatch(paint, /animation|@keyframes|translate|opacity|var\(|nth-child/);
    assert.deepEqual({...css, full: released.full}, released);
    assert.match(css.full, /ac-blood-pour/);
    const end = Math.max(...animations(css.full).map(([, duration, delay]) => duration + delay));
    assert.ok(end <= ms - 300, `${ms}: ends at ${end}`);
  }
});

test('Spin winds up, lifts and settles flat', () => {
  const css = full('spin');
  assert.match(css, /@keyframes ac-face-in-180 \{ 0% \{ transform: perspective\(300px\) rotateY\(-180deg\) scale\(1\)/);
  assert.match(css, /100% \{ transform: perspective\(300px\) rotateY\(0deg\) scale\(1\); [^}]*\} \}/, 'the trophy ends untransformed');
  // The turning tile stays close to its seat: lifted further, it left its glow behind as an empty hoop.
  assert.ok(Math.max(...[...css.matchAll(/scale\(([\d.]+)\)/g)].map(([, size]) => Number(size))) <= 1.06);
});
