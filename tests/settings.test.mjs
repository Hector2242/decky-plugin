// Settings and preset regression tests: node --test tests/ (compiles settings.ts with the project's tsc).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-settings-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [join(root, 'src/settings.ts'), '--outDir', out, '--module', 'es2020', '--target', 'es2020', '--strict', '--skipLibCheck']);
writeFileSync(join(out, 'package.json'), '{"type": "module"}');
const S = await import(join(out, 'settings.js'));

test('sanitizing twice changes nothing, whatever is stored', () => {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const junk = [undefined, null, 'x', -1e9, 1e9, NaN, Infinity, true, {}, [], 24, 5000];
  for (let i = 0; i < 5000; i++) {
    const layout = {custom: pick([true, false, 1]), height: pick(junk)};
    for (const part of S.LAYOUT_PARTS) layout[part] = {x: pick(junk), y: pick(junk), size: pick(junk), show: pick([true, 1])};
    const once = S.sanitizeSettings({
      ...pick(Object.values(S.PRESETS)),
      primaryColor: pick([undefined, '#ABC', 'red', '#123456']),
      preset: pick(['xbox', 'custom', 'user-1', 7]),
      borderRadius: pick(junk),
      layout,
      userPresets: pick([undefined, 'x', [{id: 'user-1', name: 5}, {id: 'bad'}]]),
    });
    assert.deepEqual(S.sanitizeSettings(JSON.parse(JSON.stringify(once))), once);
  }
});

test('built-in presets never change; edits become Custom or save into the user preset', () => {
  const builtIns = JSON.stringify(S.PRESETS);
  let s = S.changeSettings(S.DEFAULT_SETTINGS, {preset: 'pixel-hoth'});
  assert.equal(s.preset, 'pixel-hoth');
  s = S.changeSettings(s, {primaryColor: '#000000'});
  assert.equal(s.preset, 'custom');
  assert.equal(JSON.stringify(S.PRESETS), builtIns);
  s = S.addUserPreset(s, 'Mine');
  const id = s.preset;
  s = S.changeSettings(s, {glowEnabled: false});
  assert.equal(s.preset, id);
  assert.equal(s.userPresets[0].glowEnabled, false);
  const back = S.changeSettings(s, {preset: 'pixel-hoth'});
  assert.equal(back.preset, 'pixel-hoth');
  assert.equal(back.layout.custom, false);
  const deleted = S.deleteUserPreset(s, id);
  assert.equal(deleted.preset, 'custom');
  assert.equal(deleted.userPresets.length, 0);
});

test('a stored built-in preset with a missing color stays that preset', () => {
  const {primaryColor, ...rest} = S.PRESETS.xbox;
  assert.equal(S.sanitizeSettings({...rest, preset: 'xbox'}).preset, 'xbox');
  assert.equal(primaryColor.toLowerCase(), S.sanitizeSettings({}).primaryColor);
});

test('the old Pill radius becomes a real capsule and presets stay capped', () => {
  assert.equal(S.sanitizeSettings({borderRadius: 24}).borderRadius, 999);
  let s = S.DEFAULT_SETTINGS;
  for (let i = 0; i < 25; i++) s = S.addUserPreset(s, `p${i}`);
  assert.equal(s.userPresets.length, S.MAX_USER_PRESETS);
});

test('trophy images per tier and file names on buttons', () => {
  const s = S.sanitizeSettings({trophyImages: {gold: 'trophy-1-My cup.png', silver: '../x.png', bronze: 5}});
  assert.deepEqual(s.trophyImages, {bronze: '', silver: '', gold: 'trophy-1-My cup.png', platinum: ''});
  assert.equal(S.assetLabel(s.trophyImages.gold), 'My cup.png');
  assert.equal(S.assetLabel('sound-12.mp3'), 'sound-12.mp3');
});

test('the platinum celebration needs tiers, a reveal and the unlock that completes the game', () => {
  const completing = {achieved: true, completesGame: true};
  const on = (patch, achievement = completing) => S.celebratesPlatinum(S.sanitizeSettings({...S.DEFAULT_SETTINGS, ...patch}), achievement);
  assert.equal(on({trophyReveal: 'trophy'}), true);
  assert.equal(on({trophyReveal: 'blood'}), true);
  assert.equal(on({trophyReveal: 'off'}), false);
  assert.equal(on({rarityEffects: false}), false);
  assert.equal(on({}, {achieved: false, completesGame: true}), false);
  assert.equal(on({}, {achieved: true}), false);
});

