// What the toast shows for an unlock and for progress: node --test tests/ (compiles toast.tsx with the project's tsc).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-toast-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [join(root, 'src/toast.tsx'), '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--jsx', 'react-jsx', '--strict', '--skipLibCheck', '--moduleResolution', 'node']);
// Enough of React to build the element tree once, and the backend call.
for (const [file, source] of [
  ['react/index.js', 'const self = (value) => (typeof value === "function" ? value() : value); exports.useState = (value) => [self(value), () => {}]; exports.useMemo = (make) => make(); exports.useRef = (current) => ({current}); exports.useEffect = exports.useLayoutEffect = () => {}; exports.useCallback = (run) => run; exports.Fragment = "fragment";'],
  ['react/jsx-runtime.js', 'exports.jsx = exports.jsxs = (type, props) => ({type, props}); exports.Fragment = "fragment";'],
  ['@decky/api/index.js', 'exports.callable = () => async () => "";'],
]) {
  mkdirSync(join(out, 'node_modules', file, '..'), {recursive: true});
  writeFileSync(join(out, 'node_modules', file), source);
}
const require = createRequire(import.meta.url);
const {AchievementToast, endsReveal} = require(join(out, 'toast.js'));
const {sanitizeSettings} = require(join(out, 'settings.js'));

/** Every class name and text in the toast an achievement renders. */
function shown(achievement, settings = {}) {
  const classes = [];
  const texts = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node === 'string') return void texts.push(node);
    if (!node || typeof node !== 'object') return;
    if (typeof node.type === 'function') return walk(node.type(node.props));
    if (typeof node.props.className === 'string') classes.push(...node.props.className.split(' '));
    walk(node.props.children);
  };
  walk({type: AchievementToast, props: {
    achievement: {appId: 220, id: 'BUG_HUNT', name: 'Bug Hunt', description: 'Use the antlions to kill 50 enemies.', image: '', achieved: true, globalPercent: 31.9, ...achievement},
    settings: sanitizeSettings({trophyReveal: 'pixels', ...settings}),
    mode: 'live',
  }});
  return {classes, text: texts.join('|')};
}
const tierOf = (achievement, settings) =>
  shown(achievement, settings).classes.filter((name) => /^ac-(bronze|silver|gold|platinum|celebrate|reveal|pending)$/.test(name)).join(' ');

test('an unlock gets its tier, its trophy and the rarity pill', () => {
  const {classes, text} = shown({});
  assert.equal(tierOf({}), 'ac-reveal ac-silver');
  assert.ok(classes.includes('ac-pill') && classes.includes('ac-trophy'));
  assert.match(text, /Silver trophy/);
  assert.equal(tierOf({globalPercent: 9.6}), 'ac-reveal ac-gold');
  assert.equal(tierOf({globalPercent: 60}), 'ac-reveal ac-bronze');
  assert.equal(tierOf({globalPercent: 0}), '', 'unknown rarity is no tier');
  assert.equal(tierOf({completesGame: true}), 'ac-celebrate ac-platinum', 'the unlock that completes the game is platinum');
  assert.equal(tierOf({}, {rarityEffects: false}), '');
  assert.ok(shown({}, {rarityEffects: false}).classes.includes('ac-pct'), 'the share stays without tiers');
});

