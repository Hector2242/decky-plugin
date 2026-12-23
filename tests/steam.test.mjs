// The live path of an unlock, from Steam's popped notification to the toast it renders: node --test tests/
// (compiles steam.tsx with the project's tsc; Steam and Decky are stubbed, so this proves the plugin's side only).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-steam-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [join(root, 'src/index.tsx'), '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--jsx', 'react-jsx', '--strict', '--skipLibCheck', '--moduleResolution', 'node']);
// Decky's patches as the plugin uses them: a later one runs after an earlier one.
const DECKY_UI = `
  'use strict';
  exports.callOriginal = Symbol("callOriginal");
  exports.ErrorBoundary = "boundary";
  exports.Navigation = {Navigate() {}, NavigateBack() {}, CloseSideMenus() {}};
  exports.Router = {};
  exports.achievementClasses = {};
  exports.findClassModule = () => undefined;
  const patch = (object, name, wrap) => {
    const original = object[name];
    object[name] = function (...args) { return wrap(original, this, args); };
    return {original, unpatch() { object[name] = original; }};
  };
  exports.beforePatch = (object, name, handler) => patch(object, name, (original, self, args) => { handler(args); return original.apply(self, args); });
  exports.afterPatch = (object, name, handler) => patch(object, name, (original, self, args) => handler(args, original.apply(self, args)));
  exports.replacePatch = (object, name, handler) => patch(object, name, (original, self, args) => {
    const result = handler(args);
    return result === exports.callOriginal ? original.apply(self, args) : result;
  });`;
for (const [file, source] of [
  ['react/index.js', 'const self = (value) => (typeof value === "function" ? value() : value); exports.useState = (value) => [self(value), () => {}]; exports.useMemo = (make) => make(); exports.useRef = (current) => ({current}); exports.useEffect = exports.useLayoutEffect = () => {}; exports.useCallback = (run) => run; exports.Fragment = "fragment"; exports.createElement = (type, props, children) => ({type, props: {...props, children}}); exports.Component = class { constructor(props) { this.props = props; } };'],
  ['react/jsx-runtime.js', 'exports.jsx = exports.jsxs = (type, props) => ({type, props}); exports.Fragment = "fragment";'],
  // Backend calls are kept: the event trail is written through one.
  ['@decky/api/index.js', 'globalThis.backendCalls = []; globalThis.backendResults = {}; exports.definePlugin = (boot) => boot; exports.routerHook = {addRoute() {}, removeRoute() {}}; exports.addEventListener = exports.removeEventListener = () => {}; exports.callable = (name) => async (...args) => { globalThis.backendCalls.push([name, ...args]); return globalThis.backendResults[name] ?? ""; }; exports.toaster = {toast(data) { globalThis.backendCalls.push(["toaster", data]); }};'],
  ['@decky/ui/index.js', DECKY_UI],
]) {
  mkdirSync(join(out, 'node_modules', file, '..'), {recursive: true});
  writeFileSync(join(out, 'node_modules', file), source);
}

// Steam's side: a queue of toasts, the renderer Decky trampolines, and Half-Life 2 running with two achievements left.
const queue = [];
const stockSounds = [];
const dispatched = [];
// A long timer must not keep the test process waiting.
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (run, ms, ...rest) => { const timer = realSetTimeout(run, ms, ...rest); if (ms >= 1000) timer.unref(); return timer; };
const host = {component: () => 'stock'};
let showsToasts = true;
globalThis.NotificationStore = {
  PopNextToastNotification: () => queue.shift(), GetNotificationTargets: () => ({}),
  m_rgNotificationToasts: queue, BShowToast: () => showsToasts, DispatchNextToast() { dispatched.push(queue[0]?.notificationID); },
  // Steam's own sound, as the toast host asks for it each time a toast mounts.
  PlayNotificationSound: (toast) => void stockSounds.push(toast.notificationID), ChooseSound: () => 'chime',
};
globalThis.__TOASTER_INSTANCE = {toastPatch: {object: host}};
globalThis.SteamUIStore = {RunningApps: [{appid: 220}]};
let appLifetime;
globalThis.SteamClient = {GameSessions: {RegisterForAppLifetimeNotifications(callback) { appLifetime = callback; return {unregister() { appLifetime = undefined; }}; }}, Apps: {GetMyAchievementsForApp: async () => ({data: {rgAchievements: [
  {strID: 'DONE', bAchieved: true}, {strID: 'BUG_HUNT', bAchieved: false}, {strID: 'LAMBDA_LOCATOR', bAchieved: false},
]}})}};

const require = createRequire(import.meta.url);
// A working Game Mode host must have both a live document and a toast
// placeholder for the plugin to reserve extra ceremony time.
const mainStyle = {textContent: '', remove() {}};
const mainHost = {GamepadUIMainWindowInstance: {BrowserWindow: {document: {
  head: {}, getElementById: () => mainStyle,
  styleSheets: [{cssRules: [
    {selectorText: '.popup > *', style: {animationDelay: 'var(--toast-duration)'}},
    {selectorText: '.popup.left', style: {left: '0px'}},
    {selectorText: '.placeholder.left', style: {left: '0px'}},
    {selectorText: '.placeholder.game', style: {bottom: '-10px'}},
  ]}],
}}}};
require(join(out, 'node_modules/@decky/ui/index.js')).Router.WindowStore = mainHost;
const steam = require(join(out, 'steam.js'));
const {AchievementToast} = require(join(out, 'toast.js'));
const {sanitizeSettings, setCurrentSettings} = require(join(out, 'settings.js'));
const use = (settings) => setCurrentSettings(sanitizeSettings({duration: 12000, trophyReveal: 'pixels', ...settings}));
use({});
const uninstall = [
  steam.installToastRenderPatch(),
  steam.installDurationPatch(),
  steam.installCompletionTracking(),
  steam.installQueuePolicy(),
  steam.installSoundPatch(),
];

/** A CClientNotificationAchievement as Steam hands it over: every field a getter. */
const proto = (fields) => Object.fromEntries(Object.entries({
  appid: 220, achievement_id: 'BUG_HUNT', name: 'Bug Hunt', description: 'Use the antlions to kill 50 enemies.', image_url: '',
  achieved: true, global_achieved_pct: 31.9, min_progress: 0, current_progress: 0, max_progress: 0, ...fields,
}).map(([key, value]) => [key, () => value]));

