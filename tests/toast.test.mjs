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
  ['@decky/api/index.js', 'exports.callable = () => async (name) => (globalThis.acAssets || {})[name] || "";'],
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
    settings: sanitizeSettings({trophyReveal: 'pixels', duration: achievement.completesGame ? 12000 : 6000, ...settings}),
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
    // 2026-12-16, at the user's word: the chalice is their Platinum v3 picture (trophy_art.ts); platinum.tsx moved the
    // glints to its tips and dropped the old drawing's facet-line overlay, nothing else (see the next test).
    'src/platinum.tsx': '819dfbeb32c9',
    'src/platinum_fx.ts': '420b3f13eda0',
    'src/trophy_icon.tsx': 'b57f4636417f',
    'src/trophy_art.ts': '0d1071ba8922',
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

/** A sheet's top-level rules, comments and line breaks taken out. */
function rulesOf(sheet) {
  const css = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let [depth, start] = [0, 0];
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) {
      rules.push(css.slice(start, i + 1).replace(/\s+/g, ' ').trim());
      start = i + 1;
    }
  }
  return rules;
}

test('the platinum toast moves as it did before its chalice became a picture', () => {
  const md5 = (text) => require('node:crypto').createHash('md5').update(text).digest('hex');
  const {buildToastCss} = require(join(out, 'toast.js'));
  // Every keyframes block and every rule with an animation, as built by the code before the v3 chalice (these prints
  // were taken from both builds and were equal: art/preview/fable-extra-2026-12-16/phase2/motion_inventory.cjs).
  // Left out: each glint's place and the moment the band reaches it, which follow the artwork.
  const motion = (celebrate, over = {}) => rulesOf(buildToastCss(sanitizeSettings({ignoreReducedMotion: true, ...over}), 'platinum', celebrate))
    .filter((rule) => /^@keyframes|animation/.test(rule) && !/ac-plat-glints i:nth-child/.test(rule));
  assert.equal(motion(true).length, 158);
  assert.equal(md5(motion(true).join('\n')), '51defa0181b9c84a09d617914052d089');
  assert.equal(md5(motion(false).join('\n')), '392b606f3d8ecc231cb615d064ec2d8e');
  assert.equal(md5(motion(true, {decorativeElements: 'pixel-hoth', iconShape: 'circle'}).join('\n')), '09653daa00ad1af41e0f44cac84c143f');
  // The glints still fire one after another as the band crosses, inside its 700 ms.
  const delays = [...buildToastCss(sanitizeSettings({}), 'platinum', true).matchAll(/ac-plat-glints i:nth-child\(\d\) \{[^}]*animation-delay: (\d+)ms/g)].map((match) => Number(match[1]));
  assert.equal(delays.length, 5);
  assert.ok(delays.every((ms, n) => ms >= 5890 - 130 && ms <= 6590 && (n === 0 || ms > delays[n - 1])), delays.join(' '));
});

/** Every element of the toast an achievement renders, each with its classes and the element it is in. */
function elements(achievement, settings = {}, mode = 'live') {
  const list = [];
  const walk = (node, parent) => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, parent));
    if (!node || typeof node !== 'object') return;
    if (typeof node.type === 'function') return walk(node.type(node.props), parent);
    if (node.type === 'fragment') return walk(node.props.children, parent);
    const entry = {type: node.type, props: node.props, classes: String(node.props.className ?? '').split(' '), parent};
    list.push(entry);
    walk(node.props.children, entry);
  };
  walk({type: AchievementToast, props: {
    achievement: {appId: 220, id: 'BUG_HUNT', name: 'Bug Hunt', description: 'Use the antlions to kill 50 enemies.', image: '', achieved: true, globalPercent: 31.9, ...achievement},
    settings: sanitizeSettings({trophyReveal: 'pixels', duration: achievement.completesGame ? 12000 : 6000, ...settings}),
    mode,
  }}, null);
  return list;
}
const within = (node, name) => { for (let at = node.parent; at; at = at.parent) if (at.classes.includes(name)) return true; return false; };
const UNLOCKS = {bronze: {globalPercent: 60}, silver: {}, gold: {globalPercent: 9.6}, platinum: {completesGame: true}};