test('progress keeps its tier colours and is never given an unlock\'s trophy, reveal or celebration', () => {
  const TIERS = {0: '', 4.2: 'ac-gold', 31.9: 'ac-silver', 60: 'ac-bronze'};
  for (const progress of [undefined, {min: 0, current: 0, max: 0}, {min: 0, current: 25, max: 50}]) {
    for (const globalPercent of [0, 4.2, 31.9, 60]) {
      for (const rarityEffects of [true, false]) {
        const subject = {achieved: false, globalPercent, progress, completesGame: true};
        const {classes, text} = shown(subject, {rarityEffects});
        // completesGame is ignored: only an unlock can be platinum, so the tier is the rarity's.
        assert.equal(tierOf(subject, {rarityEffects}), rarityEffects ? TIERS[globalPercent] : '');
        assert.ok(!classes.includes('ac-trophy') && !classes.includes('ac-reveal-fx'));
        assert.equal(classes.includes('ac-pill'), globalPercent > 0, 'the share shows whenever Steam sends one');
        // Short enough to sit whole beside the widest rarity pill ("Achievement progress" was cut).
        assert.match(text, /(^|\|)Progress(\||$)/);
        // Steam sends no numbers for some achievements: the description shows instead of a bar.
        assert.equal(classes.includes('ac-progress'), progress?.max === 50);
      }
    }
  }
});

// The platinum trophy and its celebration are signed off (user, 2026-12-12, again 2026-12-13): nothing
// here may change without their word. When they ask for a change, update these fingerprints with it.
test('the platinum celebration is as signed off: its files, and the entrance and exit its toast keeps', () => {
  const md5 = (text) => require('node:crypto').createHash('md5').update(text).digest('hex');
  const {readFileSync} = require('node:fs');
  const files = {
    'src/platinum.tsx': 'fcead2afa45c',
    'src/platinum_fx.ts': '420b3f13eda0',
    'src/trophy_icon.tsx': '37a2c4dd2869',
  };
  for (const [file, print] of Object.entries(files)) {
    assert.equal(md5(readFileSync(join(root, file))).slice(0, 12), print, `${file} changed`);
  }
  // The released 1.2.0 motion, byte for byte (compared against HEAD's own motionCss when it was frozen).
  const {motionCss} = require(join(out, 'motion.js'));
  const {RELEASED_MOTION} = require(join(out, 'motion_released.js'));
  const released = ['pop', 'slide', 'fade', 'bounce', 'unfold', 'drop', 'flip', 'retro', null]
    .map((style) => JSON.stringify(motionCss(style, RELEASED_MOTION))).join('');
  assert.equal(md5(released), '11702f5aebbd63e03dcb0987b048304e');
  // A platinum toast that does not celebrate keeps the entrances and exits of 2026-12-16 (motion_platinum.ts, equal
  // to motion.ts when it was frozen), whatever the other tiers' motion becomes.
  const {PLATINUM_MOTION} = require(join(out, 'motion_platinum.js'));
  const frozen = ['pop', 'slide', 'fade', 'bounce', 'unfold', 'drop', 'flip', 'retro', null]
    .map((style) => JSON.stringify(motionCss(style, PLATINUM_MOTION))).join('');
  assert.equal(md5(frozen), 'a92019806b1044fc43599daef3dd0063');
  // A celebrating toast is built with the released set; every other tier with today's motion.
  const {buildToastCss} = require(join(out, 'toast.js'));
  const settings = sanitizeSettings({entranceStyle: 'pop', popupAnimation: true});
  assert.match(buildToastCss(settings, 'platinum', true), /ac-out-pop 220ms/);
  assert.match(buildToastCss(settings, 'platinum', false), /ac-out-pop 320ms/);
  assert.match(buildToastCss(settings, 'gold', false), /ac-out-pop 320ms/);
  // A platinum toast that does not celebrate keeps the Spin and Blood it was signed off with.
  const {revealCss} = require(join(out, 'motion.js'));
  const reveals = ['spin', 'blood', 'pixels', 'bullets', 'trophy', 'off']
    .flatMap((style) => [3000, 3600, 5000, 6000, 8000, 12000, 30000].map((ms) => revealCss(style, ms, true)));
  assert.equal(md5(JSON.stringify(reveals)), 'a7566c7dc396221ff81a8871cf0e3efa');
  assert.match(buildToastCss(sanitizeSettings({trophyReveal: 'blood'}), 'platinum', false), /ac-blood-pour/);
  assert.match(buildToastCss(sanitizeSettings({trophyReveal: 'blood'}), 'gold', false), /ac-blood-pour/, 'every tier has the released drips');
});