/** The toast inside the boundaries the render patch wraps it in. */
function guarded(element) {
  let node = element.props.children;
  while (node.type !== AchievementToast) node = node.props.children;
  return node;
}

/** What Steam's host does with a notification: pops it, then renders it as a popup. */
function live(notificationID, fields, pop = true) {
  queue.push({eType: 5, notificationID, nToastDurationMS: 5000, data: proto(fields)});
  const toast = pop ? globalThis.NotificationStore.PopNextToastNotification(0) : queue.shift();
  const element = host.component({location: 1, group: {eType: 5, notifications: [toast]}});
  assert.equal(element.type, 'boundary');
  const inner = guarded(element);
  assert.equal(inner.type, AchievementToast);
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
  walk(inner);
  const css = texts.join('\n');
  const reveal = /ac-eaten(?:-[\w-]+)? (\d+)ms [^;]*? (\d+)ms/.exec(css);
  return {
    toast,
    props: inner.props,
    classes,
    tier: classes.filter((name) => /^ac-(bronze|silver|gold|platinum|celebrate|reveal|pending)$/.test(name)).join(' '),
    // When the icon starts turning into the trophy (the Pixels reveal's mask).
    revealFor: Number(reveal?.[1]),
    revealAt: Number(reveal?.[2]),
  };
}

test('a silver unlock reaches the toast as silver and its reveal is timed to the time it is shown', async () => {
  await new Promise((done) => setImmediate(done));
  const progress = live(5, {achieved: false, current_progress: 25, max_progress: 50});
  assert.equal(progress.tier, 'ac-silver', 'progress keeps its rarity colours, without reveal or celebration');
  assert.ok(!progress.classes.includes('ac-trophy'));

  const silver = live(6, {});
  assert.equal(silver.toast.nToastDurationMS, 12000, 'Steam shows it for the Duration setting');
  assert.equal(silver.props.settings.duration, 12000);
  assert.equal(silver.props.achievement.globalPercent, 31.9);
  assert.equal(silver.props.achievement.completesGame, false);
  assert.equal(silver.tier, 'ac-reveal ac-silver');
  assert.ok(silver.classes.includes('ac-trophy') && silver.classes.includes('ac-reveal-fx'));
  assert.equal(silver.revealAt, 3200, 'a long toast does not keep the trophy waiting');

  // A toast Steam shows for less than the setting: the reveal follows the real time, or it would come after the exit.
  const short = live(7, {achievement_id: 'DONE'}, false);
  assert.equal(short.props.settings.duration, 5000);
  assert.equal(short.revealAt, Math.round((5000 - short.revealFor) / 2), 'centred in 5 s');
  assert.ok(short.revealAt + short.revealFor < 5000);
});

test('gold, unknown rarity and other toasts take their own paths', () => {
  assert.equal(live(8, {achievement_id: 'DONE', global_achieved_pct: 4.2}).tier, 'ac-reveal ac-gold');
  assert.equal(live(9, {achievement_id: 'DONE', global_achieved_pct: 0}).tier, '', 'no rarity from Steam: no tier, no trophy');
  assert.equal(live(10, {achievement_id: 'DONE', global_achieved_pct: Infinity}).tier, '');
  use({rarityEffects: false});
  assert.equal(live(11, {achievement_id: 'DONE'}).tier, '');
  use({trophyReveal: 'off'});
  assert.equal(live(12, {achievement_id: 'DONE'}).tier, 'ac-silver', 'Trophy Reveal off: the tier without the trophy');
  use({});
  assert.equal(host.component({location: 1, group: {eType: 3, notifications: [{notificationID: 13}]}}), 'stock');
  assert.equal(host.component({location: 2, group: {eType: 5, notifications: [{notificationID: 14, data: proto({})}]}}), 'stock', 'only popups');
});

test('the unlock that leaves nothing locked is platinum and gets the time its celebration needs', () => {
  use({duration: 6000});
  // Bug Hunt was unlocked above; progress toward the last one does not complete the game.
  assert.equal(live(20, {achievement_id: 'LAMBDA_LOCATOR', name: 'Lambda Locator', achieved: false}).tier, 'ac-silver');
  const platinum = live(21, {achievement_id: 'LAMBDA_LOCATOR', name: 'Lambda Locator', global_achieved_pct: 60});
  assert.equal(platinum.props.achievement.completesGame, true);
  assert.equal(platinum.tier, 'ac-celebrate ac-platinum');
  assert.equal(platinum.toast.nToastDurationMS, 12000);
  // The same notification rendered again stays platinum; the next unlock does not.
  assert.equal(guarded(host.component({location: 1, group: {eType: 5, notifications: [platinum.toast]}})).props.achievement.completesGame, true);
  assert.equal(live(22, {achievement_id: 'DONE', global_achieved_pct: 60}).tier, 'ac-reveal ac-bronze');
  use({});
});

test('a failure writing the window CSS never reaches Steam\'s renderer', () => {
  // The render patch runs inside Valve's component: anything thrown there breaks every toast.
  const ui = require(join(out, 'node_modules/@decky/ui/index.js'));
  ui.Router.WindowStore = {GamepadUIMainWindowInstance: {BrowserWindow: {document: {get head() { throw new Error('window torn down'); }}}}};
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(live(40, {achievement_id: 'DONE'}).tier, 'ac-reveal ac-silver', 'the toast still renders');
  } finally {
    console.warn = warn;
    ui.Router.WindowStore = mainHost;
  }
});

