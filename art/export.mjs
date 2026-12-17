// Exports platinum_fx.aseprite to the sprite sheet the plugin embeds:
//   node art/export.mjs          (ASEPRITE=/path/to/aseprite if it is not on PATH)
// Writes art/platinum_fx.png and .json (the sheet and its frame times) and
// src/platinum_fx.ts (the same, inlined for the bundle). Frame 1 of the sprite
// must stay empty: animations rest on it.
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const COLUMNS = 5;
const steam = join(homedir(), '.local/share/Steam/steamapps/common/Aseprite/aseprite');
const aseprite = process.env.ASEPRITE || (existsSync(steam) ? steam : 'aseprite');

const source = join(here, 'platinum_fx.aseprite');
execFileSync(aseprite, ['-b', '--script-param', `file=${source}`, '--script', join(here, 'check_fx.lua')], {stdio: 'inherit'});

const sheet = join(here, 'platinum_fx.png');
const data = join(here, 'platinum_fx.json');
execFileSync(aseprite, [
  '-b', source,
  '--sheet', sheet, '--data', data, '--format', 'json-array',
  '--sheet-type', 'rows', '--sheet-columns', String(COLUMNS), '--list-tags',
]);

const {frames, meta} = JSON.parse(readFileSync(data, 'utf8'));
const size = frames[0].frame.w;
if (frames.some(({frame}) => frame.w !== size || frame.h !== size)) {
  throw new Error('every frame must be the same square');
}
const rows = Math.ceil(frames.length / COLUMNS);
const tags = meta.frameTags.map(
  ({name, from, to}) =>
    `  ${name}: {from: ${from}, durations: [${frames
      .slice(from, to + 1)
      .map(({duration}) => duration)
      .join(', ')}]},`,
);
const png = readFileSync(sheet).toString('base64');
writeFileSync(
  join(here, '../src/platinum_fx.ts'),
  `/**
 * @fileoverview The platinum celebration's effect frames, drawn in Aseprite:
 * art/platinum_fx.aseprite, exported by art/export.mjs. Edit the sprite and
 * export again rather than this file.
 */

/** Frames across the sheet; frame 0 is empty. */
export const FX_COLUMNS = ${COLUMNS};
/** Rows of frames in the sheet. */
export const FX_ROWS = ${rows};
/** A frame's side in the sheet's own pixels, drawn at half that in CSS px. */
export const FX_FRAME = ${size};

/** Each animation's first frame and its frames' times in ms. */
export const FX_TAGS = {
${tags.join('\n')}
} as const;

/** The sheet as a PNG. */
export const FX_SHEET =
  'data:image/png;base64,${png}';
`,
);
console.log(`${frames.length} frames, ${COLUMNS}x${rows}, ${Math.round(png.length / 1024)} KB inlined`);