test('the trophy glow is on for the whole toast, reaches platinum, stays inside the window and can be turned off', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const css = (tier, tierGlow, more = {}) => buildToastCss(sanitizeSettings({tierGlow, ...more}), tier, false);
  const LEVELS = ['off', 'subtle', 'classic', 'brilliant'];
  // Platinum (user, 2026-12-13: "the trophy glow should apply to the platinum as well"): the setting adds the icon's
  // glow and nothing else. With the glow off the sheet is the one platinum always had (md5 of the default look).
  const md5 = (text) => require('node:crypto').createHash('md5').update(text).digest('hex');
  // Celebrating and not, as built before the glow reached platinum.
  const PLATINUM_SHEETS = ['960a94276e7fee6d62d7918a4d9bb2f5', 'd152859db08b70fb7897617fbc99ab4c'];
  assert.deepEqual([true, false].map((celebrate) => md5(buildToastCss(sanitizeSettings({tierGlow: 'off'}), 'platinum', celebrate))), PLATINUM_SHEETS);
  for (const celebrate of [true, false]) {
    const [off, subtle, classic, brilliant] = LEVELS.map((tierGlow) => buildToastCss(sanitizeSettings({tierGlow}), 'platinum', celebrate));
    const added = (sheet) => { const kept = off.split('\n').map((line) => line.trim()).filter(Boolean); let rest = sheet; for (const line of kept) { assert.ok(rest.includes(line), 'platinum lost: ' + line); } return sheet.length - off.length; };
    assert.ok(added(subtle) > 0 && added(classic) > added(subtle) && added(brilliant) > added(classic));
    assert.doesNotMatch(off + subtle, /ac-aura/);
    assert.match(classic, /\.ac-aura \{[^}]*box-shadow: 0 0 6px 1px rgb\(232 241 252/);
    // Its card glow and pulse are platinum's own at every level.
    const card = (sheet) => [...sheet.matchAll(/\.ac-platinum \.ac-card(?:::before)? \{[^}]*\}/g)].join('');
    assert.ok(card(off) && [subtle, classic, brilliant].every((sheet) => card(sheet) === card(off)));
  }
  for (const tier of ['bronze', 'silver', 'gold']) {
    assert.doesNotMatch(css(tier, 'off'), /ac-aura/);
    assert.doesNotMatch(css(tier, 'off').match(new RegExp(`\\.ac-${tier} \\.ac-card \\{[^}]*\\}`))?.[0] ?? '', /box-shadow/, 'off: the card keeps its own glow');
    for (const level of LEVELS.slice(1)) {
      // The toast window leaves 14px around the card: a wider shadow is cut off in a straight line.
      const rules = [...css(tier, level).matchAll(new RegExp(`\\.ac-${tier} \\.ac-card(?:::before)? \\{[^}]*\\}`, 'g'))].join('');
      for (const [, blur, spread] of rules.matchAll(/0 0 (\d+)px(?: (\d+)px)? rgb\(/g)) {
        assert.ok(Number(blur) + Number(spread ?? 0) <= 14, `${tier} ${level}: ${blur}px + ${spread ?? 0}px`);
      }
    }
  }
  // The aura element is only there for the tiers and levels that light it.
  const has = (achievement, settings) => shown(achievement, settings).classes.includes('ac-aura');
  assert.ok(has({}, {tierGlow: 'classic'}) && has({globalPercent: 4}, {tierGlow: 'brilliant'}));
  assert.ok(!has({}, {tierGlow: 'subtle'}) && !has({}, {tierGlow: 'off'}) && !has({globalPercent: 0}, {}));
  assert.ok(has({completesGame: true}, {tierGlow: 'brilliant'}) && !has({completesGame: true}, {tierGlow: 'off'}));
  const celebrating = shown({completesGame: true}, {tierGlow: 'classic'}).classes;
  assert.equal(celebrating.filter((name) => name === 'ac-aura').length, 1, 'on the platinum card only, not on the plain one over it');
  // Icon Light Trace off hides the light's layer on every tier but platinum, whose sheet does not change.
  const HIDE = '.ac-toast .ac-ring::before { display: none; }';
  for (const tier of ['none', 'bronze', 'silver', 'gold']) {
    assert.ok(css(tier, 'classic', {iconTrace: false}).includes(HIDE), tier);
    assert.ok(!css(tier, 'classic').includes(HIDE), tier);
  }
  for (const celebrate of [false, true]) {
    assert.equal(buildToastCss(sanitizeSettings({iconTrace: false}), 'platinum', celebrate), buildToastCss(sanitizeSettings({}), 'platinum', celebrate));
  }
  // The glow is there from the first frame to the last (user: "through out the whole time not just when the trophy is
  // revealed"): nothing fades it in, delays it or flashes it at the reveal.
  for (const tier of ['bronze', 'silver', 'gold', 'platinum']) {
    for (const level of ['classic', 'brilliant']) {
      const sheet = css(tier, level, {trophyReveal: 'spin', duration: 12000});
      assert.doesNotMatch(sheet, /ac-aura-bloom|ac-card-bloom|\.ac-aura \{[^}]*(animation|opacity)/, `${tier} ${level}`);
    }
  }
});