test('long labels and preset names are cut by whole characters, and once', () => {
  const s = S.sanitizeSettings({
    labels: {gold: 'x'.repeat(S.MAX_LABEL - 1) + '😀!'},
    userPresets: [
      {id: 'user-1', name: 'y'.repeat(S.MAX_PRESET_NAME - 1) + '😀!'},
      {id: 'user-2', name: 'z'.repeat(S.MAX_PRESET_NAME - 1) + ' tail'},
    ],
  });
  assert.equal(s.labels.gold, 'x'.repeat(S.MAX_LABEL - 1) + '😀');
  assert.equal(s.userPresets[0].name, 'y'.repeat(S.MAX_PRESET_NAME - 1) + '😀');
  assert.equal(s.userPresets[1].name, 'z'.repeat(S.MAX_PRESET_NAME - 1));
  assert.deepEqual(S.sanitizeSettings(JSON.parse(JSON.stringify(s))), s);
});

test('a custom layout never lets the icon or badge hang out of a short card', () => {
  // Size and card height used to be clamped apart: an 80px icon on a 48px card ran 34px past its bottom.
  for (const height of [48, 56, 64, 72, 88]) {
    for (const size of [24, 44, 60, 80, 500]) {
      const {layout} = S.sanitizeSettings({layout: {custom: true, height, icon: {x: 0, y: 40, size}, badge: {x: 0, y: 40, size}}});
      for (const part of ['icon', 'badge']) {
        assert.ok(layout[part].y + layout[part].size <= layout.height - 4, `${part} ${size} on a ${height}px card: ${JSON.stringify(layout[part])}`);
      }
      assert.deepEqual(S.sanitizeSettings({layout}).layout, layout, 'and it stays put');
    }
  }
  assert.equal(S.sanitizeSettings({layout: {custom: true, height: 88, icon: {size: 80}}}).layout.icon.size, 80, 'a tall card keeps a large icon');
});

test('the trophy glow is a whitelisted preference that presets leave alone, and the backend has the same keys', () => {
  assert.equal(S.DEFAULT_SETTINGS.tierGlow, 'classic');
  assert.equal(S.sanitizeSettings({tierGlow: 'neon'}).tierGlow, 'classic');
  for (const level of ['off', 'subtle', 'classic', 'brilliant']) assert.equal(S.sanitizeSettings({tierGlow: level}).tierGlow, level);
  let s = S.changeSettings(S.DEFAULT_SETTINGS, {tierGlow: 'brilliant'});
  assert.equal(s.preset, S.DEFAULT_SETTINGS.preset, 'changing it does not turn a built-in preset into Custom');
  s = S.changeSettings(s, {preset: 'playstation'});
  assert.equal(s.tierGlow, 'brilliant');
  s = S.addUserPreset(s, 'Mine');
  assert.ok(!('tierGlow' in s.userPresets[0]));
  assert.equal(S.sanitizeSettings(JSON.parse(JSON.stringify(s))).tierGlow, 'brilliant', 'survives a save and a reload');
  // Icon Light Trace: on unless switched off, a preference like the glow.
  assert.equal(S.DEFAULT_SETTINGS.iconTrace, true);
  assert.equal(S.sanitizeSettings({iconTrace: 'no'}).iconTrace, true);
  s = S.changeSettings(s, {iconTrace: false});
  assert.equal(S.sanitizeSettings(JSON.parse(JSON.stringify(s))).iconTrace, false, 'survives a save and a reload');
  assert.ok(!('iconTrace' in s.userPresets[0]));
  assert.equal(S.changeSettings(s, {preset: 'playstation'}).iconTrace, false, 'a preset does not switch it back on');
  // main.py keeps only the keys it knows: a key missing there is lost on every save.
  const python = readFileSync(new URL('../main.py', import.meta.url), 'utf8');
  const from = python.indexOf('\nDEFAULT_SETTINGS');
  const block = python.slice(from, python.indexOf('\n}\n', from));
  const keys = [...block.matchAll(/^    "(\w+)":/gm)].map(([, key]) => key);
  assert.deepEqual(keys.sort(), Object.keys(S.DEFAULT_SETTINGS).sort());
});
