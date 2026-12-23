// The Quick Access preview's replay policy: node --test tests/ (compiles preview_replay.ts with the project's tsc).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {test} from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'ac-replay-'));
execFileSync(join(root, 'node_modules/.bin/tsc'), [join(root, 'src/preview_replay.ts'), '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--strict', '--skipLibCheck']);
const {nextReplay, REPLAY_QUIET_MS} = createRequire(import.meta.url)(join(out, 'preview_replay.js'));

test('a single change replays at once; a held slider replays once, not on every step', () => {
  let state = {key: 'a', look: 'a', at: 0};
  // One change after a quiet spell: the preview is remounted with it.
  state = nextReplay(state, 'b', 5000);
  assert.equal(state.key, 'b');
  // Steps of a held slider, 100 ms apart: the mounted toast is kept (it shows each step without replaying).
  for (const [look, at] of [['c', 5100], ['d', 5200], ['e', 5300]]) {
    state = nextReplay(state, look, at);
    assert.equal(state.key, 'b', look);
    assert.equal(state.look, look);
  }
  // Seeing the same look again (a re-render) changes nothing, so the quiet spell is counted from the last change.
  assert.equal(nextReplay(state, 'e', 5400), state);
  // The next change after the slider was let go replays at once again.
  state = nextReplay({...state, key: state.look}, 'f', 5300 + REPLAY_QUIET_MS + 1);
  assert.equal(state.key, 'f');
});
