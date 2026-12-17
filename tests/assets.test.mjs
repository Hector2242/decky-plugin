// Imported files stay loaded while they are in use: node --test tests/ (compiles assets.ts with the project's tsc).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-assets-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [join(root, 'src/assets.ts'), '--outDir', out, '--module', 'es2020', '--target', 'es2020', '--strict', '--skipLibCheck', '--moduleResolution', 'node']);
writeFileSync(join(out, 'package.json'), '{"type": "module"}');
// The backend call and React, as far as assets.ts uses them.
for (const [name, source] of [
  ['@decky/api', 'export const callable = () => async (name) => `data:${name}`;'],
  ['react', 'export const useEffect = () => {}; export const useState = (value) => [value, () => {}];'],
]) {
  mkdirSync(join(out, 'node_modules', name), {recursive: true});
  writeFileSync(join(out, 'node_modules', name, 'package.json'), '{"type": "module", "main": "index.js"}');
  writeFileSync(join(out, 'node_modules', name, 'index.js'), source);
}
const A = await import(join(out, 'assets.js'));

test('switching between two presets never drops a file the current one uses', async () => {
  const files = (preset) => [1, 2, 3, 4, 5].map((n) => `${preset}-${n}.png`);
  // What index.tsx does on every settings change: all of a look's files at once.
  const preload = (preset) => Promise.all(files(preset).map((name) => A.loadAsset(name)));
  for (const preset of ['a', 'b', 'a', 'c', 'a', 'b']) {
    await preload(preset);
    assert.deepEqual(files(preset).map((name) => A.assetUrl(name)), files(preset).map((name) => `data:${name}`), preset);
  }
});