test('each tier shows its own built-in trophy, in a toast and in a preview', () => {
  const {readFileSync} = require('node:fs');
  const {TROPHY_ART} = require(join(out, 'trophy_art.js'));
  assert.deepEqual(Object.keys(TROPHY_ART), ['bronze', 'silver', 'gold', 'platinum']);
  for (const [tier, url] of Object.entries(TROPHY_ART)) {
    // The module holds the files art/trophies/build.mjs wrote from the approved masters, and nothing is fetched.
    assert.equal(url, 'data:image/webp;base64,' + readFileSync(join(root, 'art/trophies/out', `${tier}.webp`)).toString('base64'), tier);
  }
  assert.equal(new Set(Object.values(TROPHY_ART)).size, 4);
  for (const [tier, achievement] of Object.entries(UNLOCKS)) {
    for (const mode of ['live', 'preview']) {
      const cups = elements(achievement, {}, mode).filter((node) => node.classes.includes('ac-cup'));
      // A celebrating platinum toast has the chalice twice: thrown out of the burst, and in its seat.
      assert.equal(cups.length, tier === 'platinum' && mode === 'live' ? 2 : 1, `${tier} ${mode}`);
      for (const cup of cups) {
        assert.equal(cup.type, 'img');
        assert.equal(cup.props.src, TROPHY_ART[tier], `${tier} ${mode}`);
        assert.equal(cup.props.decoding, 'sync', 'decoded before its first frame');
        assert.equal(cup.parent.classes.includes('ac-chalice'), tier === 'platinum');
      }
      assert.ok(cups.some((cup) => within(cup, 'ac-trophy')), `${tier} ${mode}: in the icon's trophy tile`);
    }
  }
  // No trophy without a tier, for progress, or with the reveal off.
  for (const [achievement, settings] of [[{globalPercent: 0}, {}], [{achieved: false}, {}], [{}, {rarityEffects: false}], [{}, {trophyReveal: 'off'}], [{completesGame: true, achieved: false}, {}]]) {
    assert.equal(elements(achievement, settings).filter((node) => node.classes.includes('ac-cup') || node.classes.includes('ac-trophy')).length, 0);
  }
});

test('the user\'s own trophy image wins over the built-in one, and clearing it brings the built-in one back', async () => {
  const {loadAsset} = require(join(out, 'assets.js'));
  const {TROPHY_ART} = require(join(out, 'trophy_art.js'));
  const mine = 'data:image/png;base64,iVBORw0KGgo=';
  globalThis.acAssets = {'trophy-1700000000000-mine.png': mine, 'trophy-1700000000001-plat.png': mine + 'A'};
  await Promise.all(Object.keys(globalThis.acAssets).map((name) => loadAsset(name)));
  const trophy = (achievement, trophyImages) => elements(achievement, {trophyImages}).filter((node) => node.type === 'img' && within(node, 'ac-trophy'));
  const own = trophy(UNLOCKS.gold, {gold: 'trophy-1700000000000-mine.png'});
  assert.equal(own.length, 1);
  assert.equal(own[0].props.src, mine);
  assert.ok(own[0].parent.classes.includes('ac-trophy') && !own[0].classes.includes('ac-cup'));
  assert.equal(typeof own[0].props.onError, 'function', 'an image that cannot be drawn gives way to the built-in trophy');
  // Only that tier's.
  assert.equal(trophy(UNLOCKS.silver, {gold: 'trophy-1700000000000-mine.png'})[0].props.src, TROPHY_ART.silver);
  // Cleared, missing from disk (the backend answers ''), or not a stored name at all: the built-in trophy.
  for (const gold of ['', 'trophy-1700000000002-gone.png', '../../etc/passwd']) {
    assert.equal(trophy(UNLOCKS.gold, {gold})[0].props.src, TROPHY_ART.gold, gold);
  }
  // Platinum's own image is thrown out of the burst as before: the picture alone, without the chalice's effect layers.
  const custom = elements(UNLOCKS.platinum, {trophyImages: {platinum: 'trophy-1700000000001-plat.png'}});
  const flown = custom.filter((node) => node.type === 'img' && within(node, 'ac-plat-grow'));
  assert.deepEqual(flown.map((node) => node.props.src), [mine + 'A']);
  assert.equal(custom.filter((node) => ['ac-plat-heat', 'ac-plat-glints', 'ac-chalice'].some((name) => node.classes.includes(name))).length, 0);
});