test('"revealed" is the trophy\'s own reveal ending, not a stale or bubbled animationend', () => {
  const animation = (playState, iterations = 1) => ({playState, effect: {getComputedTiming: () => ({iterations})}});
  const trophy = (...animations) => ({getAnimations: () => animations});
  const end = (target, extra = {}) => ({target, currentTarget: target, ...extra});
  const real = trophy(animation('finished'));
  assert.equal(endsReveal(end(real)), true, 'every animation of the trophy has finished');
  assert.equal(endsReveal(end(trophy())), true, 'one that leaves no fill behind has gone from the list');
  // An end reported a frame late for animations the toast has since restarted (the window was first sized after mount).
  assert.equal(endsReveal(end(trophy(animation('running')))), false);
  // A loop on the trophy never ends and is not the reveal.
  assert.equal(endsReveal(end(trophy(animation('finished'), animation('running', Infinity)))), true);
  assert.equal(endsReveal(end(real, {pseudoElement: '::after'})), false, 'a pseudo-element\'s animation');
  assert.equal(endsReveal({target: {}, currentTarget: real}), false, 'bubbled up from a child');
  // The window was hidden at mount and its first-frame restart has not run: this end is the discarded run's
  // (on the Deck it arrived 15 ms after the toast showed, and nothing else was running on the trophy).
  assert.equal(endsReveal(end(trophy()), true), false, 'before the restart');
});

// Found on the Deck, 2026-12-16: Steam mounts a toast while its window is hidden and the window's animation clock
// jumps to real time in its first frame. The restart went over getAnimations() alone, which no longer lists an
// animation that has ended without a forwards fill: the trophy side of Spin was skipped, so the trophy covered the
// icon from the start and the log said "revealed after 15 ms".
test('the first-frame restart reaches animations that have already ended, not only the ones still listed', () => {
  const {restartAnimations} = require(join(out, 'toast.js'));
  const calls = [];
  const fake = (name) => ({cancel: () => calls.push(`${name} cancel`), play: () => calls.push(`${name} play`)});
  const trophy = fake('trophy'), face = fake('face'), late = fake('late');
  // Mounted with both sides; by the first frame the browser lists the face and something that began since.
  restartAnimations({getAnimations: () => [face, late]}, [trophy, face]);
  assert.deepEqual(calls, ['trophy cancel', 'trophy play', 'face cancel', 'face play', 'late cancel', 'late play']);
});
