/**
 * @fileoverview The achievement toast: one component and one CSS builder for
 * live, test and preview toasts.
 */

import {
  type CSSProperties,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {useAsset} from './assets';
import {
  DecorationLayer,
  decorationBackground,
  decorationCss,
  hasDecorationBackground,
} from './decorations';
import {cupLightCss, isCupTier} from './cup_light';
import {
  type MotionParts,
  motionCss,
  revealCss,
  RETRO_PROGRESS_MS,
} from './motion';
import {PLATINUM_MOTION} from './motion_platinum';
import {RELEASED_MOTION} from './motion_released';
import {
  PlatinumEffects,
  type PlatinumStage,
  PLATINUM_MIN_MS,
  platinumCss,
  platinumTokens,
} from './platinum';
import {
  type EntranceStyle,
  type IconShape,
  type TierGlow,
  type LayoutPart,
  type ThemeSettings,
  type ToastLayout,
  CARD_BORDER,
  CARD_WIDTH,
  PRESETS,
  celebratesPlatinum,
  hexToRgbTriplet,
  isLightColor,
  lineHeight,
  partBox,
  partContentWidth,
  sceneInset,
  sanitizeSettings,
} from './settings';
import {
  CHALICE_CSS,
  CHALICE_GLINT_CSS,
  CUP_CSS,
  TIER_SHADES,
  TrophyIcon,
} from './trophy_icon';

/** What a toast shows, read from Steam's notification or a sample. */
export interface ToastAchievement {
  appId: number;
  id: string;
  name: string;
  description: string;
  image: string;
  achieved: boolean;
  /** Global unlock percentage, 0-100. Zero or negative means unknown. */
  globalPercent: number;
  progress?: {min: number; current: number; max: number};
  /** This unlock was the game's last locked achievement. */
  completesGame?: boolean;
}

/** Reserve the full stage only when the long ceremony actually runs. */
export function displayDuration(
  settings: ThemeSettings,
  achievement: Pick<ToastAchievement, 'achieved' | 'completesGame'>,
  reduceMotion: boolean,
): number {
  const full = !reduceMotion || settings.ignoreReducedMotion;
  return full && celebratesPlatinum(settings, achievement)
    ? Math.max(settings.duration, PLATINUM_MIN_MS)
    : settings.duration;
}

/** How Steam laid out the toast window around the chosen position. */
export interface ToastEdge {
  /** In game the window reaches past the screen edge. */
  inGame: boolean;
  /** Steam's left-side popup (left: 0; right: 20px) instead of the right one. */
  mirrored: boolean;
}

/** No tier, or the trophy tier an unlock earned. */
export type RarityTier = 'none' | 'bronze' | 'silver' | 'gold' | 'platinum';

interface AchievementToastProps {
  achievement: ToastAchievement;
  settings: ThemeSettings;
  /**
   * "live" positions the card inside Steam's toast popup and plays the exit;
   * "preview" flows inline.
   */
  mode: 'live' | 'preview';
  /**
   * Reads how Steam laid out the toast window, or null when its classes are
   * unknown and the chosen position could not be applied. Live toasts only.
   */
  edgeOf?: (root: HTMLElement) => ToastEdge | null;
  onActivate?: () => void;
  /** Called at each stage of a live toast's life, with its root element. */
  onStage?: (stage: ToastStage, root: HTMLElement) => void;
}

/**
 * A live toast's stages: `shown` once its window is sized and visible,
 * `revealed` when its trophy reveal has ended, `closed` when taken down.
 */
export type ToastStage = 'shown' | 'revealed' | 'closed';

// The standard layout as the celebration's stage: a 48px icon centred 38px
// from the card's left edge (border, padding, half the icon; motion.ts has the
// same in --ac-disc-x), the words 12px after it, the card as tall as the icon
// and its padding make it.
const STANDARD_STAGE = {
  iconSize: 48,
  homeX: CARD_WIDTH / 2 - 38,
  homeY: 0,
  cardHeight: 72,
  textX: CARD_WIDTH / 2 - 74,
};

/** Corner radius of the achievement icon for each icon shape. */
export const ICON_RADIUS: Record<IconShape, string> = {
  circle: '50%',
  rounded: '8px',
  square: '0px',
};

/**
 * The trophy tier of an achievement: PlayStation-like cutoffs on the share of
 * players who have it. Platinum is only for the unlock that completes the
 * game (100%).
 */
export function rarityTier(
  achievement: ToastAchievement,
  enabled: boolean,
): RarityTier {
  const {globalPercent} = achievement;
  if (!enabled) return 'none';
  if (achievement.achieved && achievement.completesGame) return 'platinum';
  if (!(globalPercent > 0)) return 'none';
  if (globalPercent < 15) return 'gold';
  if (globalPercent < 50) return 'silver';
  return 'bronze';
}

/** The built-in text above the title of each tier's unlock. */
export const UNLOCK_LABEL: Record<RarityTier, string> = {
  none: 'Achievement unlocked',
  bronze: 'Bronze trophy',
  silver: 'Silver trophy',
  gold: 'Gold trophy',
  platinum: 'Platinum trophy',
};

// Short enough to sit whole beside the widest rarity pill.
const PROGRESS_LABEL = 'Progress';

function formatPercent(percent: number): string {
  if (percent < 0.1) return '<0.1%';
  // Rounded down so the shown number never crosses its tier's limit; the
  // epsilon absorbs float noise such as 2.2999999.
  return percent < 10
    ? `${(Math.floor(percent * 10 + 1e-6) / 10).toFixed(1)}%`
    : `${Math.floor(percent + 1e-6)}%`;
}

function formatCount(count: number): string {
  return count.toLocaleString(undefined, {
    maximumFractionDigits: Number.isInteger(count) ? 0 : 1,
  });
}

// Steam's achievement trophy: an eight-point badge with a round hole, its
// ribbon tails and a base.
const BADGE_PATH =
  'M21.5 6L26 10.5H32.5V17L37 21.5L32.5 26V32.5H26L21.5 37L17 32.5H10.5V26L6 21.5L10.5 17V10.5H17ZM28.5 21.5A7 7 0 1 0 14.5 21.5A7 7 0 1 0 28.5 21.5ZM12 38H16L19.5 48H15.5ZM27 38H31L27.5 48H23.5ZM12 51H31L33 54H10Z';

function Badge() {
  return (
    <svg viewBox="6 6 31 48" aria-hidden="true">
      <path d={BADGE_PATH} fillRule="evenodd" />
    </svg>
  );
}

// Gold and platinum pulse a brighter glow over the card's own (from 900 ms):
// fading a layer runs on the GPU, while animating box-shadow repaints the card
// every frame.
const PULSE_LAYER = `
  content: "";
  position: absolute;
  inset: -2px;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;`;

function backgroundCss(settings: ThemeSettings, released: boolean): string {
  const scene = decorationBackground(settings.decorativeElements, released);
  if (scene) return `background: ${scene};`;
  // Tie the finish to the palette so changing the shape, an entrance or
  // saving a personal copy never silently switches the backdrop.
  const matches = (palette: typeof PRESETS.xbox) =>
    settings.primaryColor.toLowerCase() ===
      palette.primaryColor.toLowerCase() &&
    settings.secondaryColor.toLowerCase() ===
      palette.secondaryColor.toLowerCase();
  if (settings.bannerStyle === 'solid') {
    if (!released && matches(PRESETS.steam)) {
      return `background:
        linear-gradient(90deg, var(--ac-accent) 3px, transparent 3px),
        linear-gradient(115deg, #66c0f414 24%, transparent 24.4%),
        var(--ac-primary);`;
    }
    return 'background: var(--ac-primary);';
  }
  if (settings.bannerStyle === 'glass') {
    return `
      background: rgb(var(--ac-primary-rgb) / 0.8);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);`;
  }
  if (!released) {
    // Each motif stays at the edge. Static gradients add no moving layers.
    if (matches(PRESETS.xbox)) {
      return `background:
        radial-gradient(circle at 104% 112%, #9ffe7324 12%, transparent 12.5% 16%, #9ffe731c 16.5% 17%, transparent 17.5% 22%, #9ffe731c 22.5% 23%, transparent 23.5%),
        linear-gradient(135deg, var(--ac-primary), var(--ac-secondary));`;
    }
    if (matches(PRESETS.playstation)) {
      return `background:
        radial-gradient(ellipse 88% 78% at 79% 160%, #0685deaa 83%, #53c9ff99 84%, transparent 86%),
        radial-gradient(ellipse 78% 94% at 106% 145%, #0685de40 80%, #53c9ff66 81%, transparent 83%),
        linear-gradient(135deg, var(--ac-primary), var(--ac-secondary));`;
    }
    if (matches(PRESETS.nintendo)) {
      return `background:
        radial-gradient(circle at right 17px bottom 30px, #fff9 2px, transparent 2.5px),
        radial-gradient(circle at right 25px bottom 22px, #fff9 2px, transparent 2.5px),
        linear-gradient(105deg, transparent 86%, #ff526340 86.4%),
        linear-gradient(135deg, var(--ac-primary), var(--ac-secondary) 78%);`;
    }
    if (matches(PRESETS.gold)) {
      return `background:
        linear-gradient(130deg, transparent 84%, #ffd16a66 84.5%, transparent 85% 87%, #ffd16a66 87.5%, #ffca4520 88%),
        radial-gradient(ellipse 50% 135% at 2% 0%, #d6993244, transparent),
        linear-gradient(135deg, var(--ac-primary), var(--ac-secondary));`;
    }
    if (matches(PRESETS.midnight)) {
      return `background:
        radial-gradient(circle at right 17px bottom 27px, #210838 7px, transparent 7.8px),
        radial-gradient(circle at right 20px bottom 25px, #d097f6 8px, #b360f345 8.6px, transparent 15px),
        radial-gradient(circle at right 35px bottom 31px, #ecceff 1px, transparent 1.5px),
        radial-gradient(circle at right 43px bottom 20px, #c583ffa8 1px, transparent 1.5px),
        radial-gradient(ellipse 46% 130% at 108% 130%, #d853ff88, #43148155 63%, transparent),
        radial-gradient(ellipse 70% 90% at 8% -38%, #660fae88, transparent),
        linear-gradient(135deg, var(--ac-primary), var(--ac-secondary));`;
    }
  }
  return 'background: linear-gradient(135deg, var(--ac-primary), var(--ac-secondary));';
}

function rarityCss(tier: RarityTier, settings: ThemeSettings): MotionParts {
  if (tier === 'none') {
    // Without a tier the accent is a border color, which may be too
    // close to the card to carry small type. Keep it on the border.
    if (settings.decorativeElements === 'pixel-hoth')
      return {always: '', full: '', reduced: ''};
    const grounds = [settings.primaryColor, settings.secondaryColor].map(rgbOf);
    const worst = (hex: string) =>
      Math.min(...grounds.map((ground) => contrastOf(rgbOf(hex), ground)));
    const accent = worst(settings.accentColor);
    const useTitle =
      accent < LABEL_CONTRAST && worst(settings.textColor) > accent;
    return {
      always: `${useTitle ? '.ac-toast .ac-eyebrow { color: var(--ac-text); }' : ''}
        .ac-toast .ac-pill.ac-pct { opacity: 1; }`,
      full: '',
      reduced: '',
    };
  }
  // Pale tiers turn to their dark tone on light cards to stay readable.
  const lightCard = isLightColor(settings.primaryColor);
  const level = settings.tierGlow;
  const cardGlow = settings.glowEnabled;
  const [light, color, dark] = TIER_SHADES[tier];
  // The trophy covers the icon at rest; motion.ts reveals it.
  // Scoped to the tier's class: the root, or the platinum card under a
  // celebration's plain one.
  const scope = `.ac-${tier}`;
  const shared = `
    ${scope} {
      --ac-tier: ${color};
      --ac-tier-rgb: ${hexToRgbTriplet(color)};
      --ac-tier-light: ${light};
      --ac-tier-dark: ${dark};
    }
    ${scope} .ac-pill { background: rgb(var(--ac-tier-rgb) / 0.18); }
    ${scope} .ac-pill, ${scope} .ac-eyebrow {
      color: var(${lightCard ? '--ac-tier-dark' : '--ac-tier'});
    }
    ${scope} .ac-icon img, ${scope} .ac-icon-fallback { border-color: var(--ac-tier); }
    .ac-trophy {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      border: 2px solid var(--ac-tier);
      border-radius: inherit;
      background: #15161a;
      background: radial-gradient(
        circle at 50% 15%,
        color-mix(in srgb, var(--ac-tier) 55%, #000),
        color-mix(in srgb, var(--ac-tier) 26%, #000) 55%,
        color-mix(in srgb, var(--ac-tier) 10%, #000)
      );
    }
    .ac-icon .ac-trophy img {
      border: 0;
      border-radius: 0;
      box-shadow: none;
      background: none;
      object-fit: contain;
    }
    /* A trophy image of the user's own. */
    .ac-icon .ac-trophy > img { width: 74%; height: 74%; }`;
  if (tier === 'platinum') {
    // The Trophy Glow setting adds the icon's glow; the rest is platinum's own.
    const iconGlow = tierGlowCss('platinum', level, lightCard, cardGlow);
    return {
      always: `${shared}${CHALICE_CSS}
        .ac-platinum .ac-card { border-color: ${lightCard ? 'var(--ac-tier-dark)' : '#F4F7FB'}; }
        /* Steam's own platinum flourish: a shine sweeping across. The chalice
           sits on a dark graphite tile, so its platinum reads as bright metal. */
        .ac-platinum .ac-trophy {
          overflow: hidden;
          background: #1a1f26;
          background: radial-gradient(circle at 50% 30%, #39424d, #1a1f26 60%, #0d1014);
        }
        .ac-platinum .ac-trophy::after {
          content: "";
          position: absolute;
          inset: 0;
          translate: -120% 0;
          background: linear-gradient(115deg, transparent 30%, rgb(255 255 255 / 0.6) 46%, rgb(255 255 255 / 0.15) 54%, transparent 70%);
        }
        .ac-platinum .ac-ring {
          opacity: 1;
          --ac-ring-light: conic-gradient(from 0deg, transparent 0 50%, #FFFFFF 72%, #CFE3FF 84%, transparent 100%);
        }
        /* An intense white platinum glow, kept within the window's 14px
           margin so its edge is never cut. */
        .ac-platinum .ac-card {
          box-shadow: 0 0 4px rgb(255 255 255 / 0.85), 0 0 10px rgb(232 241 252 / 0.7), 0 0 16px rgb(205 225 248 / 0.45), inset 0 0 10px rgb(235 243 252 / 0.22), 0 6px 18px rgb(0 0 0 / 0.35);
        }
        .ac-platinum .ac-card::before {
          ${PULSE_LAYER}
          box-shadow: 0 0 8px rgb(255 255 255 / 0.95), 0 0 16px rgb(232 241 252 / 0.8), 0 0 22px rgb(205 225 248 / 0.5);
          animation: ac-pulse 2s ease-in-out 900ms infinite;
        }
        @keyframes ac-pulse { 50% { opacity: 1; } }${iconGlow.always}`,
      full: `${CHALICE_GLINT_CSS}${iconGlow.full}
        .ac-platinum .ac-ring::before { animation: ac-spin 2.2s linear infinite; }
        .ac-platinum .ac-trophy::after { animation: ac-plat-shine 6s ease-in-out infinite; }
        @keyframes ac-plat-shine {
          0% { translate: -120% 0; }
          18%, 100% { translate: 120% 0; }
        }`,
      reduced: '',
    };
  }
  const hoth = settings.decorativeElements === 'pixel-hoth';
  const glow = tierGlowCss(tier, level, lightCard, cardGlow, hoth);
  // Gold keeps the light that circles its icon at every glow level.
  const ring =
    tier === 'gold'
      ? `.ac-gold .ac-ring {
          opacity: 1;
          --ac-ring-light: conic-gradient(from 0deg, transparent 0 55%, #FFD700 80%, transparent 100%);
        }`
      : '';
  // A scene behind the text is not the card's two colours: left as it is.
  const label =
    lightCard || hasDecorationBackground(settings.decorativeElements)
      ? ''
      : tierLabelCss(tier, settings);
  // The light on the cup itself belongs to the Trophy Glow setting too.
  const cup =
    level !== 'off' && isCupTier(tier) ? cupLightCss(tier, level, hoth) : '';
  // In Steam's font the share sat a pixel low in its pill and its last
  // letter's spacing pushed it left: the line is the font's own height with
  // the spare pixel under it, and the right padding gives the spacing back.
  const pill = `.ac-toast${scope}:not(.ac-free) .ac-pill { padding: 1px calc(6px - 0.06em) 2px 6px; line-height: 11px; }`;
  return {
    always: `${shared}${CUP_CSS}${ring}${label}${pill}${glow.always}${cup}`,
    full: `
      ${tier === 'gold' ? '.ac-gold .ac-ring::before { animation: ac-spin 2.6s linear infinite; }' : ''}
      ${glow.full}`,
    reduced: glow.reduced,
  };
}

type Rgb = [number, number, number];
const rgbOf = (hex: string): Rgb =>
  hexToRgbTriplet(hex).split(' ').map(Number) as Rgb;
const over = (top: Rgb, alpha: number, under: Rgb): Rgb =>
  top.map((value, n) => value * alpha + under[n] * (1 - alpha)) as Rgb;
function luminanceOf(color: Rgb): number {
  const [r, g, b] = color.map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The WCAG contrast ratio of two colours. */
function contrastOf(a: Rgb, b: Rgb): number {
  const [low, high] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

// Small text wants 4.5:1; a little more is asked of the card's two colours,
// because the gradient between them is dithered.
const LABEL_CONTRAST = 4.7;

// Adapt the lettering without painting a dark patch over the user's colors.
function tierLabelCss(
  tier: Exclude<GlowTier, 'platinum'>,
  settings: ThemeSettings,
): string {
  const tone = rgbOf(TIER_SHADES[tier][1]);
  const grounds = [settings.primaryColor, settings.secondaryColor].map(rgbOf);
  const reads = (ink: Rgb, alpha: number) =>
    grounds.every(
      (ground) => contrastOf(ink, over(tone, alpha, ground)) >= 4.5,
    );
  if (reads(tone, 0) && reads(tone, 0.18)) return '';
  let ink = tone;
  for (let step = 1; step <= 50 && !reads(ink, 0); step++) {
    ink = over([255, 255, 255], step / 50, tone).map(Math.round) as Rgb;
  }
  const scope = `.ac-${tier}`;
  return `
    ${scope} .ac-pill, ${scope} .ac-eyebrow { color: rgb(${ink.join(' ')}); }
    ${reads(ink, 0.18) ? '' : `${scope} .ac-pill { background: transparent; }`}`;
}

// Center both frames on the original row. Its height includes the native
// percentage pill's 2px of padding only when that pill is present.
function labelBorderCss(settings: ThemeSettings, tier: RarityTier): string {
  const color = settings.labelBorderColor;
  let frame = `background: transparent; box-shadow: 0 0 0 1px ${color};`;
  if (settings.labelBorder === 'filled') {
    const surface = rgbOf(color);
    const [light, metal, dark] =
      tier === 'none'
        ? ['#ffffff', settings.textColor, '#000000']
        : TIER_SHADES[tier];
    const ink =
      [metal, light, dark, '#ffffff'].find(
        (candidate) => contrastOf(rgbOf(candidate), surface) >= 4.5,
      ) ?? '#000000';
    frame = `background: ${color}; color: ${ink}; text-shadow: none;`;
  }
  return `
    .ac-toast .ac-card .ac-eyebrow:not(.ac-badge) {
      height: 1lh;
      gap: 5px;
    }
    .ac-toast .ac-card .ac-eyebrow:has(> .ac-pill:not(.ac-pct)) {
      height: calc(1lh + 2px);
    }
    /* The badge's 31:48 artwork fits an 8 × 12 box. Leave 4px of air
       beside it and between adjacent 1px outlines, even at truncation. */
    .ac-toast:not(.ac-free) .ac-card .ac-eyebrow svg { width: 8px; }
    .ac-toast .ac-card .ac-eyebrow-label { min-width: 0; margin-right: 1px; }
    .ac-toast .ac-card .ac-eyebrow :is(.ac-eyebrow-label, .ac-pill) {
      padding: 4px;
      font-size: inherit;
      line-height: 0.8;
      letter-spacing: 0.04em;
      text-indent: 0.04em;
      opacity: 1;
      border-radius: 999px;
      ${frame}
    }
    ${
      settings.decorativeElements === 'pixel-halloween'
        ? '.ac-toast.ac-preview:not(.ac-free) .ac-eyebrow .ac-pill { margin-right: 28px; }'
        : ''
    }`;
}

type GlowTier = Exclude<RarityTier, 'none'>;
// The light each trophy gives off (rgb triplets): the bright core of a card's
// edge, the glow that hugs the icon and the aura beyond; then how strongly
// the tier shows it, so gold outshines silver and silver bronze.
const GLOW_TONES: Record<GlowTier, [string, string, string, number]> = {
  bronze: ['255 214 180', '224 138 74', '163 84 28', 0.6],
  silver: ['255 255 255', '214 226 240', '143 163 186', 0.75],
  gold: ['255 233 166', '255 194 74', '232 135 12', 1],
  platinum: ['255 255 255', '232 241 252', '160 198 242', 1],
};

/**
 * The glow of a trophy, on from the toast's first frame to its last (user,
 * 2026-12-13: "I want it through out the whole time not just when the trophy
 * is revealed"; a bloom at the reveal read as a flash of under a second).
 * Subtle is a tight glow on the icon's edge; Classic adds the aura around the
 * icon and lights gold's card; Brilliant is stronger, lights every tier's
 * card and breathes. The card is only lit while its own glow is on: that
 * switch owns the halo round the card, this setting the light at the icon.
 * Platinum takes the icon's glow at each level on top of the card glow and
 * pulse it always had. Every shadow ends inside the toast window's 14px
 * margin.
 */
function tierGlowCss(
  tier: GlowTier,
  level: TierGlow,
  lightCard: boolean,
  cardGlow: boolean,
  preserve = true,
): MotionParts {
  if (level === 'off') return {always: '', full: '', reduced: ''};
  const scope = `.ac-${tier}`;
  const [core, glow, deep, strength] = GLOW_TONES[tier];
  const a = (alpha: number): string =>
    (alpha * strength * (preserve ? 1 : 0.78)).toFixed(2);
  const edge = `
    ${scope} .ac-icon {
      box-shadow: 0 0 6px rgb(${glow} / ${a(0.7)});
    }`;
  // A gold cup stands in warm light, not on the olive that yellow makes
  // with black, in a frame lit from the top left like the cup itself.
  const tile =
    tier === 'gold'
      ? `
    .ac-gold .ac-trophy {
      border-color: transparent;
      background: #2a1a00;
      background:
        radial-gradient(circle at 50% 36%, #8f5d08, #4a2c02 48%, #1c1000 84%) padding-box,
        linear-gradient(140deg, #fff3c4, #f7c948 30%, #b47708 68%, #f2bd3e) border-box;
    }`
      : '';
  if (level === 'subtle') {
    return {always: `${edge}${tile}`, full: '', reduced: ''};
  }
  const brilliant = level === 'brilliant';
  // Platinum's card keeps the glow and pulse of its own.
  const lit = cardGlow && tier !== 'platinum' && (tier === 'gold' || brilliant);
  const card = lit
    ? `
    ${scope} .ac-card {
      box-shadow: 0 0 ${brilliant ? 5 : 4}px rgb(${core} / ${a(brilliant ? 0.9 : 0.7)}), 0 0 ${brilliant ? 13 : 12}px rgb(${glow} / ${a(brilliant ? 0.75 : 0.6)}), 0 6px 18px rgb(0 0 0 / 0.35);
    }`
    : '';
  const breath = brilliant
    ? `
    .ac-aura::before {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      box-shadow: 0 0 16px 3px rgb(${glow} / ${a(0.45)});
      opacity: 0.5;
    }`
    : '';
  // On a light card the deep tone read as a smudge of orange under the tile.
  const outer = lightCard
    ? `${glow} / ${a(0.45)}`
    : `${deep} / ${a(brilliant ? 0.7 : 0.6)}`;
  return {
    always: `${edge}${tile}${card}
    .ac-aura {
      position: absolute;
      inset: 0;
      z-index: -1;
      border-radius: inherit;
      pointer-events: none;
      box-shadow: 0 0 6px 1px rgb(${glow} / ${a(0.8)}), 0 0 ${brilliant ? 14 : 12}px ${brilliant ? 3 : 2}px rgb(${outer});
    }${breath}`,
    full: brilliant
      ? '.ac-aura::before { animation: ac-aura-breath 3.6s ease-in-out infinite; } @keyframes ac-aura-breath { 50% { opacity: 1; } }'
      : '',
    reduced: '',
  };
}

function shineCss(
  settings: ThemeSettings,
  intense: boolean,
  platinum: boolean,
): MotionParts {
  if (!settings.shineEnabled) return {always: '', full: '', reduced: ''};
  // A clipped moving band under the type gives one specular pass. The
  // wrapper clips the band independently of the ring, shadows and ripples.
  if (!platinum && settings.decorativeElements !== 'pixel-hoth') {
    const wait =
      settings.popupAnimation && settings.entranceStyle === 'unfold'
        ? 310
        : 220;
    return {
      always: '',
      full: `
        .ac-sheen {
          position: absolute;
          inset: 0;
          border-radius: inherit;
          overflow: hidden;
          pointer-events: none;
        }
        .ac-sheen::after {
          content: "";
          position: absolute;
          inset: 0;
          opacity: 0;
          background: linear-gradient(110deg, transparent 25%, rgb(255 255 255 / ${intense ? 0.22 : 0.12}) 50%, transparent 75%);
          animation: ac-sheen 850ms ease-in-out ${wait}ms;
        }
        @keyframes ac-sheen {
          0% { translate: -90% 0; opacity: 0; }
          25%, 65% { opacity: 1; }
          100% { translate: 90% 0; opacity: 0; }
        }`,
      reduced: '',
    };
  }
  return {
    always: `
      .ac-card::after {
        content: "";
        position: absolute;
        inset: 0;
        z-index: 2;
        border-radius: inherit;
        pointer-events: none;
        opacity: 0;
        background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / ${intense ? 0.5 : 0.28}) 50%, transparent 65%);
        background-size: 300% 100%;
        background-repeat: no-repeat;
      }`,
    full: `
      .ac-card::after {
        animation: ac-shine ${intense ? '1100ms' : '900ms'} ease-in-out 300ms ${intense ? 2 : 1} both;
      }
      @keyframes ac-shine {
        0%   { background-position: 150% 0; opacity: 0; }
        15%  { opacity: 1; }
        85%  { opacity: 1; }
        100% { background-position: -150% 0; opacity: 0; }
      }`,
    reduced: '',
  };
}

// When the bar starts to fill (ms). Xbox One's and Retro's content is still
// hidden at 350 ms (Xbox One's text rises from 520, Retro shows the progress
// row at 533), so the fill had run 60% and 45% of its way unseen; it starts
// when the row does. Platinum never shows a bar and keeps the released 350.
const FILL_DELAY_MS: Partial<Record<EntranceStyle, number>> = {
  unfold: 520,
  retro: RETRO_PROGRESS_MS,
};
const FILL_DELAY_RELEASED_MS = 350;

function baseCss(settings: ThemeSettings, tier: RarityTier): MotionParts {
  const fillDelay =
    tier !== 'platinum' && settings.popupAnimation
      ? (FILL_DELAY_MS[settings.entranceStyle] ?? FILL_DELAY_RELEASED_MS)
      : FILL_DELAY_RELEASED_MS;
  const preserve =
    tier === 'platinum' || settings.decorativeElements === 'pixel-hoth';
  const glowPx = Math.min(
    24,
    Math.max(4, settings.glowIntensity * (preserve ? 1 : 0.72)),
  );
  const glowAlpha = (
    (preserve ? 0.3 : 0.22) +
    settings.glowIntensity / 100
  ).toFixed(2);
  const shadow = settings.glowEnabled
    ? `0 0 ${glowPx}px rgb(var(--ac-accent-rgb) / ${glowAlpha}), 0 0 ${glowPx * 2}px rgb(var(--ac-accent-rgb) / 0.25), 0 6px 18px rgb(0 0 0 / 0.35)`
    : '0 6px 18px rgb(0 0 0 / 0.35)';
  const shine = shineCss(
    settings,
    tier === 'gold' || tier === 'platinum',
    tier === 'platinum',
  );
  const iconBorder = settings.iconBorder
    ? 'border: 2px solid var(--ac-accent); box-shadow: 0 0 8px rgb(var(--ac-accent-rgb) / 0.4);'
    : 'border: 0; box-shadow: none;';

  return {
    // round() to 2px keeps an odd-height card on whole device pixels at 1x and
    // at Steam's 1.5x UI scale, so pixel art stays sharp; older clients drop it
    // and keep -50%.
    always: `
      .ac-toast {
        position: absolute !important;
        left: -6px;
        right: 14px;
        top: 50%;
        translate: 0 -50%;
        translate: 0 round(-50%, 2px);
        margin: 0;
        font-family: "Motiva Sans", "Segoe UI", Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      /* Steam mirrors the popup on the left (left: 0; right: 20px). */
      .ac-toast[data-edge~="mirrored"] { left: 14px; right: -6px; }
      .ac-toast[data-edge~="ingame"] { top: auto; bottom: 58px; translate: none; }
      .ac-toast[data-edge~="ingame"][data-edge~="top"] { top: 38px; bottom: auto; }
      .ac-toast.ac-preview {
        position: relative !important;
        left: auto;
        right: auto;
        top: auto;
        translate: none;
        width: 100%;
        animation: none !important;
      }

      .ac-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 64px;
        padding: 10px 12px;
        box-sizing: border-box;
        border: 2px solid var(--ac-accent);
        border-radius: var(--ac-radius);
        ${backgroundCss(settings, tier === 'platinum')}
        box-shadow: ${shadow};
        color: var(--ac-text);
        isolation: isolate;
      }
      .ac-compact .ac-card { min-height: 0; padding: 6px 10px; gap: 10px; }

      .ac-icon {
        position: relative;
        z-index: 1;
        flex: 0 0 48px;
        width: 48px;
        height: 48px;
        border-radius: var(--ac-icon-radius);
      }
      .ac-compact .ac-icon { flex-basis: 40px; width: 40px; height: 40px; }
      .ac-face, .ac-art { height: 100%; border-radius: inherit; }
      .ac-icon img, .ac-icon-fallback {
        display: block;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        border-radius: inherit;
        object-fit: cover;
        background: rgb(0 0 0 / 0.3);
        ${iconBorder}
      }
      /* Shown when the image fails (offline): opaque, or the scene behind
         shows through and the badge floats over it. */
      .ac-icon-fallback {
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--ac-accent);
        background: #15161a;
        background: color-mix(in srgb, var(--ac-primary) 35%, #0b0c10);
      }
      .ac-icon-fallback svg { width: 60%; height: 60%; fill: currentColor; }
      .ac-ring {
        position: absolute;
        inset: -4px;
        border-radius: calc(var(--ac-icon-radius) + 4px);
        padding: 2px;
        opacity: 0;
        pointer-events: none;
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        mask-composite: exclude;
      }
      /* The light turns inside the still ring, so square and rounded icons get
         it traced side by side rather than a spinning frame. */
      .ac-ring::before {
        content: "";
        position: absolute;
        inset: -25%;
        background: var(--ac-ring-light, none);
      }

      .ac-text {
        position: relative;
        z-index: 1;
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .ac-decoration-space .ac-title,
      .ac-decoration-space .ac-desc,
      .ac-decoration-space .ac-progress { padding-right: 34px; }
      .ac-eyebrow {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        font-size: 10px;
        line-height: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--ac-accent);
      }
      .ac-eyebrow svg {
        flex: 0 0 auto;
        width: 12px;
        height: 12px;
        fill: currentColor;
      }
      .ac-eyebrow-label {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ac-pill {
        margin-left: auto;
        flex: 0 0 auto;
        padding: 1px 6px;
        border-radius: 999px;
        font-size: 9px;
        line-height: 12px;
        letter-spacing: 0.06em;
        white-space: nowrap;
        background: rgb(var(--ac-accent-rgb) / 0.18);
        color: var(--ac-accent);
      }
      .ac-pill.ac-pct {
        padding: 0;
        background: none;
        color: var(--ac-desc);
        opacity: 0.85;
      }
      .ac-title {
        font-size: 14px;
        line-height: 17px;
        font-weight: 600;
        color: var(--ac-text);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ac-desc {
        font-size: 11px;
        line-height: 14px;
        color: var(--ac-desc);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .ac-compact .ac-desc { -webkit-line-clamp: 1; }
      .ac-progress {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 11px;
        line-height: 14px;
        color: var(--ac-desc);
      }
      .ac-bar {
        flex: 1 1 auto;
        height: 6px;
        border-radius: 3px;
        background: rgb(var(--ac-accent-rgb) / 0.22);
        overflow: hidden;
      }
      .ac-fill {
        height: 100%;
        border-radius: inherit;
        background: var(--ac-accent);
        transform-origin: left;
      }
      .ac-count { flex: 0 0 auto; font-variant-numeric: tabular-nums; }

      /* A custom layout places each part itself (inline left/top/size). */
      .ac-free .ac-card { display: block; min-height: 0; padding: 0; }
      .ac-free .ac-icon, .ac-free .ac-text > * { position: absolute; }
      .ac-free .ac-text { position: absolute; inset: 0; display: block; }
      .ac-free .ac-text > * { box-sizing: border-box; }
      .ac-free .ac-badge svg { width: 100%; height: 100%; }
      .ac-free .ac-pill { font-size: 0.9em; line-height: inherit; }
      /* Drawn at the live width, then zoomed to the space it has. */
      .ac-preview.ac-free { width: ${CARD_WIDTH}px; }
      ${shine.always}`,
    full: `
      .ac-fill {
        animation: ac-fill 700ms cubic-bezier(0.2, 0.8, 0.2, 1) ${fillDelay}ms both;
      }
      @keyframes ac-fill { from { transform: scaleX(0); } }
      @keyframes ac-spin { to { transform: rotate(1turn); } }
      ${shine.full}`,
    reduced: '',
  };
}

/**
 * Builds the complete stylesheet of a toast. Exported so the CSS can be
 * checked off-device; pass sanitized settings. `celebrate` plays the platinum
 * celebration in place of the entrance and the reveal.
 */
export function buildToastCss(
  settings: ThemeSettings,
  tier: RarityTier,
  celebrate = false,
  compact = false,
): string {
  const preserveHoth = settings.decorativeElements === 'pixel-hoth';
  const reveal = tier === 'none' || celebrate ? 'off' : settings.trophyReveal;
  const parts: MotionParts[] = [
    baseCss(settings, tier),
    // Platinum keeps the motion it was signed off with: the released set when
    // it celebrates, the set frozen before later refinements when it does not.
    motionCss(
      settings.popupAnimation ? settings.entranceStyle : null,
      celebrate
        ? RELEASED_MOTION
        : tier === 'platinum'
          ? PLATINUM_MOTION
          : undefined,
      {
        preserveHoth,
        durationMs: settings.duration,
        reveal,
        brilliant: tier !== 'none' && settings.tierGlow === 'brilliant',
      },
    ),
    rarityCss(tier, settings),
    revealCss(reveal, settings.duration, tier === 'platinum', {
      preserveHoth,
      iconSize: compact
        ? 40
        : settings.layout.custom
          ? settings.layout.icon.size
          : 48,
    }),
    // Platinum retains its original Hoth layer stack and Sparkles motion.
    decorationCss(settings.decorativeElements, tier === 'platinum'),
  ];
  if (celebrate) parts.push(platinumCss());
  if (settings.labelBorder !== 'off') {
    parts.push({always: labelBorderCss(settings, tier), full: '', reduced: ''});
  }
  if (!settings.ignoreReducedMotion && !preserveHoth && tier === 'platinum') {
    parts.push({
      always: '',
      full: '',
      reduced: '.ac-platinum .ac-card::before { animation: none; }',
    });
  }
  if (
    !preserveHoth &&
    (tier !== 'platinum' ||
      hasDecorationBackground(settings.decorativeElements))
  ) {
    const inset = sceneInset(settings.decorativeElements);
    parts.push({
      always: `
        .ac-toast.ac-decoration-space :is(.ac-title,.ac-desc,.ac-progress) { padding-right: ${inset}px; }
        .ac-toast.ac-decoration-space:not(.ac-free) .ac-title { padding-right: ${Math.max(0, inset - 6)}px; }
        .ac-toast .ac-progress .ac-count { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex-shrink: 1; }
        .ac-progress .ac-bar { min-width: 12px; }
        .ac-card .ac-title, .ac-card .ac-desc { overflow-wrap: anywhere; }
        .ac-toast.ac-free .ac-title, .ac-toast.ac-free .ac-desc { padding-right: 0; }
      `,
      full: '',
      reduced: '',
    });
  }
  // Icon Light Trace off: the light's layer is never drawn (gold's circling
  // light, the PlayStation entrance's pass). Platinum's sheet stays as it is.
  if (!settings.iconTrace && tier !== 'platinum') {
    parts.push({
      always: '.ac-toast .ac-ring::before { display: none; }',
      full: '',
      reduced: '',
    });
  }
  const join = (key: keyof MotionParts): string =>
    parts.map((part) => part[key]).join('\n');
  if (settings.ignoreReducedMotion) {
    return `${join('always')}\n${join('full')}`;
  }
  // Steam's Reduce Motion setting reaches the toast window as
  // prefers-reduced-motion.
  return `${join('always')}
    @media (prefers-reduced-motion: no-preference) {${join('full')}}
    @media (prefers-reduced-motion: reduce) {${join('reduced')}}`;
}

// A <style> inside a React component still reaches every toast in the
// document. Scope selectors and give each sheet independent animation names.
// :where() keeps specificity unchanged, including selectors for the root
// itself. Every class in our generated rules uses the ac- namespace.
// Quick Access may outlive the bundle that mounted it.
const sheetCounter = Symbol.for('achievement-customizer.sheet-counter');
const sheetHost = globalThis as typeof globalThis & {[sheetCounter]?: number};
function nextSheetId(): string {
  const number = (sheetHost[sheetCounter] ?? 0) + 1;
  sheetHost[sheetCounter] = number;
  return `t${number}`;
}
export function scopeToastCss(css: string, id: string): string {
  const local = css.replace(
    /@keyframes\s+[\w-]+|animation\s*:[^;{}]+/g,
    (rule) => rule.replace(/(?<![\w-])ac-[\w-]+/g, (name) => `${name}-${id}`),
  );
  const root = `[data-ac-sheet="${id}"]`;
  return local.replace(
    /\.ac-[\w-]+/g,
    (name) => `${name}:where(${root},${root} *)`,
  );
}

function cssTokens(settings: ThemeSettings, free: boolean): CSSProperties {
  const tokens: Record<string, string> = {
    '--ac-primary': settings.primaryColor,
    '--ac-primary-rgb': hexToRgbTriplet(settings.primaryColor),
    '--ac-secondary': settings.secondaryColor,
    '--ac-accent': settings.accentColor,
    '--ac-accent-rgb': hexToRgbTriplet(settings.accentColor),
    '--ac-text': settings.textColor,
    '--ac-desc': settings.descColor,
    '--ac-radius': `${settings.borderRadius}px`,
    '--ac-icon-radius': ICON_RADIUS[settings.iconShape],
  };
  if (settings.decorativeElements === 'sky-night') {
    const early = settings.duration < 4600 || settings.trophyReveal === 'blood';
    tokens['--ac-flight'] = early ? '510ms' : '850ms';
    // Long entrances (especially Xbox) can hide the upper edge for
    // half a second. Allow the meteor to finish during the first icon beat.
    const delayed =
      settings.popupAnimation &&
      ['unfold', 'retro', 'flip', 'bounce'].includes(settings.entranceStyle);
    tokens['--ac-launch'] = early ? (delayed ? '850ms' : '490ms') : '1150ms';
  }
  if (free) {
    // Reveals size their sprites by the icon; Xbox One's disc rings it.
    const {x, y, size} = settings.layout.icon;
    tokens['--ac-icon-size'] = `${size}px`;
    tokens['--ac-disc-x'] = `${CARD_BORDER + x + size / 2}px`;
    tokens['--ac-disc-y'] = `${CARD_BORDER + y + size / 2}px`;
    tokens['--ac-disc-r'] = `${size / 2 + 8}px`;
  }
  // CSSProperties has no index signature for custom properties.
  return tokens as CSSProperties;
}

// Inline position and size of a part in a custom layout.
function partStyle(layout: ToastLayout, part: LayoutPart): CSSProperties {
  const {left, top, width, height} = partBox(layout, part);
  if (part === 'icon' || part === 'badge') return {left, top, width, height};
  const {size} = layout[part];
  return {
    left,
    top,
    width,
    fontSize: size,
    lineHeight: `${lineHeight(part, size)}px`,
  };
}

/**
 * Whether an animationend on the trophy is the reveal finishing: the
 * trophy's own animation (not a child's or a pseudo-element's), with nothing
 * of it still running. A toast whose window was sized after it mounted has
 * its animations restarted, and the end of the discarded run arrives late.
 */
export function endsReveal(
  event: {
    target: EventTarget;
    currentTarget: EventTarget;
    pseudoElement?: string;
  },
  stale = false,
): boolean {
  // `stale`: the restart for a window that was hidden has not run yet, so
  // this end belongs to the run it throws away.
  if (stale) return false;
  if (event.target !== event.currentTarget || event.pseudoElement) return false;
  const animations = (event.currentTarget as Element).getAnimations?.() ?? [];
  return !animations.some(
    (animation) =>
      animation.playState === 'running' &&
      animation.effect?.getComputedTiming().iterations !== Infinity,
  );
}

/**
 * Starts a toast's animations again from the beginning: the ones it was
 * mounted with as well as the ones running now. getAnimations() stops listing
 * an animation that has ended without a forwards fill, and a window that was
 * hidden jumps to real time in its first frame, which ends the short ones at
 * once: restarted from that list alone, the trophy side of Spin never turned.
 */
export function restartAnimations(
  root: {getAnimations(options: {subtree: boolean}): Animation[]},
  mounted: Animation[],
): void {
  const all = new Set([...mounted, ...root.getAnimations({subtree: true})]);
  for (const animation of all) {
    animation.cancel();
    animation.play();
  }
}

/** Renders one achievement toast with the given theme. */
export function AchievementToast({
  achievement,
  settings: rawSettings,
  mode,
  edgeOf,
  onActivate,
  onStage,
}: AchievementToastProps) {
  const settings = useMemo(() => sanitizeSettings(rawSettings), [rawSettings]);
  const rootRef = useRef<HTMLDivElement>(null);
  const revealedRef = useRef(false);
  // True until the restart below has run: ends reported before it belong to
  // the run it throws away.
  const staleRef = useRef(false);
  // Null when Steam's toast window is stock and the position was not applied.
  const [windowFlags, setWindowFlags] = useState<string | null>('');
  const [compact, setCompact] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  // The stored name of a trophy image of the user's that could not be drawn.
  const [brokenTrophy, setBrokenTrophy] = useState('');
  const [zoom, setZoom] = useState(1);
  // Steam's compact 80px window keeps the standard layout.
  const free = settings.layout.custom && !compact;

  // A custom layout is drawn at the live width, so a preview scales it to the
  // space it gets (narrower in Quick Access, larger in Achievement Creation).
  useLayoutEffect(() => {
    const frame = rootRef.current?.parentElement;
    if (mode !== 'preview' || !free || !frame) return;
    const measure = () => {
      if (frame.clientWidth) setZoom(frame.clientWidth / CARD_WIDTH);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [mode, free]);

  // Runs before first paint so the card already sits right in Steam's window,
  // and knows whether that window is the stock 80px one.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (mode !== 'live' || !root) return;
    const layout = edgeOf?.(root);
    if (layout === null) {
      setWindowFlags(null);
    } else if (layout) {
      setWindowFlags(
        `${layout.inGame ? ' ingame' : ''}${layout.mirrored ? ' mirrored' : ''}`,
      );
    }
    // Steam's toast window is 1x1 or 2x2 until first shown; a real one is at
    // least 80px tall.
    const minWindowHeight = 40;
    const measure = () => {
      const height = root.parentElement?.clientHeight ?? 0;
      setCompact(height >= minWindowHeight && height < 100);
    };
    measure();
    // The first toast after Steam starts can land in a window that is still
    // unsized and has never painted: its animation clock reads 0 and then jumps
    // to real time, so the exit would already be over. Start again once sized.
    const view = root.ownerDocument.defaultView;
    if (!view) return;
    const page = root.ownerDocument;
    let shown = false;
    let frame = 0;
    staleRef.current = view.innerHeight < minWindowHeight || page.hidden;
    // Platinum keeps the same restart it had: only what the browser still lists.
    const mounted =
      tier === 'platinum' ? [] : root.getAnimations({subtree: true});
    const show = () => {
      frame = 0;
      if (shown) return;
      if (page.hidden || view.innerHeight < minWindowHeight) {
        staleRef.current = true;
        return;
      }
      if (staleRef.current) restartAnimations(root, mounted);
      staleRef.current = false;
      shown = true;
      onStage?.('shown', root);
    };
    const onVisible = () => {
      if (shown) return;
      if (page.hidden || view.innerHeight < minWindowHeight) {
        staleRef.current = true;
        return;
      }
      if (frame) return;
      // Chrome can move the animations to the compositor once the window's
      // first visible frame starts. Replaying inside visibilitychange is too early.
      frame = view.requestAnimationFrame(show);
    };
    const onResize = () => {
      if (view.innerHeight < minWindowHeight) return;
      measure();
      onVisible();
    };
    onVisible();
    view.addEventListener('resize', onResize);
    page.addEventListener('visibilitychange', onVisible);
    return () => {
      onStage?.('closed', root);
      view.removeEventListener('resize', onResize);
      page.removeEventListener('visibilitychange', onVisible);
      view.cancelAnimationFrame(frame);
    };
  }, [mode, edgeOf]);

  const tier = rarityTier(achievement, settings.rarityEffects);
  // The window can grow between the pop and first paint. Its new height
  // cannot extend the time Steam already reserved for the compact card.
  const celebrate =
    mode === 'live' &&
    !compact &&
    celebratesPlatinum(settings, achievement) &&
    (settings.duration >= PLATINUM_MIN_MS ||
      (!settings.ignoreReducedMotion &&
        globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ===
          true));
  // The user's own trophy image wins; without one, or with one that is
  // missing or cannot be drawn, the tier's built-in trophy stands.
  const trophyName = tier === 'none' ? '' : settings.trophyImages[tier];
  const loadedTrophy = useAsset(trophyName);
  const trophyUrl = trophyName === brokenTrophy ? '' : loadedTrophy;
  // The stylesheet ignores the layout, labels and saved presets: dragging a
  // part in Achievement Creation only changes inline styles.
  const cssKey = JSON.stringify({
    ...settings,
    layout: null,
    labels: null,
    userPresets: null,
  });
  const [sheetId] = useState(nextSheetId);
  const bloodSize =
    settings.trophyReveal === 'blood' && free ? settings.layout.icon.size : 0;
  const css = useMemo(() => {
    const text = buildToastCss(settings, tier, celebrate, compact);
    return scopeToastCss(text, sheetId);
  }, [cssKey, tier, celebrate, compact, bloodSize, sheetId]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (
      !root ||
      settings.entranceStyle !== 'retro' ||
      tier === 'platinum' ||
      settings.decorativeElements === 'pixel-hoth'
    )
      return;
    const card = root.querySelector<HTMLElement>('.ac-card');
    if (!card) return;
    const measure = () => {
      if (!card.offsetWidth || !card.offsetHeight) return;
      root.style.setProperty('--ac-retro-w', String(card.offsetWidth));
      root.style.setProperty('--ac-retro-h', String(card.offsetHeight));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    return () => observer.disconnect();
  }, [settings.entranceStyle, settings.decorativeElements, tier]);

  const {progress} = achievement;
  const shownProgress =
    !achievement.achieved && progress && progress.max > progress.min
      ? progress
      : null;
  const fillPercent = shownProgress
    ? Math.min(
        100,
        Math.max(
          0,
          ((shownProgress.current - shownProgress.min) /
            (shownProgress.max - shownProgress.min)) *
            100,
        ),
      )
    : 0;

  // Only an unlock earns its trophy.
  const earnsTrophy = (shownTier: RarityTier): boolean =>
    shownTier !== 'none' &&
    settings.trophyReveal !== 'off' &&
    achievement.achieved;
  // A trophy lights its icon from behind at Classic and up.
  const glows = (shownTier: RarityTier): boolean =>
    shownTier !== 'none' &&
    (settings.tierGlow === 'classic' || settings.tierGlow === 'brilliant');
  // A stock window sits where Steam put it: bottom right unless a game moved it.
  const edge =
    windowFlags === null
      ? 'bottom right'
      : `${settings.position.replace('-', ' ')}${windowFlags}`;

  const classes = ['ac-toast'];
  if (mode === 'preview') classes.push('ac-preview');
  if (compact) classes.push('ac-compact');
  if (free) classes.push('ac-free');
  if (celebrate) {
    classes.push('ac-celebrate');
  } else {
    if (earnsTrophy(tier)) classes.push('ac-reveal');
    if (tier !== 'none') classes.push(`ac-${tier}`);
  }
  if (hasDecorationBackground(settings.decorativeElements)) {
    classes.push('ac-decoration-space');
  }
  const {layout} = settings;
  const shown = (part: LayoutPart): boolean => !free || layout[part].show;
  const refined =
    tier !== 'platinum' && settings.decorativeElements !== 'pixel-hoth';
  const at = (part: LayoutPart): CSSProperties | undefined => {
    if (!free) return undefined;
    const style = partStyle(layout, part);
    if (part === 'desc') style.WebkitLineClamp = layout.descriptionLines;
    if (
      settings.decorativeElements !== 'pixel-hoth' &&
      (part === 'title' || part === 'desc')
    ) {
      const width = Number(style.width);
      style.paddingRight =
        width - partContentWidth(width, settings.decorativeElements);
    }
    return style;
  };
  // The celebration runs between the icon's seat and the card's centre, at
  // the live width: no preview plays it.
  const stage: PlatinumStage = free
    ? {
        iconSize: layout.icon.size,
        homeX:
          CARD_WIDTH / 2 - (CARD_BORDER + layout.icon.x + layout.icon.size / 2),
        homeY:
          layout.height / 2 -
          (CARD_BORDER + layout.icon.y + layout.icon.size / 2),
        cardHeight: layout.height,
        textX: CARD_WIDTH / 2 - (CARD_BORDER + layout.title.x),
      }
    : STANDARD_STAGE;
  const style: CSSProperties = {
    ...cssTokens(settings, free),
    ...(free && mode === 'preview' ? {zoom} : {}),
    ...(celebrate ? (platinumTokens(stage) as CSSProperties) : {}),
  };

  // The card as a tier shows it; the celebration shows its platinum one.
  const card = (shownTier: RarityTier, entrance: boolean) => {
    const pill =
      achievement.globalPercent > 0 ? (
        <span className={shownTier === 'none' ? 'ac-pill ac-pct' : 'ac-pill'}>
          {formatPercent(achievement.globalPercent)}
        </span>
      ) : null;
    const label = achievement.achieved
      ? settings.labels[shownTier].trim() || UNLOCK_LABEL[shownTier]
      : PROGRESS_LABEL;
    return (
      <div
        className={
          entrance && settings.popupAnimation
            ? `ac-card ac-in-${settings.entranceStyle}`
            : 'ac-card'
        }
        style={free ? {height: layout.height} : undefined}
      >
        <DecorationLayer
          variant={settings.decorativeElements}
          released={tier === 'platinum'}
          seed={achievement.name}
        />
        {refined && settings.shineEnabled ? (
          <span className="ac-sheen" />
        ) : null}
        <div className="ac-icon" style={at('icon')}>
          {glows(shownTier) ? <span className="ac-aura" /> : null}
          {/* Reveals and the celebration animate these wrappers, so a late
              image failure that swaps in the badge does not restart them. */}
          <div className="ac-face">
            <div className="ac-art">
              {achievement.image && !imageFailed ? (
                <img
                  src={achievement.image}
                  alt=""
                  onError={() => {
                    setImageFailed(true);
                  }}
                />
              ) : (
                <div className="ac-icon-fallback">
                  <Badge />
                </div>
              )}
            </div>
          </div>
          {earnsTrophy(shownTier) ? (
            <>
              <div
                className="ac-trophy"
                // Every reveal ends with the trophy's own animation; the
                // platinum chalice is left as it is.
                onAnimationEnd={
                  shownTier === 'platinum'
                    ? undefined
                    : (event) => {
                        const root = rootRef.current;
                        if (
                          !root ||
                          revealedRef.current ||
                          !endsReveal(event, staleRef.current)
                        ) {
                          return;
                        }
                        revealedRef.current = true;
                        onStage?.('revealed', root);
                      }
                }
              >
                {trophyUrl ? (
                  <img
                    src={trophyUrl}
                    alt=""
                    onError={() => {
                      setBrokenTrophy(trophyName);
                    }}
                  />
                ) : shownTier === 'none' ? null : (
                  <TrophyIcon tier={shownTier} />
                )}
              </div>
              {/* Reveal sprites; Blood and Laser Blast use all eight. */}
              {settings.trophyReveal === 'trophy' ||
              celebrate ||
              (tier !== 'platinum' &&
                settings.trophyReveal === 'spin') ? null : (
                <span className="ac-reveal-fx">
                  {[...Array(8).keys()].map((n) => (
                    <i key={n} />
                  ))}
                </span>
              )}
            </>
          ) : null}
          <div className="ac-ring" />
        </div>
        <div className="ac-text">
          {/* A custom layout places the badge on its own. */}
          {free && shown('badge') ? (
            <div className="ac-eyebrow ac-badge" style={at('badge')}>
              <Badge />
            </div>
          ) : null}
          {shown('label') ? (
            <div className="ac-eyebrow" style={at('label')}>
              {free ? null : <Badge />}
              <span className="ac-eyebrow-label">{label}</span>
              {pill}
            </div>
          ) : null}
          <div className="ac-title" style={at('title')}>
            {achievement.name}
          </div>
          {/* Progress takes the description's place. */}
          {shown('desc') && shownProgress ? (
            <div className="ac-progress" style={at('desc')}>
              <div className="ac-bar">
                <div className="ac-fill" style={{width: `${fillPercent}%`}} />
              </div>
              <span className="ac-count">
                {formatCount(shownProgress.current)} /{' '}
                {formatCount(shownProgress.max)}
              </span>
            </div>
          ) : null}
          {shown('desc') && !shownProgress ? (
            <div className="ac-desc" style={at('desc')}>
              {achievement.description}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      className={classes.join(' ')}
      data-ac-sheet={sheetId}
      data-edge={edge}
      style={style}
      onClick={onActivate}
    >
      <style>{css}</style>
      {celebrate ? (
        <>
          <div className="ac-platinum ac-final">{card('platinum', false)}</div>
          <div className="ac-plain">{card('none', true)}</div>
          <PlatinumEffects trophyUrl={trophyUrl} />
        </>
      ) : (
        card(tier, true)
      )}
    </div>
  );
}