test("the toast window's classes are read from Steam's stylesheets when its bundle no longer names them", () => {
  // The December 2026 client: hashes inlined, no class module with GamepadToastPlaceholder, the same rules.
  const rule = (selectorText, style) => ({selectorText, style: {animationDelay: '', left: '', top: '', bottom: '', ...style}});
  const toastSheet = {cssRules: [
    {cssText: '@keyframes x {}'},
    rule('.k6iW-'), rule('.k6iW-.zAHe-', {bottom: '-10px'}), rule('.k6iW-._26-', {}), rule('.k6iW-.wik-', {top: '50px', bottom: 'unset'}),
    rule('.k6iW-.wik-.zAHe-', {top: '10px'}), rule('.k6iW-.rsxC-', {left: '0px'}),
    rule('.bEkR-'), rule('.bEkR- > *', {animationDelay: '0s, var(--toast-duration)'}), rule('.bEkR- > .-KkG-', {animationDelay: '0s'}),
    rule('.bEkR-.a-Q0- > *', {animationDelay: '0s, var(--toast-duration)'}), rule('.bEkR-.wik-', {top: '0px'}), rule('.bEkR-.rsxC-', {left: '0px'}),
  ]};
  const other = {cssRules: [rule('.menu > *', {animationDelay: '0s'}), rule('.menu.open', {left: '0px'})]};
  const foreign = {get cssRules() { throw new Error('cross-origin'); }};
  assert.deepEqual(steam.toastWindowClassesFromCss({styleSheets: [foreign, other, toastSheet]}), {placeholder: 'k6iW-', inGame: 'zAHe-', positionLeft: 'rsxC-'});
  assert.equal(steam.toastWindowClassesFromCss({styleSheets: [foreign, other]}), null, 'nothing that looks like the toast popup');
  assert.equal(steam.toastWindowClassesFromCss(null), null);
  assert.equal(steam.toastWindowClassesFromCss({}), null, 'a window that is not there yet');

  // Through the plugin: the window CSS names the placeholder found that way, at the position set.
  const ui = require(join(out, 'node_modules/@decky/ui/index.js'));
  const steamWindow = {document: {styleSheets: [other]}};
  ui.Router.WindowStore = {GamepadUIMainWindowInstance: {BrowserWindow: steamWindow}};
  try {
    assert.equal(steam.buildToastWindowCss('top-right'), '');
    steamWindow.document.styleSheets = [toastSheet];
    const css = steam.buildToastWindowCss('top-right');
    assert.match(css, /\.k6iW- \{[^}]*padding: 44px 0 44px 20px !important;[^}]*top: 26px !important/);
    assert.match(css, /\.k6iW-\.zAHe- \{/);
    steamWindow.document = {styleSheets: [other]};
    assert.equal(steam.buildToastWindowCss('top-right'), '', 'a replacement window does not inherit stale classes');
  } finally {
    ui.Router.WindowStore = mainHost;
  }
});

