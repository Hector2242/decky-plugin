import {
  type LayoutPart,
  type Decoration,
  type ToastLayout,
  CARD_BORDER,
  LAYOUT_PARTS,
  SIZE_RANGE,
  partBox,
  partContentWidth,
  sanitizeLayout,
} from './settings';

export function editorPartBox(
  layout: ToastLayout,
  part: LayoutPart,
  decoration: Decoration,
) {
  const box = partBox(layout, part);
  if (part === 'title' || part === 'desc') {
    box.width = partContentWidth(box.width, decoration);
  }
  return box;
}

export function overlappingParts(layout: ToastLayout, decoration: Decoration) {
  const shown = LAYOUT_PARTS.filter((part) => layout[part].show);
  const boxes = shown.map((part) => editorPartBox(layout, part, decoration));
  const overlapping = new Set<LayoutPart>();
  boxes.forEach((box, index) => {
    if (!box.width) return;
    for (let otherIndex = index + 1; otherIndex < boxes.length; otherIndex++) {
      const other = boxes[otherIndex];
      if (
        other.width &&
        box.left < other.left + other.width &&
        other.left < box.left + box.width &&
        box.top < other.top + other.height &&
        other.top < box.top + box.height
      ) {
        overlapping.add(shown[index]);
        overlapping.add(shown[otherIndex]);
      }
    }
  });
  return overlapping;
}

/** Fits visible text into rows beside the icon, preserving sizes that fit. */
export function fitLayoutRows(layout: ToastLayout): ToastLayout {
  const fit = sanitizeLayout({...layout, custom: true});
  const rows: LayoutPart[][] = [['badge', 'label'], ['title'], ['desc']];
  const shown = rows
    .map((row) => row.filter((part) => fit[part].show))
    .filter((row) => row.length > 0);
  const innerHeight = fit.height - 2 * CARD_BORDER;
  const evenUp = (value: number) => 2 * Math.ceil(value / 2);
  const rowHeights = () =>
    shown.map((row) =>
      evenUp(Math.max(...row.map((part) => partBox(fit, part).height))),
    );
  let total = rowHeights().reduce((sum, height) => sum + height, 0);
  while (total > innerHeight) {
    const reducible = shown
      .flat()
      .filter((part) => fit[part].size > SIZE_RANGE[part][0]);
    if (!reducible.length) break;
    const tallest = reducible.reduce((a, b) =>
      partBox(fit, a).height >= partBox(fit, b).height ? a : b,
    );
    fit[tallest].size -= tallest === 'badge' ? 2 : 1;
    total = rowHeights().reduce((sum, height) => sum + height, 0);
  }
  const rowGap = total + 2 * (shown.length - 1) <= innerHeight ? 2 : 0;
  const groupHeight = total + rowGap * (shown.length - 1);
  const center = (height: number) => 2 * Math.floor((innerHeight - height) / 4);
  fit.icon.x = 12;
  fit.icon.y = center(fit.icon.size);
  const left = fit.icon.x + fit.icon.size + 12;
  let y = center(groupHeight);
  const heights = rowHeights();
  shown.forEach((row, index) => {
    let x = left;
    for (const part of row) {
      fit[part].x = x;
      fit[part].y = y;
      if (part === 'badge') x += fit.badge.size + 6;
    }
    y += heights[index] + rowGap;
  });
  return sanitizeLayout(fit);
}
