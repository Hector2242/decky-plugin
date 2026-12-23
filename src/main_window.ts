/**
 * @fileoverview CSS for Steam's main window: the achievements page theme and
 * the larger toast window.
 */

import {Router, achievementClasses} from '@decky/ui';

import {
  type ThemeSettings,
  hexToRgbTriplet,
  relativeLuminance,
  sanitizeSettings,
} from './settings';
import {ICON_RADIUS} from './toast';

const CSS_CLASS_PATTERN = /^[A-Za-z0-9_-]+$/;
const STYLE_ID = 'achievement-customizer-main';

function classSelector(name: string | undefined): string | null {
  return name && CSS_CLASS_PATTERN.test(name) ? `.${name}` : null;
}

function rowBackground(settings: ThemeSettings): string {
  if (settings.bannerStyle === 'solid') return settings.primaryColor;
  if (settings.bannerStyle === 'glass') {
    return `rgb(${hexToRgbTriplet(settings.primaryColor)} / 0.8)`;
  }
  return `linear-gradient(135deg, ${settings.primaryColor}, ${settings.secondaryColor})`;
}

// Choose a readable foreground across the entire row. Where a custom
// gradient spans both extremes, put a local shadow behind Steam's type.
function rowTextCss(row: string, settings: ThemeSettings): string {
  const levels = [settings.primaryColor];
  if (settings.bannerStyle === 'gradient') levels.push(settings.secondaryColor);
  const brightness = levels.map(relativeLuminance);
  const darkest = Math.min(...brightness);
  const brightest = Math.max(...brightness);
  const light = darkest > 0.18;
  const custom = relativeLuminance(settings.textColor);
  const foreground = light
    ? (darkest + 0.05) / (custom + 0.05) >= 4.5
      ? settings.textColor
      : '#11151a'
    : '#ffffff';
  return `
    ${row} { color: ${foreground} !important; }
    ${row} :is(h1,h2,h3,h4,p,span) { color: inherit; }
    ${!light && brightest > 0.18 ? `${row} { text-shadow: 0 1px 2px #000, 0 0 4px #000 !important; }` : ''}`;
}

// Themes the achievements list to match the toast. Class names come from
// Steam's CSS module map; when a key is missing that rule is skipped rather
// than guessed.
function buildAchievementPageCss(rawSettings: ThemeSettings): string {
  const settings = sanitizeSettings(rawSettings);
  const row = classSelector(achievementClasses?.AchievementListItemBase);
  const image = classSelector(achievementClasses?.ImageContainer);
  const unlock = classSelector(achievementClasses?.UnlockContainer);
  const date = classSelector(achievementClasses?.UnlockDate);
  if (!row) return '';

  const accent = hexToRgbTriplet(settings.accentColor);
  const radius = ICON_RADIUS[settings.iconShape];
  const imageCss = image
    ? `
      ${image} {
        border-radius: ${radius} !important;
        border: ${settings.iconBorder ? `2px solid ${settings.accentColor}` : 'none'} !important;
        box-shadow: ${settings.glowEnabled ? `0 0 9px rgb(${accent} / 0.35)` : 'none'} !important;
        overflow: hidden !important;
      }
      ${image} img { border-radius: ${radius} !important; }`
    : '';
  const labels = [unlock, date].filter((selector) => selector !== null);
  const labelCss =
    labels.length > 0
      ? `
      ${labels.join(', ')} {
        color: inherit !important;
        font-weight: 600 !important;
      }`
      : '';
  const unlockedCss = unlock
    ? `
      ${row}:has(${unlock}) {
        border-color: ${settings.accentColor} !important;
        box-shadow: inset 3px 0 rgb(${accent} / .7);
      }`
    : '';

  return `
    ${row} {
      background: ${rowBackground(settings)} !important;
      border: 1px solid rgb(${accent} / 0.3) !important;
      border-radius: ${settings.borderRadius}px !important;
      margin-bottom: 8px !important;
      transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
    }
    ${rowTextCss(row, settings)}
    ${row}:hover, ${row}.gpfocus {
      border-color: ${settings.accentColor} !important;
      outline: 2px solid currentColor !important;
      outline-offset: -3px;
      box-shadow: ${settings.glowEnabled ? `0 0 12px rgb(${accent} / 0.38)` : 'none'} !important;
    }
    ${imageCss}
    ${labelCss}
    ${unlockedCss}
    ${motionOnly(
      `
      ${row} { transition: border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease !important; }
      ${row}:hover, ${row}.gpfocus { transform: scale(1.008) !important; }`,
      settings,
    )}
  `;
}

// Steam's Reduce Motion reaches the main window as prefers-reduced-motion, so
// the focused row stays still when the user requests less motion.
function motionOnly(css: string, settings: ThemeSettings): string {
  return settings.ignoreReducedMotion
    ? css
    : `@media (prefers-reduced-motion: no-preference) {${css}}`;
}

/**
 * Returns the Gamepad UI main window's document, or null before it exists.
 *
 * It is a separate document from the shared context this plugin runs in, but
 * same-origin, and Steam exposes it through the window store. Writing the
 * `<style>` directly is synchronous and can be checked again whenever it
 * matters, which survives Steam recreating the window.
 */
export function mainDocument(): Document | null {
  try {
    return (
      Router.WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow
        ?.document ?? null
    );
  } catch {
    return null;
  }
}

let pageSettings: ThemeSettings | undefined;
let pageCss = '';
let pageDocument: Document | null = null;

/** Apply both sets of rules, retrying while Steam's window is loading. */
export function ensureMainWindowCss(
  settings: ThemeSettings,
  popupCss: string,
): boolean {
  const windowDocument = mainDocument();
  if (!windowDocument?.head) return false;
  if (
    settings !== pageSettings ||
    pageDocument !== windowDocument ||
    !pageCss
  ) {
    pageSettings = settings;
    pageDocument = windowDocument;
    pageCss = buildAchievementPageCss(settings);
  }
  const currentCss = pageCss + popupCss;
  let style: HTMLElement | null = windowDocument.getElementById(STYLE_ID);
  if (!currentCss.trim()) {
    style?.remove();
    return false;
  }
  if (!style) {
    style = windowDocument.createElement('style');
    style.id = STYLE_ID;
    windowDocument.head.appendChild(style);
  }
  if (style.textContent !== currentCss) style.textContent = currentCss;
  return !!popupCss;
}

/** Removes the plugin's main-window CSS and forgets it. */
export function removeMainWindowCss(): void {
  pageCss = '';
  pageSettings = undefined;
  pageDocument = null;
  mainDocument()?.getElementById(STYLE_ID)?.remove();
}
