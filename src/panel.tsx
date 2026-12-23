/**
 * @fileoverview The Quick Access panel: preview, test toasts and theme
 * settings.
 */

import {useQuickAccessVisible} from '@decky/api';
import {
  ButtonItem,
  ColorPickerModal,
  DropdownItem,
  Focusable,
  PanelSection,
  PanelSectionRow,
  SliderField,
  ToggleField,
  showModal,
} from '@decky/ui';
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';

import {hasDecorationBackground} from './decorations';
import {type ReplayState, REPLAY_QUIET_MS, nextReplay} from './preview_replay';
import {
  type ThemeSettings,
  BANNER_STYLE_OPTIONS,
  DECORATION_OPTIONS,
  DEFAULT_SETTINGS,
  ENTRANCE_OPTIONS,
  ICON_SHAPE_OPTIONS,
  LABEL_BORDER_OPTIONS,
  POSITION_OPTIONS,
  REVEAL_OPTIONS,
  TIER_GLOW_OPTIONS,
  TOAST_SHAPE_OPTIONS,
  changeSettings,
  hexToHsl,
  hslToHex,
  presetOptions,
} from './settings';
import {
  editSettings,
  flushSettings,
  getSettingsSnapshot,
  loadSettings,
  subscribeSettings,
} from './settings_persistence';
import {fireTestAchievement, openEditor} from './steam';
import {type ToastAchievement, AchievementToast} from './toast';

/** A Steam achievement image for samples and test toasts. */
export const SAMPLE_IMAGE =
  'https://shared.steamstatic.com/community_assets/images/apps/22380/ee1e9636c2b7d5add9123ef556c80fdd87ba1669.jpg';

type SampleName = 'unlock' | 'silver' | 'gold' | 'platinum' | 'progress';

const SAMPLES: Record<SampleName, ToastAchievement> = {
  unlock: {
    appId: 0,
    id: 'sample_unlock',
    name: 'Master of the Entirely Unnecessary Grind',
    description:
      'Unlock every collectible across all nine regions without fast travel',
    image: SAMPLE_IMAGE,
    achieved: true,
    globalPercent: 62.5,
  },
  silver: {
    appId: 0,
    id: 'sample_silver',
    name: 'Explorer',
    description: 'Discover every hidden area in the first region',
    image: SAMPLE_IMAGE,
    achieved: true,
    globalPercent: 31.7,
  },
  gold: {
    appId: 0,
    id: 'sample_gold',
    name: 'Sharpshooter',
    description: 'Land 50 consecutive headshots without missing a single shot',
    image: SAMPLE_IMAGE,
    achieved: true,
    globalPercent: 9.6,
  },
  platinum: {
    appId: 0,
    id: 'sample_platinum',
    name: 'Diamond Hands',
    description: 'Finish the campaign on Nightmare without dying once',
    image: SAMPLE_IMAGE,
    achieved: true,
    globalPercent: 0.6,
    completesGame: true,
  },
  progress: {
    appId: 0,
    id: 'sample_progress',
    name: 'Collector',
    description: 'Collect 10,000 gold',
    image: SAMPLE_IMAGE,
    achieved: false,
    globalPercent: 18,
    progress: {min: 0, current: 3456, max: 10000},
  },
};

const PREVIEW: ToastAchievement = {
  ...SAMPLES.unlock,
  name: 'Achievement Unlocked',
  description: 'Preview of your theme',
};

interface TestButton {
  sample: SampleName;
  label: string;
  description: string;
  /** Label and description while Trophy Tiers is off. */
  plain: [string, string];
}

const TEST_BUTTONS: TestButton[] = [
  {
    sample: 'unlock',
    label: 'Achievement',
    description:
      'Bronze, with a long title and description to check truncation',
    plain: ['Achievement', 'Long title and description to check truncation'],
  },
  {
    sample: 'silver',
    label: 'Silver',
    description: 'Under 50% of players',
    plain: [
      `${SAMPLES.silver.globalPercent}% of players`,
      'Shows the share of players who have it',
    ],
  },
  {
    sample: 'gold',
    label: 'Gold',
    description: 'Under 15% of players',
    plain: [
      `${SAMPLES.gold.globalPercent}% of players`,
      'Shows the share of players who have it',
    ],
  },
  {
    sample: 'platinum',
    label: 'Platinum',
    description: 'The last achievement of a game (100%)',
    plain: [
      `${SAMPLES.platinum.globalPercent}% of players`,
      'Shows the share of players who have it',
    ],
  },
  {
    sample: 'progress',
    label: 'Progress',
    description: 'Partial progress toward an achievement',
    plain: ['Progress', 'Partial progress toward an achievement'],
  },
];