// Steam's ProcessNotification, as far as a toast goes: it asks BShowToast, then queues.
function arrive(notificationID, fields, eType = 5) {
  const toast = {eType, notificationID, nToastDurationMS: 5000, data: eType === 5 ? proto(fields) : {}};
  // Steam's queue is a MobX array: what it holds is its own wrapper of the toast, never the object it was handed.
  if (globalThis.NotificationStore.BShowToast({}, toast)) queue.push(new Proxy(toast, {}));
  return toast;
}
/** Pops the next toast and renders it as Steam's host does, with the host's dismiss. */
function show(onDismiss = () => {}) {
  const toast = globalThis.NotificationStore.PopNextToastNotification(0);
  const element = host.component({location: 1, group: {eType: toast.eType, notifications: [toast]}, onDismiss});
  return {toast, stage: guarded(element).props.onStage};
}
const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const ids = () => queue.map((toast) => toast.notificationID);
const trail = (id) => globalThis.backendCalls.filter(([name, line]) => name === 'log_event' && line.startsWith(`#${id} `)).map(([, line]) => line.replace(/^#\d+ /, ''));
const A = {achievement_id: 'ALPHA', name: 'Alpha'};
const B = {achievement_id: 'BETA', name: 'Beta'};
const PROGRESS = {achieved: false, current_progress: 3, max_progress: 9};

test('an unlock goes ahead of the progress waiting in the queue, and progress for its own achievement is dropped', async () => {
  queue.length = 0;
  // Steam hands notifications over one at a time.
  for (const [id, fields, type] of [[100, {...A, ...PROGRESS}], [101, {}, 3], [102, {...B, ...PROGRESS}], [103, A]]) {
    arrive(id, fields, type);
    await settle();
  }
  assert.deepEqual(ids(), [103, 101, 102], 'the unlock takes the first achievement place; the friend toast keeps its own');
  assert.match(trail(103).join('|'), /received unlock 220:ALPHA, queued 1 of 3, dropped out-of-date progress #100/);
  // Progress that arrives while its unlock waits is out of date too.
  arrive(104, {...A, ...PROGRESS});
  await settle();
  assert.deepEqual(ids(), [103, 101, 102]);
  assert.match(trail(104).join('|'), /dropped: its unlock is waiting or on screen/);
  queue.length = 0;
});

test('unlocks in quick succession each show once, in the order they came', async () => {
  queue.length = 0;
  for (const [id, name] of [[110, 'ONE'], [111, 'TWO'], [112, 'THREE']]) arrive(id, {achievement_id: name, name});
  await settle();
  assert.deepEqual(ids(), [110, 111, 112]);
  const first = show();
  // Steam's host renders a toast many times; it is still one toast.
  for (let again = 0; again < 3; again++) host.component({location: 1, group: {eType: 5, notifications: [first.toast]}});
  assert.equal(trail(110).filter((line) => line.startsWith('rendered')).length, 1);
  assert.deepEqual([show().toast.notificationID, show().toast.notificationID], [111, 112]);
  assert.equal(queue.length, 0, 'nothing lost, nothing left');
});

test('an unlock takes the progress toast off the screen instead of waiting for it', async () => {
  queue.length = 0;
  const now = performance.now.bind(performance);
  let dismissed = 0;
  const fades = [];
  const root = {ownerDocument: {defaultView: {getComputedStyle: () => ({opacity: '0.42'})}}, animate: ({opacity}) => void fades.push(opacity)};
  try {
    // Progress for another achievement, up for a moment: it comes back after the unlock.
    arrive(120, {...B, ...PROGRESS});
    await settle();
    show(() => void dismissed++).stage('shown', root);
    arrive(121, A);
    await settle(250);
    assert.equal(dismissed, 1, 'dismissed through the host once');
    assert.deepEqual(fades, [['0.42', '0']], 'fade starts at the card’s current opacity');
    assert.deepEqual(ids(), [121, 120]);
    assert.match(trail(120).join('|'), /made way for an unlock after \d+ ms, comes back after it/);
    assert.equal(show().toast.notificationID, 121);
    // The same progress, read this time: an unlock ends it for good.
    show(() => void dismissed++).stage('shown', root);
    performance.now = () => now() + 5000;
    arrive(122, {achievement_id: 'GAMMA', name: 'Gamma'});
    await settle(250);
    assert.equal(dismissed, 2);
    assert.deepEqual(ids(), [122]);
    assert.match(trail(120).at(-1), /made way for an unlock after \d+ ms, done/);
    show();
    // Progress for the achievement that unlocks: replaced, however briefly it was up.
    performance.now = now;
    arrive(123, {...A, ...PROGRESS, achievement_id: 'DELTA'});
    await settle();
    show(() => void dismissed++).stage('shown', root);
    arrive(124, {achievement_id: 'DELTA', name: 'Delta'});
    await settle(250);
    assert.equal(dismissed, 3);
    assert.deepEqual(ids(), [124]);
    // A second unlock does not interrupt the first: every unlock gets its whole time.
    show(() => void dismissed++).stage('shown', root);
    arrive(125, {achievement_id: 'EPSILON', name: 'Epsilon'});
    await settle(250);
    assert.equal(dismissed, 3);
    assert.deepEqual(ids(), [125]);
    // The progress toast leaves by itself while it is fading, and Steam shows the unlock: the host's dismiss
    // takes down whatever is up by then, so it must not be called any more.
    show();
    arrive(126, {...B, ...PROGRESS, achievement_id: 'MU'});
    await settle();
    const leaving = show(() => void dismissed++);
    leaving.stage('shown', root);
    arrive(127, {achievement_id: 'NU', name: 'Nu'});
    await settle();
    leaving.stage('closed', root);
    assert.equal(show().toast.notificationID, 127);
    await settle(250);
    assert.equal(dismissed, 3, 'the unlock that replaced it is not dismissed');
    assert.deepEqual(ids(), [126], 'barely seen: it comes back after the unlock');
    queue.length = 0;
  } finally {
    performance.now = now;
    queue.length = 0;
  }
});

test('toasts without an achievement id are never taken for one another', async () => {
  queue.length = 0;
  arrive(150, {achievement_id: '', appid: 0, ...PROGRESS});
  await settle();
  arrive(151, {achievement_id: '', appid: 0});
  await settle();
  assert.deepEqual(ids(), [151, 150], 'the unlock goes first; the progress is not dropped as its own');
  queue.length = 0;
});

test('progress with no unlock waiting keeps its place and its whole time', async () => {
  queue.length = 0;
  let dismissed = 0;
  arrive(130, {...A, ...PROGRESS, achievement_id: 'ZETA'});
  arrive(131, {...B, ...PROGRESS, achievement_id: 'ETA'});
  await settle();
  const first = show(() => void dismissed++);
  first.stage('shown', {animate() {}});
  await settle(250);
  assert.equal(first.toast.nToastDurationMS, 12000, 'the Display Duration setting');
  assert.deepEqual([dismissed, ...ids()], [0, 131]);
  // One that is long past its time is not on screen any more: an unlock has nothing to move aside.
  const now = performance.now.bind(performance);
  performance.now = () => now() + 60000;
  arrive(132, {achievement_id: 'KAPPA', name: 'Kappa'});
  await settle(250);
  performance.now = now;
  assert.deepEqual([dismissed, ...ids()], [0, 132, 131]);
  queue.length = 0;
});

test('every stage of an unlock is written to the log, and a toast Steam turns down says so', async () => {
  queue.length = 0;
  arrive(140, {achievement_id: 'THETA', name: 'Theta', global_achieved_pct: 4.2});
  await settle();
  const {stage} = show();
  const root = {animate() {}};
  stage('shown', root);
  stage('revealed', root);
  stage('closed', root);
  await settle();
  const lines = trail(140);
  assert.deepEqual(lines.map((line) => line.split(/[ ,]/)[0]), ['received', 'popped', 'rendered', 'shown', 'revealed', 'closed']);
  assert.match(lines[1], /popped unlock 220:THETA, share 4\.2%, completes game false, 12000 ms, 0 waiting/);
  assert.match(lines[2], /rendered gold, reveal pixels, glow classic, preset \w+, bottom-right, 12000 ms, trophy built-in, sound built-in/);
  // A toast the client would end by itself is shown for the Display Duration like any other.
  const resolving = arrive(142, {achievement_id: 'LAMBDA', name: 'Lambda'});
  resolving.fnNotificationResolved = () => true;
  await settle();
  assert.equal(show().toast.fnNotificationResolved, undefined);
  assert.match(trail(142).join('|'), /Steam would end this toast itself/);
  showsToasts = false;
  arrive(141, {achievement_id: 'IOTA', name: 'Iota'});
  showsToasts = true;
  await settle();
  assert.match(trail(141).join('|'), /received unlock 220:IOTA, not shown: Steam's notification settings/);
  assert.equal(queue.length, 0);
});

test("a failure while rendering falls back to Steam's own toast", () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(host.component({location: 1, get group() { throw new Error('torn down'); }}), 'stock');
  } finally {
    console.warn = warn;
  }
});

const chime = (toast) => globalThis.NotificationStore.PlayNotificationSound(toast);

test('a progress toast put back after an unlock is silent; unlocks and other toasts keep their sound', async () => {
  queue.length = 0;
  stockSounds.length = 0;
  const root = {animate() {}};
  arrive(300, {...B, ...PROGRESS, achievement_id: 'RHO'});
  await settle();
  const progress = show();
  chime(progress.toast);
  progress.stage('shown', root);
  arrive(301, {achievement_id: 'SIGMA', name: 'Sigma'});
  await settle(250);
  assert.deepEqual(ids(), [301, 300], 'put back after the unlock');
  const unlock = show();
  chime(unlock.toast);
  const back = show();
  // The host asks each time the toast mounts, and may ask twice.
  chime(back.toast);
  chime(back.toast);
  back.stage('closed', root);
  chime({eType: 3, notificationID: 300});
  chime({eType: 5, notificationID: 302, data: proto({})});
  assert.deepEqual(stockSounds, [300, 301, 300, 302], 'the returning progress is silent: a friend toast with the same id and any other unlock still sound');
  queue.length = 0;
});

// Found in review, 2026-12-16: a progress toast that makes way before its window ever showed it was marked as heard
// and came back silent, so it was never heard at all.
test('a progress toast put back before it was ever shown still sounds on its first real showing', async () => {
  queue.length = 0;
  stockSounds.length = 0;
  arrive(310, {...B, ...PROGRESS, achievement_id: 'TAU'});
  await settle();
  show(); // popped and rendered, but its window has not shown it yet
  arrive(311, {achievement_id: 'PHI', name: 'Phi'});
  await settle(250);
  assert.deepEqual(ids(), [311, 310], 'put back after the unlock');
  chime(show().toast);
  chime(show().toast);
  assert.deepEqual(stockSounds, [311, 310], 'heard on the showing that is its first');
  queue.length = 0;
});

test('the imported sound: one per unlock, none for returning progress, Steam\'s own when it is missing or fails', async () => {
  const assets = require(join(out, 'assets.js'));
  const plays = [];
  globalThis.Audio = class {
    constructor(url) { plays.push(url); }
    play() { return Promise.resolve(); }
    pause() {}
  };
  globalThis.backendResults.get_asset = 'data:audio/wav;base64,AA==';
  await assets.loadAsset('sound-1-chime.wav');
  use({customSound: 'sound-1-chime.wav'});
  queue.length = 0;
  stockSounds.length = 0;
  const root = {animate() {}};
  arrive(310, {...B, ...PROGRESS, achievement_id: 'TAU'});
  await settle();
  const progress = show();
  chime(progress.toast);
  progress.stage('shown', root);
  arrive(311, {achievement_id: 'UPSILON', name: 'Upsilon'});
  await settle(250);
  chime(show().toast);
  const back = show();
  chime(back.toast);
  back.stage('closed', root);
  assert.deepEqual([plays.length, stockSounds.length], [2, 0], 'the progress toast and the unlock each played once; the return is silent');
  chime({eType: 3, notificationID: 312});
  assert.deepEqual(stockSounds, [312], 'other notifications keep Steam\'s sound');
  // The player cannot be built: the toast and Steam's sound carry on.
  globalThis.Audio = class { constructor() { throw new Error('no audio'); } };
  chime({eType: 5, notificationID: 313, nToastDurationMS: 50, data: proto({})});
  assert.deepEqual(stockSounds, [312, 313]);
  // A file that has not loaded, or failed to: Steam's sound.
  globalThis.backendResults.get_asset = '';
  use({customSound: 'sound-2-missing.wav'});
  await assets.loadAsset('sound-2-missing.wav');
  chime({eType: 5, notificationID: 314, nToastDurationMS: 50, data: proto({})});
  use({customSound: 'sound-3-pending.wav'});
  chime({eType: 5, notificationID: 315, nToastDurationMS: 50, data: proto({})});
  assert.deepEqual(stockSounds, [312, 313, 314, 315]);
  delete globalThis.Audio;
  use({});
  queue.length = 0;
});

test('two unlocks with identical text, and one notification delivered twice, are each shown', async () => {
  queue.length = 0;
  arrive(320, {achievement_id: 'SAME', name: 'Same'});
  arrive(321, {achievement_id: 'SAME', name: 'Same'});
  await settle();
  assert.deepEqual(ids(), [320, 321], 'different notifications are never merged');
  assert.deepEqual([show().toast.notificationID, show().toast.notificationID], [320, 321]);
  // Steam delivers one notification twice: both copies are kept and each one is traced, nothing throws.
  arrive(322, {achievement_id: 'TWICE', name: 'Twice'});
  arrive(322, {achievement_id: 'TWICE', name: 'Twice'});
  await settle();
  assert.deepEqual(ids(), [322, 322]);
  assert.equal(trail(322).filter((line) => line.startsWith('received')).length, 2);
  queue.length = 0;
});

test('an unlock arriving while the first renders, or with no toast popped by this copy, loses nothing', async () => {
  queue.length = 0;
  // A toast that was already on screen when the plugin reloaded: rendered with no pop of ours.
  const orphan = live(330, {achievement_id: 'PHI', name: 'Phi'}, false);
  orphan.props.onStage('closed', {});
  assert.match(trail(330).join('|'), /rendered/);
  arrive(331, {achievement_id: 'CHI', name: 'Chi'});
  arrive(332, {achievement_id: 'PSI', name: 'Psi'});
  await settle();
  const first = show();
  first.stage('shown', {animate() {}});
  arrive(333, {achievement_id: 'OMEGA', name: 'Omega'});
  await settle(250);
  assert.deepEqual(ids(), [332, 333], 'an unlock never interrupts an unlock; each keeps its place');
  queue.length = 0;
});

test('the trail says when a toast was cut short or closed without its reveal', async () => {
  queue.length = 0;
  const root = {animate() {}};
  arrive(340, {achievement_id: 'REV', name: 'Rev', global_achieved_pct: 20});
  await settle();
  const quiet = show();
  quiet.stage('shown', root);
  quiet.stage('closed', root);
  assert.match(trail(340).at(-1), /^closed after \d+ ms, no reveal reported$/);
  arrive(341, {achievement_id: 'REV2', name: 'Rev2', global_achieved_pct: 20});
  await settle();
  const full = show();
  full.stage('shown', root);
  full.stage('revealed', root);
  full.stage('closed', root);
  assert.match(trail(341).at(-1), /^closed after \d+ ms$/);
  arrive(342, {...B, ...PROGRESS, achievement_id: 'PRG'});
  await settle();
  const progress = show();
  progress.stage('shown', root);
  arrive(343, {achievement_id: 'UNL', name: 'Unl'});
  await settle(250);
  progress.stage('closed', root);
  assert.match(trail(342).at(-1), /^closed after \d+ ms, interrupted$/);
  queue.length = 0;
});

test('a toast that fails while it renders is replaced by Steam\'s own and the failure is logged', () => {
  const props = {location: 1, group: {eType: 5, notifications: [{notificationID: 350, nToastDurationMS: 5000, data: proto({achievement_id: 'DONE'})}]}};
  const guard = host.component(props).props.children;
  assert.notEqual(guard.type, AchievementToast, 'a boundary of our own sits round the toast');
  const instance = new guard.type(guard.props);
  assert.equal(instance.state?.failed ?? false, false);
  assert.equal(instance.render(), guard.props.children, 'nothing wrong: the toast');
  const error = new Error('render blew up');
  const warn = console.warn;
  console.warn = () => {};
  try {
    instance.state = guard.type.getDerivedStateFromError(error);
    instance.componentDidCatch(error);
  } finally {
    console.warn = warn;
  }
  const fallback = instance.render();
  assert.equal(fallback.props.location, 1, 'Steam\'s renderer gets the props it was given');
  assert.equal(typeof fallback.type, 'function');
  assert.match(trail(350).at(-1), /^error rendering, Steam's toast shown: Error: render blew up$/);
});

test('a toast Steam accepts but never queues, and an imported trophy that has not loaded, are written to the log', async () => {
  queue.length = 0;
  // ProcessNotification returns between BShowToast and the push when toasts are suppressed.
  globalThis.NotificationStore.BShowToast({}, {eType: 5, notificationID: 360, data: proto({achievement_id: 'LOST', name: 'Lost'})});
  await settle();
  assert.match(trail(360).join('|'), /received unlock 220:LOST, not in Steam's toast queue/);
  use({trophyImages: {silver: 'trophy-9-silver.png'}});
  live(361, {achievement_id: 'DONE'});
  use({});
  assert.match(trail(361).join('|'), /rendered silver, .*trophy custom, not loaded/);
});

const achievementList = (...locked) => ({data: {rgAchievements: locked.map((strID) => ({strID, bAchieved: false}))}});
const lifetime = (appId, bRunning) => appLifetime({unAppID: appId, bRunning});
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};

test('a suppressed unlock and an unlock queued during snapshot loading still count toward Platinum', async () => {
  const snapshot = deferred();
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  globalThis.SteamClient.Apps.GetMyAchievementsForApp = () => snapshot.promise;
  const appid = 400;
  try {
    lifetime(appid, true);
    showsToasts = false;
    arrive(401, {...A, appid});
    showsToasts = true;
    arrive(402, {...B, appid});
    snapshot.resolve(achievementList(A.achievement_id, B.achievement_id));
    await settle();
    assert.deepEqual(ids(), [402]);
    lifetime(appid, false);
    assert.equal(show().toast.notificationID, 402);
    assert.match(trail(402).join('|'), /completes game true/);
  } finally {
    lifetime(appid, false);
    showsToasts = true;
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('a final unlock at launch waits for the pending snapshot before notifying Steam once', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const snapshot = deferred();
  globalThis.SteamClient.Apps.GetMyAchievementsForApp = () => snapshot.promise;
  const appid = 410;
  try {
    use({duration: 3000});
    lifetime(appid, true);
    arrive(411, {...A, appid});
    dispatched.length = 0;
    globalThis.NotificationStore.DispatchNextToast();
    globalThis.NotificationStore.DispatchNextToast();
    assert.deepEqual(ids(), [411]);
    assert.deepEqual(dispatched, []);
    snapshot.resolve(achievementList(A.achievement_id));
    await settle();
    assert.deepEqual(dispatched, [411]);
    assert.equal(show().toast.nToastDurationMS, 12000);
    assert.match(trail(411).join('|'), /completes game true/);
  } finally {
    lifetime(appid, false);
    use({});
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('a launch snapshot that already includes the unlock needs a unique, fresh, matching time', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const appid = 415;
  try {
    use({duration: 3000});
    for (const [index, [row, notice, other, expected]] of [
      [0, 0, -50, true],
      [-60, -60, -90, false], // historical replay
      [0, -10, -50, false], // a different event
      [0, 0, 0, false], // two unlocks in the same second
      [0, 0, null, false], // another achievement has no timestamp
      [10, 10, -50, false], // future timestamp
    ].entries()) {
      const snapshot = deferred();
      globalThis.SteamClient.Apps.GetMyAchievementsForApp = () => snapshot.promise;
      lifetime(appid, true);
      const now = Math.floor(Date.now() / 1000);
      const id = 450 + 2 * index;
      const fields = {...A, appid, rtime_unlocked: now + notice};
      arrive(id, fields);
      globalThis.NotificationStore.DispatchNextToast();
      snapshot.resolve({data: {rgAchievements: [
        {strID: A.achievement_id, bAchieved: true, rtUnlocked: now + row},
        {strID: B.achievement_id, bAchieved: true, rtUnlocked: other === null ? 0 : now + other},
      ]}});
      await settle();
      assert.equal(show().toast.nToastDurationMS, expected ? 12000 : 3000);
      assert.equal(live(id + 1, fields).props.achievement.completesGame, false, 'cannot replay the ceremony');
      lifetime(appid, false);
    }
  } finally {
    lifetime(appid, false);
    use({});
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('unresolved compact host keeps the chosen duration for a Platinum unlock', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const appid = 416;
  const ui = require(join(out, 'node_modules/@decky/ui/index.js'));
  try {
    use({duration: 3000});
    ui.Router.WindowStore = {GamepadUIMainWindowInstance: {BrowserWindow: {document: {head: {}, getElementById: () => mainStyle, styleSheets: []}}}};
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = async () => achievementList(A.achievement_id);
    lifetime(appid, true);
    await settle();
    const card = live(417, {...A, appid});
    assert.equal(card.props.achievement.completesGame, true);
    assert.equal(card.toast.nToastDurationMS, 3000);
    assert.equal(card.props.settings.duration, 3000);
    lifetime(appid, false);
    delete ui.Router.WindowStore;
    lifetime(appid, true);
    await settle();
    const startup = live(418, {...A, appid});
    assert.equal(startup.props.achievement.completesGame, true);
    assert.equal(startup.toast.nToastDurationMS, 3000, 'no extra time before the main window is ready');
  } finally {
    ui.Router.WindowStore = mainHost;
    lifetime(appid, false);
    use({});
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('a stalled launch lookup gets one bounded wait and cannot stall subsequent toasts', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const snapshot = deferred();
  globalThis.SteamClient.Apps.GetMyAchievementsForApp = () => snapshot.promise;
  const appid = 412;
  try {
    lifetime(appid, true);
    arrive(413, {...A, appid});
    dispatched.length = 0;
    globalThis.NotificationStore.DispatchNextToast();
    assert.deepEqual(dispatched, []);
    await settle(220);
    assert.deepEqual(dispatched, [413]);
    assert.equal(show().toast.notificationID, 413);
    arrive(414, {...B, appid});
    globalThis.NotificationStore.DispatchNextToast();
    assert.deepEqual(dispatched, [413, 414]);
    assert.equal(show().toast.notificationID, 414);
    snapshot.resolve(achievementList(A.achievement_id, B.achievement_id));
    await settle();
    assert.deepEqual(dispatched, [413, 414]);
  } finally {
    lifetime(appid, false);
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('a snapshot resolved between pop and first render can still reserve Platinum', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const snapshot = deferred();
  globalThis.SteamClient.Apps.GetMyAchievementsForApp = () => snapshot.promise;
  const appid = 420;
  try {
    use({duration: 3000});
    lifetime(appid, true);
    arrive(421, {...A, appid});
    const toast = globalThis.NotificationStore.PopNextToastNotification(0);
    assert.equal(toast.nToastDurationMS, 3000);
    snapshot.resolve(achievementList(A.achievement_id));
    await settle();
    const render = () => guarded(host.component({location: 1, group: {eType: 5, notifications: [toast]}}));
    assert.equal(render().props.achievement.completesGame, true);
    assert.equal(render().props.settings.duration, 12000);
  } finally {
    lifetime(appid, false);
    use({});
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('a snapshot after first render cannot change a displayed tier or leak a completion to a reused ID', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const snapshot = deferred();
  globalThis.SteamClient.Apps.GetMyAchievementsForApp = () => snapshot.promise;
  const appid = 430;
  try {
    lifetime(appid, true);
    const original = live(431, {...A, appid});
    snapshot.resolve(achievementList(A.achievement_id));
    await settle();
    const render = guarded(host.component({location: 1, group: {eType: 5, notifications: [original.toast]}}));
    assert.equal(render.props.achievement.completesGame, false);
    assert.equal(live(431, {...B, appid}).props.achievement.completesGame, false);
  } finally {
    lifetime(appid, false);
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('a cold snapshot gets a single retry on the next activity, even progress', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const appid = 460;
  let reads = 0;
  globalThis.SteamClient.Apps.GetMyAchievementsForApp = async () =>
    ++reads === 1 ? null : achievementList(B.achievement_id);
  try {
    lifetime(appid, true);
    await settle();
    assert.equal(reads, 1);
    live(461, {...A, ...PROGRESS, appid});
    await settle();
    assert.equal(live(462, {...B, appid}).props.achievement.completesGame, true);
    assert.equal(reads, 2);
  } finally {
    lifetime(appid, false);
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('a late achievement snapshot cannot replace the state of a restarted session', async () => {
  const first = deferred();
  const second = deferred();
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const snapshots = [first.promise, second.promise];
  globalThis.SteamClient.Apps.GetMyAchievementsForApp = () => snapshots.shift();
  const appid = 410;
  try {
    lifetime(appid, true);
    lifetime(appid, false);
    lifetime(appid, true);
    second.resolve(achievementList(B.achievement_id));
    await settle();
    first.resolve(achievementList(A.achievement_id, B.achievement_id));
    await settle();
    assert.equal(live(411, {...B, appid}).props.achievement.completesGame, true);
    lifetime(appid, false);
    assert.equal(live(412, {...A, appid}).props.achievement.completesGame, false);
  } finally {
    lifetime(appid, false);
    queue.length = 0;
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

const captureRoot = () => {
  const page = new EventTarget();
  page.hidden = false;
  return {ownerDocument: page, isConnected: true, getClientRects: () => [1]};
};

test('a host expanding between pop and render keeps both Platinum and capture within the reserved time', async () => {
  const lookup = globalThis.SteamClient.Apps.GetMyAchievementsForApp;
  const ui = require(join(out, 'node_modules/@decky/ui/index.js'));
  const appid = 419;
  const schedule = globalThis.setTimeout;
  try {
    use({duration: 3000, screenshotOnUnlock: true, trophyReveal: 'spin', ignoreReducedMotion: true});
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = async () => achievementList(A.achievement_id);
    lifetime(appid, true);
    await settle();
    delete ui.Router.WindowStore;
    arrive(419, {...A, appid});
    const toast = globalThis.NotificationStore.PopNextToastNotification(0);
    assert.equal(toast.nToastDurationMS, 3000);
    ui.Router.WindowStore = mainHost;
    const inner = guarded(host.component({location: 1, group: {eType: 5, notifications: [toast]}}));
    const classes = AchievementToast(inner.props).props.className;
    assert.match(classes, /ac-reveal ac-platinum/);
    assert.doesNotMatch(classes, /ac-celebrate/);
    const root = {...captureRoot(), parentElement: {clientHeight: 128}, classList: {contains: name => classes.split(' ').includes(name)}};
    const timers = [];
    globalThis.setTimeout = (run, ms, ...args) => {
      timers.push(ms);
      return schedule(run, ms, ...args);
    };
    inner.props.onStage('shown', root);
    assert.ok(timers.length && timers.every(ms => ms > 0 && ms < 3000), String(timers));
    inner.props.onStage('closed', root);
  } finally {
    globalThis.setTimeout = schedule;
    steam.cancelScreenshot();
    ui.Router.WindowStore = mainHost;
    lifetime(appid, false);
    use({});
    globalThis.SteamClient.Apps.GetMyAchievementsForApp = lookup;
  }
});

test('screenshots follow the visible toast and stop on close, replacement, hidden window, or opt-out', async () => {
  const slots = new Map();
  const schedule = globalThis.setTimeout;
  const cancel = globalThis.clearTimeout;
  const shots = () => globalThis.backendCalls.filter(([name]) => name === 'take_screenshot');
  const start = (id) => live(id, {...A, appid: 420}).props.onStage;
  const runCaptures = () => {
    for (const [token, run] of slots) {
      slots.delete(token);
      run();
    }
  };
  globalThis.setTimeout = (run, ms, ...args) => {
    if (ms !== 1880) return schedule(run, ms, ...args);
    const token = {};
    slots.set(token, run);
    return token;
  };
  globalThis.clearTimeout = (token) => {
    if (!slots.delete(token)) cancel(token);
  };
  const initial = shots().length;
  const warn = console.warn;
  console.warn = () => {};
  try {
    const preferences = {screenshotOnUnlock: true, duration: 3000, trophyReveal: 'spin'};
    use(preferences);
    const root = captureRoot();
    const stage = start(421);
    assert.equal(slots.size, 0, 'a pop without a visible mount does not start capture');
    stage('shown', root);
    assert.equal(slots.size, 1, 'Spin is captured once the trophy settles');
    stage('closed', root);
    assert.equal(slots.size, 0);

    const hidden = captureRoot();
    start(422)('shown', hidden);
    hidden.ownerDocument.hidden = true;
    hidden.ownerDocument.dispatchEvent(new Event('visibilitychange'));
    assert.equal(slots.size, 0);

    start(423)('shown', root);
    use({...preferences, screenshotOnUnlock: false});
    runCaptures();
    assert.equal(shots().length, initial, 'permission is rechecked even without an opt-out event');
    use(preferences);
    start(424)('shown', root);
    start(425);
    assert.equal(slots.size, 0, 'a replacement cancels the old capture');
    start(426)('shown', root);
    steam.cancelScreenshot();
    assert.equal(slots.size, 0, 'opt-out can cancel immediately');

    const current = start(427);
    current('shown', root);
    runCaptures();
    await settle();
    assert.equal(shots().length, initial + 1);
    assert.ok(globalThis.backendCalls.some(([name, data]) => name === 'toaster' && data.title === 'Screenshot failed'));
    current('closed', root);
  } finally {
    use({});
    steam.cancelScreenshot();
    console.warn = warn;
    globalThis.setTimeout = schedule;
    globalThis.clearTimeout = cancel;
  }
});

test('closing or replacing a toast stops a long clip and ignores its late playback failure', async () => {
  const assets = require(join(out, 'assets.js'));
  const name = 'sound-4-long.wav';
  globalThis.backendResults.get_asset = 'data:audio/wav;base64,AA==';
  await assets.loadAsset(name);
  use({customSound: name});
  const clips = [];
  globalThis.Audio = class {
    constructor() { this.paused = 0; this.playback = deferred(); clips.push(this); }
    play() { return this.playback.promise; }
    pause() { this.paused++; }
  };
  stockSounds.length = 0;
  const warn = console.warn;
  console.warn = () => {};
  try {
    const closed = live(431, {...A, appid: 430});
    chime(closed.toast);
    closed.props.onStage('closed', {});
    assert.equal(clips[0].paused, 1);
    clips[0].playback.reject(new Error('dismissed audio'));
    const replaced = live(432, {...B, appid: 430});
    chime(replaced.toast);
    const active = live(433, {...A, appid: 430});
    assert.equal(clips[1].paused, 1);
    clips[1].playback.reject(new Error('replaced audio'));
    chime(active.toast);
    clips[2].playback.reject(new Error('unsupported format'));
    await settle();
    assert.deepEqual(stockSounds, [433]);
    assert.equal(clips[2].paused, 1);
  } finally {
    console.warn = warn;
    delete globalThis.Audio;
    use({});
  }
});

test('startup retries a missing renderer and rolls back hooks when installation throws', async () => {
  for (const stop of uninstall.reverse()) stop();
  const boot = require(join(out, 'index.js')).default;
  const {acceptSavedSettings} = require(join(out, 'settings_persistence.js'));
  const {getCurrentSettings} = require(join(out, 'settings.js'));
  const store = globalThis.NotificationStore;
  const original = [host.component, store.PopNextToastNotification, store.BShowToast, store.PlayNotificationSound];
  const activeHooks = () => [host.component, store.PopNextToastNotification, store.BShowToast, store.PlayNotificationSound];
  const starts = [];
  const schedule = globalThis.setTimeout;
  const warn = console.warn;
  globalThis.setTimeout = (run, ms, ...args) => {
    if (ms !== 1000) return schedule(run, ms, ...args);
    starts.push(run);
    return setTimeout(() => {}, 60000);
  };
  console.warn = () => {};
  delete globalThis.__TOASTER_INSTANCE;
  let plugin;
  try {
    acceptSavedSettings({duration: 4000});
    plugin = boot();
    assert.equal(getCurrentSettings().duration, 4000, 'startup immediately applies the settings shared by the previous bundle');
    assert.deepEqual(activeHooks(), original, 'nothing hooks the unavailable renderer');
    globalThis.__TOASTER_INSTANCE = {toastPatch: {object: host}};
    Object.defineProperty(store, 'PlayNotificationSound', {value: original[3], writable: false, configurable: true});
    starts.shift()();
    assert.deepEqual(activeHooks(), original, 'failed sound hook rolled back the earlier renderer and queue patches');
    let retries = 0;
    while (starts.length && retries++ < 10) starts.shift()();
    assert.equal(starts.length, 0, 'startup retries stop after a bound');
    Object.defineProperty(store, 'PlayNotificationSound', {value: original[3], writable: true, configurable: true});
    acceptSavedSettings({duration: 5000});
    assert.ok(activeHooks().every((hook, index) => hook !== original[index]), 'a settings event recovers an exhausted startup');

    // The previous Quick Access panel can still reference another bundle's exports.
    const steamPath = join(out, 'steam.js');
    const active = require.cache[steamPath];
    delete require.cache[steamPath];
    const staleSteam = require(steamPath);
    require.cache[steamPath] = active;
    store.GetNotificationTargets = () => ({5: {proto: {fromObject: proto}}});
    store.ProcessNotification = (_target, toast) => queue.push(toast);
    use({duration: 3000});
    staleSteam.fireTestAchievement({id: 'sample', appId: 440, name: 'Test', description: '', image: '', achieved: true, globalPercent: 25, completesGame: true});
    assert.equal(show().toast.nToastDurationMS, 12000, 'a stale panel dispatches through the active completion tracker');
    assert.match(trail(10000).join('|'), /completes game true/);
  } finally {
    plugin?.onDismount();
    use({});
    delete store.ProcessNotification;
    store.GetNotificationTargets = () => ({});
    Object.defineProperty(store, 'PlayNotificationSound', {value: original[3], writable: true, configurable: true});
    globalThis.setTimeout = schedule;
    console.warn = warn;
  }
  assert.deepEqual(activeHooks(), original, 'unload removes every hook in reverse order');
  for (const retry of starts) retry();
  assert.deepEqual(activeHooks(), original, 'an already queued retry cannot reinstall after unload');
});