test('the built-in platinum chalice keeps its effect layers: heat, band, glints and the three twinkles', () => {
  const {CHALICE_OUTLINE, CHALICE_RECT} = require(join(out, 'trophy_art.js'));
  const {buildToastCss} = require(join(out, 'toast.js'));
  const list = elements(UNLOCKS.platinum);
  const flyer = list.filter((node) => within(node, 'ac-plat-grow'));
  const count = (nodes, name) => nodes.filter((node) => node.classes.includes(name)).length;
  assert.equal(count(flyer, 'ac-chalice'), 1, 'the chalice itself, not a custom image');
  assert.equal(count(flyer, 'ac-twinkle'), 3, 'big diamond, crest and the badge on the plinth');
  assert.equal(count(flyer, 'ac-plat-crest') + count(flyer, 'ac-plat-plaque'), 2);
  const heat = flyer.find((node) => node.classes.includes('ac-plat-heat'));
  assert.deepEqual(flyer.filter((node) => node.parent === heat).map((node) => node.type), ['i', 'b'], 'the cooling heat and the band');
  assert.equal(flyer.filter((node) => node.type === 'i' && node.parent.classes.includes('ac-plat-glints')).length, 5);
  // The heat is cut to the new chalice: one closed outline inside the picture's rectangle (64 units to the box).
  assert.equal(flyer.find((node) => node.type === 'path').props.d, CHALICE_OUTLINE);
  assert.match(CHALICE_OUTLINE, /^M[\d. ]+(L[\d. ]+)+Z$/);
  const points = CHALICE_OUTLINE.slice(1, -1).split('L').map((point) => point.split(' ').map(Number));
  const [left, top, width, height] = CHALICE_RECT.map((percent) => percent * 0.64);
  assert.ok(points.length > 60 && points.every(([x, y]) => x > left && x < left + width && y > top && y < top + height));
  // The seat's chalice is the same picture in the same box, so the hand-over shows no jump.
  const seat = list.filter((node) => node.classes.includes('ac-cup') && within(node, 'ac-trophy'));
  const flown = flyer.filter((node) => node.classes.includes('ac-cup'));
  assert.ok(seat.length === 1 && flown.length === 1 && seat[0].props.src === flown[0].props.src);
  const sheet = buildToastCss(sanitizeSettings({}), 'platinum', true);
  assert.equal(sheet.match(/\.ac-chalice \.ac-cup \{[^}]*\}/g).length, 1, 'one rule places the picture, in the seat and in flight');
  assert.match(sheet, /\.ac-final \.ac-chalice, \.ac-final \.ac-trophy > img \{ animation: ac-fade-in 1ms linear 7990ms backwards; \}/);
  assert.match(sheet, /\.ac-plat-heat \{ opacity: 0; clip-path: url\(#ac-plat-outline\); \}/);
});

test('the trophy glow is on for the whole toast, reaches platinum, stays inside the window and can be turned off', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const css = (tier, tierGlow, more = {}) => buildToastCss(sanitizeSettings({tierGlow, ...more}), tier, false);
  const LEVELS = ['off', 'subtle', 'classic', 'brilliant'];
  // Platinum (user, 2026-12-13: "the trophy glow should apply to the platinum as well"): the setting adds the icon's
  // glow and nothing else. With the glow off the sheet is the one platinum always had (md5 of the default look).
  const md5 = (text) => require('node:crypto').createHash('md5').update(text).digest('hex');
  // Celebrating and not. Until 2026-12-16 these were the sheets built before the glow reached platinum (960a9427...,
  // d152859d...); the v3 chalice then took the old drawing's paint rules out and placed the picture, and nothing else
  // (the lines that differ are listed in art/preview/fable-extra-2026-12-16/phase2/platinum_motion_inventory.txt).
  const PLATINUM_SHEETS = ['0165b09a363ff60a799268c9e37d7dc0', '24a55840a4c7ec29e014f4918057ffd8'];
  // Check the exact original full-motion sheets even when the system preference is honored by default.
  assert.deepEqual([true, false].map((celebrate) => md5(buildToastCss(sanitizeSettings({tierGlow: 'off', ignoreReducedMotion: true}), 'platinum', celebrate))), PLATINUM_SHEETS);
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

test('the card\'s own glow switch owns the halo round the card: off, no trophy glow level lights it on bronze, silver or gold', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const sheet = (tier, tierGlow, glowEnabled) => buildToastCss(sanitizeSettings({tierGlow, glowEnabled, glowIntensity: 20}), tier, false);
  const cardRule = (tier, css) => [...css.matchAll(new RegExp(`\\.ac-${tier} \\.ac-card \\{[^}]*\\}`, 'g'))].join('');
  const iconLight = (tier, css) => [...css.matchAll(new RegExp(`\\.ac-${tier} \\.ac-icon \\{[^}]*\\}|\\.ac-aura(?:::before)? \\{[^}]*\\}`, 'g'))].join('');
  for (const tier of ['bronze', 'silver', 'gold']) {
    for (const level of ['off', 'subtle', 'classic', 'brilliant']) {
      const [on, off] = [true, false].map((glowEnabled) => sheet(tier, level, glowEnabled));
      // Off: the card keeps the plain shadow every card has, whatever the trophy glow.
      assert.equal(cardRule(tier, off), '', `${tier} ${level}: a tier halo with the card glow off`);
      assert.match(off, /\.ac-card \{[^}]*box-shadow: 0 6px 18px rgb\(0 0 0 \/ 0\.35\);/);
      // On: what it was. Gold's card is lit from Classic, every card at Brilliant.
      const lit = level === 'brilliant' || (tier === 'gold' && level === 'classic');
      assert.equal(cardRule(tier, on) !== '', lit, `${tier} ${level}, card glow on`);
      // The light at the icon is the trophy glow's alone.
      assert.equal(iconLight(tier, on), iconLight(tier, off), `${tier} ${level}: the icon's light`);
      assert.equal(iconLight(tier, off) !== '', level !== 'off');
    }
  }
  // Platinum's card glow and pulse are its own, with either switch.
  const platinum = (glowEnabled, tierGlow) => cardRule('platinum', sheet('platinum', tierGlow, glowEnabled));
  assert.ok(platinum(true, 'off') && ['off', 'subtle', 'classic', 'brilliant'].every((level) => platinum(false, level) === platinum(true, 'off')));
});

test('tier labels adjust their foreground without darkening the card or share', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const {PRESETS} = require(join(out, 'settings.js'));
  const TONES = {bronze: [205, 127, 50], silver: [192, 192, 192], gold: [255, 215, 0]};
  const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const lum = (color) => { const [r, g, b] = color.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [low, high] = [lum(a), lum(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  const over = (top, alpha, under) => top.map((v, n) => v * alpha + under[n] * (1 - alpha));
  // What the sheet says about a tier's words: their colour, and what is behind the label and behind the share.
  const read = (sheet, tier) => {
    const color = sheet.match(new RegExp(`\\.ac-${tier} \\.ac-pill, \\.ac-${tier} \\.ac-eyebrow \\{ color: rgb\\((\\d+) (\\d+) (\\d+)\\); \\}`));
    const transparent = sheet.includes(`.ac-${tier} .ac-pill { background: transparent; }`);
    return {text: color ? color.slice(1).map(Number) : TONES[tier], transparent, touched: Boolean(color || transparent)};
  };
  for (const preset of ['xbox', 'playstation', 'steam', 'nintendo', 'gold', 'midnight']) {
    const settings = sanitizeSettings({...PRESETS[preset], preset});
    for (const tier of ['bronze', 'silver', 'gold']) {
      const css = buildToastCss(settings, tier, false);
      const {text, transparent} = read(css, tier);
      assert.doesNotMatch(css, /ac-eyebrow-label \{[^}]*background|ac-pill \{ background: rgb\(0 0 0/);
      for (const ground of [settings.primaryColor, settings.secondaryColor].map(rgb)) {
        const behindPill = transparent ? ground : over(TONES[tier], 0.18, ground);
        assert.ok(ratio(text, ground) >= 4.5, `${preset} ${tier} label ${ratio(text, ground).toFixed(2)}`);
        assert.ok(ratio(text, behindPill) >= 4.5, `${preset} ${tier} share ${ratio(text, behindPill).toFixed(2)}`);
      }
    }
  }
  // Left alone: a card the tier already reads on, a light card (its dark tone), a scene behind the text, platinum.
  const untouched = (settings, tier) => !read(buildToastCss(sanitizeSettings(settings), tier, false), tier).touched;
  assert.ok(untouched({...PRESETS.midnight, preset: 'midnight'}, 'bronze') && untouched({...PRESETS.playstation, preset: 'playstation'}, 'gold'));
  assert.ok(untouched({primaryColor: '#f2f2f2', secondaryColor: '#dddddd'}, 'bronze') && untouched({decorativeElements: 'pixel-hoth'}, 'bronze'));
  assert.doesNotMatch(buildToastCss(sanitizeSettings({}), 'platinum', false), /ac-eyebrow-label \{[^}]*background|ac-pill \{ background: rgb\(0 0 0/);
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

test('the cups\' own light: bronze, silver and gold only, bound to Trophy Glow, still; never platinum, a tier-less toast or a user\'s image', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const css = (tier, more = {}) => buildToastCss(sanitizeSettings({trophyReveal: 'spin', ...more}), tier, false);
  const CUP = /:has\(> \.ac-cup\)/;
  for (const tier of ['bronze', 'silver', 'gold']) {
    // Off is the clean rendered metal: nothing added.
    assert.ok(!CUP.test(css(tier, {tierGlow: 'off'})), `${tier} off`);
    for (const tierGlow of ['subtle', 'classic', 'brilliant']) {
      for (const trophyReveal of ['trophy', 'spin', 'blood']) {
        const sheet = css(tier, {tierGlow, trophyReveal});
        // Every rule sits on the trophy's own tile and names the built-in cup of its tier: the light arrives with
        // the trophy and never before it, a user's image (no .ac-cup) keeps its plain tile, and nothing animates.
        const rules = sheet.match(/[^{};]*:has\([^{]*\.ac-cup\)[^{]*\{[^}]*\}/g) ?? [];
        assert.equal(rules.length, 2, `${tier} ${tierGlow} ${trophyReveal}`);
        for (const rule of rules) {
          assert.match(rule.trim(), new RegExp(`^\\.ac-${tier} \\.ac-trophy:has\\(> \\.ac-cup\\)(::before)? \\{`), rule.slice(0, 80));
          assert.ok(!/animation|transition/.test(rule), rule.slice(0, 80));
        }
      }
    }
  }
  for (const tier of ['platinum', 'none']) {
    for (const tierGlow of ['off', 'subtle', 'classic', 'brilliant']) assert.ok(!CUP.test(css(tier, {tierGlow})), `${tier} ${tierGlow}`);
  }
});

test('a built-in cup is 28px in a 48px icon with its light on the same box, and the share sits centred in its pill; platinum has neither rule', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const css = (tier) => buildToastCss(sanitizeSettings({trophyReveal: 'spin', tierGlow: 'classic'}), tier, false);
  for (const tier of ['bronze', 'silver', 'gold']) {
    const sheet = css(tier);
    // 18% of the 44px tile inside the border, to the even pixel: 8px each side. At 36px the handles all but touched a round icon's ring.
    const cup = /\.ac-icon \.ac-trophy > \.ac-cup \{([^}]*)\}/.exec(sheet)[1];
    assert.match(cup, /width: calc\(100% - 2 \* round\(18%, 2px\)\);\s*height: calc\(100% - 2 \* round\(18%, 2px\)\);/);
    // The light maps are laid out from the cup's own inset, or they slide off the metal.
    const light = new RegExp(`\\.ac-${tier} \\.ac-trophy:has\\(> \\.ac-cup\\)::before \\{([^}]*)\\}`).exec(sheet)[1];
    assert.match(light, /inset: calc\(round\(18%, 2px\) - \(100% - 2 \* round\(18%, 2px\)\) \* /);
    // Steam's font put the digits a pixel low in a 12px line: the pill keeps its 14px with the spare pixel underneath.
    assert.match(sheet, new RegExp(`\\.ac-toast\\.ac-${tier}:not\\(\\.ac-free\\) \\.ac-pill \\{ padding: 1px calc\\(6px - 0\\.06em\\) 2px 6px; line-height: 11px; \\}`));
  }
  assert.ok(!/round\(18%|line-height: 11px/.test(css('platinum')), 'platinum keeps its own');
});

test('the optional border only frames the label and percentage and respects the selected color', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  for (const tier of ['none', 'bronze', 'silver', 'gold', 'platinum']) {
    const css = (labelBorder, labelBorderColor) => buildToastCss(
      sanitizeSettings({decorativeElements: 'sky-day', labelBorder, labelBorderColor}),
      tier, tier === 'platinum',
    );
    const target = '.ac-eyebrow :is(.ac-eyebrow-label, .ac-pill)';
    assert.equal(css('off', '#abc123'), css(undefined, undefined));
    assert.ok(!css('off', '#abc123').includes(target));
    const outline = css('outline', '#abc123');
    assert.ok(outline.includes(target));
    assert.match(outline, /background: transparent; box-shadow: 0 0 0 1px #abc123;/);
    const filled = css('filled', '#ffffff');
    for (const style of [outline, filled]) {
      const frame = style.split(target)[1].split('}')[0];
      assert.match(frame, /padding: 4px;/);
      assert.match(frame, /font-size: inherit;/);
      assert.match(frame, /line-height: 0\.8;/);
      assert.doesNotMatch(frame, /padding-|margin: -/);
      assert.match(style, /\.ac-eyebrow:not\(\.ac-badge\) \{[^}]*gap: 5px;/);
      assert.match(style, /\.ac-eyebrow-label \{ min-width: 0; margin-right: 1px; \}/);
    }
    assert.ok(filled.includes(target));
    assert.match(filled, /background: #ffffff; color: #(?!ffffff)[0-9a-f]{6}; text-shadow: none;/);
    assert.doesNotMatch(filled, /\.ac-decoration::after/);
    assert.doesNotMatch(css('filled', 'red; display: none'), /red; display: none/);
  }
});

test('scenes stay visible behind labels, descriptions and progress across every tier', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const {PRESETS} = require(join(out, 'settings.js'));
  for (const preset of ['sky-day', 'sky-night', 'pixel-day', 'pixel-night', 'pixel-sakura', 'pixel-halloween']) {
    for (const tier of ['none', 'bronze', 'silver', 'gold', 'platinum']) {
      const css = buildToastCss(sanitizeSettings({...PRESETS[preset], preset}), tier, tier === 'platinum');
      assert.doesNotMatch(css, /\.ac-decoration::(?:after|before)|\.(?:ac-count|ac-eyebrow-label|ac-text)\s*\{[^}]*background/, preset + ' ' + tier);
    }
  }
});

test('the two skies keep their moving layers and weather across tiers, including Platinum', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  for (const decorativeElements of ['sky-day', 'sky-night']) {
    const settings = sanitizeSettings({decorativeElements});
    for (const [tier, unlock] of Object.entries(UNLOCKS)) {
      const css = buildToastCss(settings, tier, tier === 'platinum');
      const [always, motion] = css.split('@media (prefers-reduced-motion: no-preference)');
      const [full, reduced] = motion.split('@media (prefers-reduced-motion: reduce)');
      assert.doesNotMatch(always + reduced, /animation: ac-sky-/);
      const nodes = elements(unlock, {...settings, duration: tier === 'platinum' ? 12000 : settings.duration});
      for (const layer of ['near', 'mid', 'far', 'tuft', 'craft']) {
        assert.ok(nodes.some(node => node.classes.includes('ac-sky-' + layer)));
        assert.ok(full.includes('.ac-sky-' + layer + ' { animation: ac-sky-'));
      }
      if (decorativeElements === 'sky-night') {
        assert.match(full, /@keyframes ac-sky-meteor/);
        assert.match(full, /@keyframes ac-sky-twinkle/);
        assert.equal(nodes.filter(node => node.classes.includes('ac-sky-star')).length, tier === 'platinum' ? 6 : 3);
      } else {
        assert.match(full, /@keyframes ac-sky-flight-1/);
      }
    }
  }
});

// Every x and y a keyframes block moves its element through, in order.
const track = (css, name) =>
  [...css.split('@keyframes ' + name + ' {')[1].split(/\n\s*\}/)[0].matchAll(/translate: (-?[\d.]+)(?:px)? (-?[\d.]+)(?:px)?/g)]
    .map(([, x, y]) => [+x, +y]);
const slope = ([ax, ay], [bx, by]) => (by - ay) / (bx - ax);

test('no scene defines one animation name twice', () => {
  const {decorationCss} = require(join(out, 'decorations/index.js'));
  for (const scene of ['sky-day', 'sky-night', 'pixel-day', 'pixel-night', 'pixel-sakura', 'pixel-halloween', 'hoth', 'sparkles']) {
    for (const css of Object.values(decorationCss(scene))) {
      const names = [...css.matchAll(/@keyframes ([\w-]+)/g)].map(([, name]) => name);
      assert.deepEqual(names, [...new Set(names)], scene);
    }
  }
});

test('the airliner flies along its own trails and the satellite crosses in one shallow arc', () => {
  const {decorationCss} = require(join(out, 'decorations/index.js'));
  const {SKY_CLIMB} = require(join(out, 'decorations/sky_art.js'));
  const [from, to] = track(decorationCss('sky-day').full, 'ac-sky-fly');
  assert.ok(to[0] < from[0] - 288);
  assert.ok(Math.abs(slope(from, to) - SKY_CLIMB) < 0.001);
  const pass = track(decorationCss('sky-night').full, 'ac-sky-pass');
  const legs = pass.slice(1).map((point, i) => slope(pass[i], point));
  assert.ok(pass.at(-1)[0] > pass[0][0] + 288);
  assert.ok(legs.every((leg, i) => Math.abs(leg) < 0.25 && (!i || leg > legs[i - 1])));
});

test('pixel birds bound below the top edge and the shooting star falls along its tail', () => {
  const {decorationCss} = require(join(out, 'decorations/index.js'));
  const flight = track(decorationCss('pixel-day').full, 'ac-px-fly');
  const climbs = flight.slice(1).map(([, y], i) => y < flight[i][1]);
  assert.ok(flight.every(([x, y], i) => y >= 8 && (!i || x < flight[i - 1][0])));
  assert.ok(climbs.filter((up, i) => i && up !== climbs[i - 1]).length >= 8);
  const {always, full} = decorationCss('pixel-night');
  const tail = always.match(/\.ac-px-shoot \{[^}]*box-shadow: ([^;]+);/)[1].split(', ').map(dot => dot.split(' ').map(parseFloat));
  const [from, to] = track(full, 'ac-px-shoot');
  assert.equal(slope(from, to), 0.5);
  assert.equal(slope(tail[0], tail.at(-2)), 0.5);
});

test('pixel scenes keep their own landmarks and gate movement on motion preferences', () => {
  const {decorationCss} = require(join(out, 'decorations/index.js'));
  const scenes = [
    ['pixel-day', ['sun', 'meadow', 'mill', 'rotor', 'bird'], ['turn', 'fly', 'beat', 'drift']],
    ['pixel-night', ['moon', 'lake', 'cabin', 'reflection', 'smoke'], ['lap', 'puff', 'shoot', 'sheen']],
  ];
  for (const [decorativeElements, landmarks, animations] of scenes) {
    const {always, full, reduced} = decorationCss(decorativeElements);
    for (const name of animations) {
      assert.ok(full.includes('animation: ac-px-' + name + ' '), name);
      assert.ok(!(always + reduced).includes('animation: ac-px-' + name + ' '));
    }
    for (const mode of ['live', 'preview']) {
      const nodes = elements({}, {decorativeElements}, mode);
      for (const name of landmarks) {
        assert.ok(nodes.some(node => node.classes.includes('ac-px-' + name)), name);
      }
      assert.ok(!nodes.some(node => node.classes.some(name => name.startsWith('ac-sky-'))));
      const at = name => nodes.findIndex(node => node.classes.includes('ac-px-' + name));
      if (decorativeElements === 'pixel-night') assert.ok(at('moon') < at('cabin'), 'the moon is drawn behind the cabin');
    }
  }
});

test('short night toasts launch a meteor early, leaving time for longer entrances', () => {
  const night = (entranceStyle, duration) => elements({}, {decorativeElements: 'sky-night', entranceStyle, duration})[0].props.style;
  assert.equal(night('fade', 3000)['--ac-launch'], '490ms');
  assert.equal(night('unfold', 3000)['--ac-launch'], '850ms');
  assert.equal(night('retro', 3000)['--ac-flight'], '510ms');
  assert.equal(night('fade', 6000)['--ac-flight'], '850ms');
});

test('Hoth keeps 16 independently timed snowflakes with one shared color change', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const settings = sanitizeSettings({decorativeElements: 'pixel-hoth'});
  const nodes = elements(UNLOCKS.gold, settings);
  assert.equal(nodes.filter(n => n.classes.includes('ac-px-flake')).length, 16);
  assert.equal(nodes.filter(n => n.classes.includes('ac-px-flake-plane')).length, 1);
  const css = buildToastCss(settings, 'gold', false);
  assert.match(css, /@keyframes ac-px-tint-flake[^]*?color: #fff;[^]*?color: #dcefff;/);
  assert.equal(css.match(/--ac-pt-t: /g).length, 16);
  assert.doesNotMatch(css, /\.ac-px-flake-[ab]0/);
});

test('a preview cannot replace another toast’s selectors or keyframes', () => {
  const {scopeToastCss} = require(join(out, 'toast.js'));
  const css = '.ac-card::after { animation: ac-flash 1s var(--ac-time), ac-fade 2s; } @keyframes ac-flash { to { opacity: 1; } }';
  const a = scopeToastCss(css, 't37');
  assert.ok(a.includes('.ac-card:where([data-ac-sheet="t37"],[data-ac-sheet="t37"] *)::after'));
  assert.ok(a.includes('animation: ac-flash-t37 1s var(--ac-time), ac-fade-t37 2s'));
  assert.ok(a.includes('@keyframes ac-flash-t37'));
  assert.ok(!scopeToastCss(css, 't38').includes('t37'));
});

test('changing shape or saving a classic palette retains its finish', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const {PRESETS, addUserPreset, changeSettings} = require(join(out, 'settings.js'));
  const paint = s => buildToastCss(s, 'bronze', false).match(/\.ac-card \{[^}]*?background:\s*([^;]+);/)[1];
  for (const preset of ['xbox', 'playstation', 'steam', 'gold', 'nintendo', 'midnight']) {
    const initial = sanitizeSettings({...PRESETS[preset], preset});
    const edited = changeSettings(initial, {iconShape: 'square'});
    assert.equal(paint(initial), paint(edited));
    assert.equal(paint(initial), paint(addUserPreset(initial, 'Personal')));
  }
});

test('only a full Platinum ceremony requires the longer window', () => {
  const {displayDuration, buildToastCss} = require(join(out, 'toast.js'));
  const settings = sanitizeSettings({duration: 3000});
  const completion = {achieved: true, completesGame: true};
  assert.equal(settings.ignoreReducedMotion, false);
  assert.equal(displayDuration(settings, completion, true), 3000);
  assert.equal(displayDuration(settings, completion, false), 12000);
  assert.equal(displayDuration({...settings, ignoreReducedMotion: true}, completion, true), 12000);
  assert.equal(displayDuration(settings, {...completion, achieved: false}, false), 3000);
  assert.equal(tierOf(completion, {duration: 3000}), 'ac-reveal ac-platinum');
  const media = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({matches: true});
    assert.equal(tierOf(completion, {duration: 3000}), 'ac-celebrate ac-platinum', 'reduced motion shows the settled stage');
    assert.equal(tierOf(completion, {duration: 3000, ignoreReducedMotion: true}), 'ac-reveal ac-platinum');
  } finally {
    if (media) globalThis.matchMedia = media;
    else delete globalThis.matchMedia;
  }
  assert.match(buildToastCss(settings, 'platinum', true).split('@media (prefers-reduced-motion: reduce)')[1], /\.ac-platinum \.ac-card::before \{ animation: none/);
});

test('tierless labels use the title color when the border accent is too faint', () => {
  const {buildToastCss} = require(join(out, 'toast.js'));
  const {PRESETS} = require(join(out, 'settings.js'));
  const titleInk = '.ac-toast .ac-eyebrow { color: var(--ac-text); }';
  for (const preset of ['xbox', 'playstation', 'nintendo', 'pixel-sakura']) {
    assert.ok(buildToastCss(sanitizeSettings(PRESETS[preset]), 'none').includes(titleInk), preset);
  }
  assert.ok(!buildToastCss(sanitizeSettings(PRESETS['pixel-hoth']), 'none').includes(titleInk));
});