interface ColorButtonProps {
  color: string;
  label: string;
  onChange: (color: string) => void;
}

function ColorButton({color, label, onChange}: ColorButtonProps) {
  const hsl = hexToHsl(color);
  const openPicker = () => {
    showModal(
      <ColorPickerModal
        title={label}
        defaultH={hsl.h}
        defaultS={hsl.s}
        defaultL={hsl.l}
        onConfirm={(value) => {
          const hex = hslToHex(value);
          // Untouched sliders return the rounded start color; keep the exact
          // one and the preset.
          const start = hslToHex(`hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`);
          if (hex && hex !== start) onChange(hex);
        }}
        closeModal={() => {}}
      />,
    );
  };
  return (
    <ButtonItem layout="below" onClick={openPicker}>
      <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
        <div
          style={{
            width: '24px',
            height: '24px',
            borderRadius: '4px',
            backgroundColor: color,
            border: '1px solid rgba(255,255,255,0.3)',
            flexShrink: 0,
          }}
        />
        <span>{label}</span>
      </div>
    </ButtonItem>
  );
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * The preview's key (see `nextReplay`): it follows a change at once, holds
 * while more changes keep coming, and catches up when they stop.
 */
function useReplayKey(look: string): string {
  const state = useRef<ReplayState>({key: look, look, at: 0});
  const [, redraw] = useState(0);
  state.current = nextReplay(state.current, look, Date.now());
  const behind = state.current.key !== look;
  useEffect(() => {
    if (!behind) return undefined;
    const timer = window.setTimeout(() => {
      state.current = {...state.current, key: state.current.look};
      redraw((count) => count + 1);
    }, REPLAY_QUIET_MS);
    return () => window.clearTimeout(timer);
  }, [look, behind]);
  return state.current.key;
}

interface PanelProps {
  /** False once Decky unloaded this copy; its panel can stay on screen. */
  isActive: () => boolean;
}

/** The plugin's Quick Access panel. */
export function Panel({isActive}: PanelProps) {
  const {settings, status} = useSyncExternalStore(
    subscribeSettings,
    getSettingsSnapshot,
  );
  const [loaded, setLoaded] = useState(false);
  // Steam's Reduce Motion setting reaches every CEF window as
  // prefers-reduced-motion. The panel stays mounted (alwaysRender), so it is
  // read again each time Quick Access opens.
  const visible = useQuickAccessVisible();
  const [steamReducesMotion, setSteamReducesMotion] = useState(
    () => window.matchMedia(REDUCED_MOTION).matches,
  );
  // Counts openings so the preview replays its entrance each time.
  const [plays, setPlays] = useState(0);
  const replayNow = () => setPlays((count) => count + 1);
  const {
    preset,
    position,
    screenshotOnUnlock,
    userPresets,
    customSound,
    ...previewLook
  } = settings;
  const replay = `${plays}:${useReplayKey(JSON.stringify(previewLook))}`;
  useEffect(() => {
    if (visible) {
      setSteamReducesMotion(window.matchMedia(REDUCED_MOTION).matches);
      replayNow();
      if (!isActive()) void refreshFromBackend();
    } else {
      void flushSettings();
    }
  }, [visible]);

  const refreshFromBackend = async () => {
    try {
      await loadSettings();
    } catch (error: unknown) {
      console.error('[AchievementCustomizer] Failed to load settings', error);
    }
  };

  useEffect(() => {
    void refreshFromBackend().finally(() => setLoaded(true));
    return () => {
      void flushSettings();
    };
  }, []);

  // Built-in presets never change: edits to their look turn into Custom, and
  // edits to one of the user's presets save into it.
  const update = (partial: Partial<ThemeSettings>) => {
    editSettings((current) => changeSettings(current, partial));
  };

  if (!loaded) return null;

  // Presets use radii between the menu's steps; list the real one.
  const shapeOptions = TOAST_SHAPE_OPTIONS.some(
    (option) => option.data === settings.borderRadius,
  )
    ? TOAST_SHAPE_OPTIONS
    : [
        ...TOAST_SHAPE_OPTIONS,
        {data: settings.borderRadius, label: `${settings.borderRadius}px`},
      ];

  return (
    <>
      <PanelSection title="Preview">
        <PanelSectionRow>
          {/* A D-pad stop: the title bar above is sticky, so focusing it never
              scrolls the preview back into view. */}
          <Focusable onActivate={replayNow} onOKActionDescription="Replay">
            {visible && (
              <AchievementToast
                key={replay}
                achievement={PREVIEW}
                settings={settings}
                mode="preview"
              />
            )}
          </Focusable>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Test Toasts">
        {TEST_BUTTONS.map((button) => {
          const [label, description] = settings.rarityEffects
            ? [button.label, button.description]
            : button.plain;
          return (
            <PanelSectionRow key={button.sample}>
              <ButtonItem
                layout="below"
                description={description}
                onClick={() => {
                  fireTestAchievement(SAMPLES[button.sample]);
                }}
              >
                {label}
              </ButtonItem>
            </PanelSectionRow>
          );
        })}
        <PanelSectionRow>
          <div style={{fontSize: '12px', opacity: 0.7, padding: '4px 0'}}>
            Test toasts go through Steam's own notification system. If nothing
            shows up, check Steam Settings › Notifications › Achievement
            Unlocked.
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Theme">
        <PanelSectionRow>
          <DropdownItem
            label="Preset"
            description={
              settings.preset === 'custom'
                ? 'Custom is not saved: picking another preset replaces it. Save it as a preset in Achievement Creation to keep it.'
                : undefined
            }
            rgOptions={presetOptions(settings)}
            selectedOption={settings.preset}
            onChange={(option) => {
              update({preset: option.data});
            }}
          />
        </PanelSectionRow>
        {status === 'failed' && (
          <PanelSectionRow>
            <ButtonItem
              layout="below"
              onClick={() => {
                void flushSettings();
              }}
            >
              Save failed. Retry
            </ButtonItem>
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            description="Make your own layout, trophy labels, trophy image and sound, and save them as presets"
            onClick={openEditor}
          >
            Achievement Creation
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Colors">
        <PanelSectionRow>
          <ColorButton
            color={settings.primaryColor}
            label="Primary"
            onChange={(color) => {
              update({primaryColor: color});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ColorButton
            color={settings.secondaryColor}
            label="Secondary"
            onChange={(color) => {
              update({secondaryColor: color});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ColorButton
            color={settings.accentColor}
            label="Accent / Glow"
            onChange={(color) => {
              update({accentColor: color});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ColorButton
            color={settings.textColor}
            label="Title Text"
            onChange={(color) => {
              update({textColor: color});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ColorButton
            color={settings.descColor}
            label="Description Text"
            onChange={(color) => {
              update({descColor: color});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem
            label="Label Border"
            description="Around the trophy label and unlock percentage"
            rgOptions={LABEL_BORDER_OPTIONS}
            selectedOption={settings.labelBorder}
            onChange={(option) => update({labelBorder: option.data})}
          />
        </PanelSectionRow>
        {settings.labelBorder !== 'off' && (
          <PanelSectionRow>
            <ColorButton
              color={settings.labelBorderColor}
              label="Label Border Color"
              onChange={(color) => update({labelBorderColor: color})}
            />
          </PanelSectionRow>
        )}
      </PanelSection>

      <PanelSection title="Style">
        <PanelSectionRow>
          <DropdownItem
            label="Banner Style"
            // Decorations that paint their own sky replace the toast banner;
            // the achievements page still uses it.
            description={
              hasDecorationBackground(settings.decorativeElements)
                ? 'Toast uses the decoration; still styles the achievements page'
                : undefined
            }
            rgOptions={BANNER_STYLE_OPTIONS}
            selectedOption={settings.bannerStyle}
            onChange={(option) => {
              update({bannerStyle: option.data});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem
            label="Icon Shape"
            rgOptions={ICON_SHAPE_OPTIONS}
            selectedOption={settings.iconShape}
            onChange={(option) => {
              update({iconShape: option.data});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ToggleField
            label="Icon Border"
            checked={settings.iconBorder}
            onChange={(checked) => {
              update({iconBorder: checked});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem
            label="Toast Shape"
            rgOptions={shapeOptions}
            selectedOption={settings.borderRadius}
            onChange={(option) => {
              update({borderRadius: option.data});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem
            label="Decorations"
            description="Animated overlay behind the toast text"
            rgOptions={DECORATION_OPTIONS}
            selectedOption={settings.decorativeElements}
            onChange={(option) => {
              update({decorativeElements: option.data});
            }}
          />
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Effects">
        {steamReducesMotion && (
          <PanelSectionRow>
            <ToggleField
              label="Animate anyway"
              description="Steam's Reduce Motion is on. Turn this off and toasts use simple fades instead of full animations."
              checked={settings.ignoreReducedMotion}
              onChange={(checked) => {
                update({ignoreReducedMotion: checked});
              }}
            />
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ToggleField
            label="Entrance Animation"
            description="Animate the toast as it appears"
            checked={settings.popupAnimation}
            onChange={(checked) => {
              update({popupAnimation: checked});
            }}
          />
        </PanelSectionRow>
        {settings.popupAnimation && (
          <PanelSectionRow>
            <DropdownItem
              label="Entrance Style"
              rgOptions={ENTRANCE_OPTIONS}
              selectedOption={settings.entranceStyle}
              onChange={(option) => {
                update({entranceStyle: option.data});
              }}
            />
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ToggleField
            label="Shine Sweep"
            description="Light sweeps across the toast on arrival"
            checked={settings.shineEnabled}
            onChange={(checked) => {
              update({shineEnabled: checked});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ToggleField
            label="Glow Effect"
            checked={settings.glowEnabled}
            onChange={(checked) => {
              update({glowEnabled: checked});
            }}
          />
        </PanelSectionRow>
        {settings.glowEnabled && (
          <PanelSectionRow>
            <SliderField
              label="Glow Intensity"
              value={settings.glowIntensity}
              min={5}
              max={50}
              step={5}
              onChange={(value) => {
                update({glowIntensity: value});
              }}
              showValue
            />
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ToggleField
            label="Trophy Tiers"
            description="Bronze, silver, gold or platinum by how many players have it"
            checked={settings.rarityEffects}
            onChange={(checked) => {
              update({rarityEffects: checked});
            }}
          />
        </PanelSectionRow>
        {settings.rarityEffects && (
          <PanelSectionRow>
            <DropdownItem
              label="Trophy Reveal"
              description="How the icon turns into its trophy"
              rgOptions={REVEAL_OPTIONS}
              selectedOption={settings.trophyReveal}
              onChange={(option) => {
                update({trophyReveal: option.data});
              }}
            />
          </PanelSectionRow>
        )}
        {settings.rarityEffects && (
          <PanelSectionRow>
            <DropdownItem
              label="Trophy Glow"
              description="How strongly a trophy glows while its toast is up, platinum included"
              rgOptions={TIER_GLOW_OPTIONS}
              selectedOption={settings.tierGlow}
              onChange={(option) => {
                update({tierGlow: option.data});
              }}
            />
          </PanelSectionRow>
        )}
        {(settings.rarityEffects ||
          (settings.popupAnimation && settings.entranceStyle === 'drop')) && (
          <PanelSectionRow>
            <ToggleField
              label="Icon Light Trace"
              description="The light that travels around the achievement icon; platinum keeps its own"
              checked={settings.iconTrace}
              onChange={(checked) => {
                update({iconTrace: checked});
              }}
            />
          </PanelSectionRow>
        )}
      </PanelSection>

      <PanelSection title="Position & Timing">
        <PanelSectionRow>
          <DropdownItem
            label="Position"
            description="Moves every Steam notification, not just achievements"
            rgOptions={POSITION_OPTIONS}
            selectedOption={settings.position}
            onChange={(option) => {
              update({position: option.data});
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <SliderField
            label="Display Duration"
            value={settings.duration / 1000}
            min={3}
            max={15}
            step={1}
            onChange={(seconds) => {
              update({duration: seconds * 1000});
            }}
            showValue
            valueSuffix="s"
          />
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Screenshots">
        <PanelSectionRow>
          <ToggleField
            label="Screenshot on Unlock"
            description="Saves a picture of your game with the pop-up to Pictures › Achievement Screenshots. Test toasts take one too."
            checked={settings.screenshotOnUnlock}
            onChange={(checked) => {
              update({screenshotOnUnlock: checked});
            }}
          />
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Reset">
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={() => {
              // The user's own presets are kept.
              const {userPresets, ...defaults} = DEFAULT_SETTINGS;
              update(defaults);
            }}
          >
            Reset to Default
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>
    </>
  );
}
