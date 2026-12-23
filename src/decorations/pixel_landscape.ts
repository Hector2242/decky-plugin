/** Small, crisp SVG tiles. Merge each horizontal run of like pixels so a
 * repeating landscape or a strip of frames still costs one background. */
export function tile(rows: string[], palette: Record<string, string>): string {
  const paths = new Map<string, string>();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const start = x;
      const color = palette[row[x++]];
      while (row[x] === row[start]) x++;
      if (color) {
        const run = `M${start} ${y}h${x - start}v1h-${x - start}Z`;
        paths.set(color, (paths.get(color) ?? '') + run);
      }
    }
  });
  const art = [...paths]
    .map(([color, path]) => `<path fill="${color}" d="${path}"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${art}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** One 292px loop, with the bottom right anchored to the edge of the card. */
export function landscape(
  palette: Record<string, string>,
  paint: (x: number, height: number) => string,
): string {
  const rows = Array.from({length: 12}, (_, y) =>
    Array.from({length: 146}, (_, x) => paint(145 - x, 12 - y)).join(''),
  );
  return `right bottom / 292px 24px repeat-x ${tile(rows, palette)}`;
}
