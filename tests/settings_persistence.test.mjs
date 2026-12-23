import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import ts from 'typescript';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-persistence-'));
for (const name of ['settings', 'settings_persistence', 'editor_layout']) {
  const source = readFileSync(join(root, 'src', `${name}.ts`), 'utf8');
  const {outputText} = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  });
  writeFileSync(join(out, `${name}.js`), outputText);
}
mkdirSync(join(out, 'node_modules/@decky/api'), {recursive: true});
writeFileSync(
  join(out, 'node_modules/@decky/api/index.js'),
  'exports.callable = () => async () => {};',
);
const require = createRequire(import.meta.url);
const {createSettingsOwner} = require(join(out, 'settings_persistence.js'));
const {changeSettings, DEFAULT_SETTINGS, sanitizeLayout} = require(
  join(out, 'settings.js'),
);
const {fitLayoutRows, overlappingParts} = require(
  join(out, 'editor_layout.js'),
);

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return {promise, resolve};
};

test('a failed disk write keeps the draft and merges later edits into a retry', async (t) => {
  t.mock.method(console, 'error', () => {});
  const patches = [];
  const owner = createSettingsOwner(
    async () => DEFAULT_SETTINGS,
    async (patch) => {
      patches.push(patch);
      return patches.length > 1;
    },
  );
  owner.editSettings((current) => changeSettings(current, {duration: 12000}));
  assert.equal(await owner.flushSettings(), false);
  assert.equal(owner.getSettingsSnapshot().status, 'failed');
  assert.equal(owner.getSettingsSnapshot().settings.duration, 12000);
  owner.editSettings((current) =>
    changeSettings(current, {screenshotOnUnlock: true}),
  );
  assert.equal(await owner.flushSettings(), true);
  assert.equal(owner.getSettingsSnapshot().status, 'saved');
  assert.deepEqual(patches, [
    {duration: 12000},
    {duration: 12000, screenshotOnUnlock: true},
  ]);
});

test('alternating panel and editor edits coalesce without waiting for a save echo', async () => {
  const firstWrite = deferred();
  const patches = [];
  let stored = DEFAULT_SETTINGS;
  const owner = createSettingsOwner(
    async () => stored,
    async (patch) => {
      patches.push(patch);
      if (patches.length === 1) await firstWrite.promise;
      stored = {...stored, ...patch};
      owner.acceptSavedSettings(stored);
      return true;
    },
  );
  owner.editSettings((current) => changeSettings(current, {duration: 8000}));
  const writing = owner.flushSettings();
  await Promise.resolve();
  owner.editSettings((current) =>
    changeSettings(current, {
      layout: {...current.layout, custom: true, height: 64},
    }),
  );
  owner.editSettings((current) => changeSettings(current, {duration: 10000}));
  assert.equal(owner.getSettingsSnapshot().settings.duration, 10000);
  assert.equal(patches.length, 1);
  firstWrite.resolve();
  assert.equal(await writing, true);
  assert.equal(patches.length, 2);
  assert.equal(stored.duration, 10000);
  assert.equal(stored.layout.height, 64);
  assert.equal(stored.preset, 'custom');
});

test('a backend read started before a newer settings event cannot replace it', async () => {
  const read = deferred();
  const owner = createSettingsOwner(
    () => read.promise,
    async () => true,
  );
  const reading = owner.loadSettings();
  owner.acceptSavedSettings({...DEFAULT_SETTINGS, duration: 13000});
  read.resolve(DEFAULT_SETTINGS);
  await reading;
  assert.equal(owner.getSettingsSnapshot().settings.duration, 13000);
});

test('fitting a minimum-height layout clears collisions without hiding parts', () => {
  for (const descriptionLines of [1, 2]) {
    const short = sanitizeLayout({
      ...DEFAULT_SETTINGS.layout,
      height: 48,
      descriptionLines,
    });
    const fitted = fitLayoutRows(short);
    assert.equal(fitted.height, 48);
    assert.equal(fitted.descriptionLines, descriptionLines);
    assert.deepEqual([...overlappingParts(fitted, 'sky-night')], []);
    assert.equal(fitted.desc.show, true);
  }
});
