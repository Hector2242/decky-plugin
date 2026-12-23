import {
  addEventListener,
  definePlugin,
  removeEventListener,
  routerHook,
} from '@decky/api';
import {staticClasses} from '@decky/ui';

import {loadAsset} from './assets';
import {Editor} from './editor';
import {ensureMainWindowCss, removeMainWindowCss} from './main_window';
import {PaletteIcon} from './palette_icon';
import {Panel} from './panel';
import {
  type ThemeSettings,
  SETTINGS_CHANGED,
  getCurrentSettings,
  setCurrentSettings,
} from './settings';
import {
  acceptSavedSettings,
  getSettingsSnapshot,
  loadSettings,
  subscribeSettings,
} from './settings_persistence';
import {
  EDITOR_ROUTE,
  buildToastWindowCss,
  cancelScreenshot,
  installCompletionTracking,
  installDurationPatch,
  installQueuePolicy,
  installSoundPatch,
  installToastRenderPatch,
  toastQueueReady,
} from './steam';

const STARTUP_RETRY_MS = 1000;
const STARTUP_ATTEMPTS = 10;

// Imported files load ahead of the next toast, which needs them at once.
function preloadAssets(settings: ThemeSettings): void {
  for (const name of Object.values(settings.trophyImages)) void loadAsset(name);
  void loadAsset(settings.customSound);
}

function cleanup(steps: Array<() => void>): void {
  for (const step of steps.splice(0).reverse()) {
    try {
      step();
    } catch (error) {
      console.error('[AchievementCustomizer] cleanup failed', error);
    }
  }
}

// Decky Loader loads a plugin through the bundle's default export.
export default definePlugin(() => {
  const steps: Array<() => void> = [];
  const hooks: Array<() => void> = [];
  let unloaded = false;
  let attempts = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  steps.push(
    removeMainWindowCss,
    () => cleanup(hooks),
    () => clearTimeout(retry),
  );

  const applyCss = (): boolean => {
    try {
      const settings = getCurrentSettings();
      return ensureMainWindowCss(
        settings,
        buildToastWindowCss(settings.position),
      );
    } catch (error) {
      console.warn('[AchievementCustomizer] window CSS failed', error);
      return false;
    }
  };
  const start = (): void => {
    retry = undefined;
    if (unloaded) return;
    attempts++;
    try {
      if (hooks.length === 0 && toastQueueReady()) {
        const render = installToastRenderPatch();
        if (render) {
          hooks.push(render);
          hooks.push(installDurationPatch());
          hooks.push(installCompletionTracking());
          hooks.push(installSoundPatch());
          hooks.push(installQueuePolicy());
        }
      }
    } catch (error) {
      cleanup(hooks);
      console.warn(
        '[AchievementCustomizer] toast hooks could not start',
        error,
      );
    }
    const cssReady = applyCss();
    if (hooks.length > 0 && cssReady) return;
    if (attempts < STARTUP_ATTEMPTS) {
      retry = setTimeout(start, STARTUP_RETRY_MS);
    } else if (hooks.length === 0) {
      console.warn(
        '[AchievementCustomizer] Steam toast renderer or queue unavailable',
      );
    }
  };

  const onSettings = ({settings}: ReturnType<typeof getSettingsSnapshot>) => {
    if (unloaded) return;
    setCurrentSettings(settings);
    if (!settings.screenshotOnUnlock) cancelScreenshot();
    preloadAssets(settings);
    if (hooks.length === 0 && !retry && attempts >= STARTUP_ATTEMPTS) {
      attempts = 0;
      start();
    } else if (attempts > 0) {
      applyCss();
    }
  };

  try {
    routerHook.addRoute(EDITOR_ROUTE, Editor, {exact: true});
    steps.push(() => routerHook.removeRoute(EDITOR_ROUTE));
    steps.push(subscribeSettings(onSettings));
    onSettings(getSettingsSnapshot());
    // The backend also broadcasts edits made by a stale Quick Access panel.
    const onSettingsChanged = (stored: Partial<ThemeSettings>) => {
      if (!unloaded) acceptSavedSettings(stored);
    };
    addEventListener<[settings: Partial<ThemeSettings>]>(
      SETTINGS_CHANGED,
      onSettingsChanged,
    );
    steps.push(() => removeEventListener(SETTINGS_CHANGED, onSettingsChanged));
  } catch (error) {
    cleanup(steps);
    throw error;
  }
  start();
  void loadSettings().catch((error: unknown) => {
    console.error('[AchievementCustomizer] Failed to load settings', error);
  });

  return {
    name: 'Achievement Customizer',
    titleView: (
      // Older Decky builds leave staticClasses undefined on newer Steam.
      <div className={staticClasses?.Title}>Achievement Customizer</div>
    ),
    content: <Panel isActive={() => !unloaded} />,
    alwaysRender: true,
    icon: <PaletteIcon />,
    onDismount() {
      unloaded = true;
      cleanup(steps);
    },
  };
});
