import {callable} from '@decky/api';
import {
  type ThemeSettings,
  DEFAULT_SETTINGS,
  sanitizeSettings,
} from './settings';

type SettingsPatch = Partial<ThemeSettings>;
type SaveStatus = 'idle' | 'pending' | 'saved' | 'failed';
type SettingsSnapshot = {settings: ThemeSettings; status: SaveStatus};

function changedFields(
  before: ThemeSettings,
  after: ThemeSettings,
): SettingsPatch {
  const patch: SettingsPatch = {};
  const record: Partial<Record<keyof ThemeSettings, unknown>> = patch;
  for (const key of Object.keys(after) as Array<keyof ThemeSettings>) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      record[key] = after[key];
    }
  }
  return patch;
}

export function createSettingsOwner(
  read: () => Promise<SettingsPatch>,
  write: (patch: SettingsPatch) => Promise<boolean>,
  delay = 400,
) {
  let saved = sanitizeSettings(DEFAULT_SETTINGS);
  let snapshot: SettingsSnapshot = {settings: saved, status: 'idle'};
  let pending: SettingsPatch = {};
  let writing: SettingsPatch = {};
  let revision = 0;
  let request: Promise<boolean> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<(state: SettingsSnapshot) => void>();

  const publish = (status: SaveStatus) => {
    snapshot = {
      settings: sanitizeSettings({...saved, ...writing, ...pending}),
      status,
    };
    for (const listen of listeners) listen(snapshot);
  };

  const receive = (stored: SettingsPatch) => {
    revision++;
    saved = sanitizeSettings(stored);
    publish(snapshot.status);
  };

  async function persist(): Promise<boolean> {
    if (snapshot.status === 'failed') publish('pending');
    while (Object.keys(pending).length > 0) {
      writing = pending;
      pending = {};
      try {
        if (!(await write(writing)))
          throw new Error('Backend rejected the save');
      } catch (error) {
        // Changes made during the request take precedence when retrying.
        pending = {...writing, ...pending};
        writing = {};
        clearTimeout(timer);
        publish('failed');
        console.error('[AchievementCustomizer] Failed to save settings', error);
        return false;
      }
      revision++;
      saved = sanitizeSettings({...saved, ...writing});
      writing = {};
    }
    publish('saved');
    return true;
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer);
    if (request) return request;
    if (Object.keys(pending).length === 0) return Promise.resolve(true);
    // Defer the first write until the request is assigned, including in tests
    // or hosts where a write can synchronously emit a settings event.
    request = Promise.resolve()
      .then(persist)
      .finally(() => {
        request = undefined;
      });
    return request;
  }

  return {
    getSettingsSnapshot: () => snapshot,
    subscribeSettings: (listen: (state: SettingsSnapshot) => void) => {
      listeners.add(listen);
      return () => {
        listeners.delete(listen);
      };
    },
    acceptSavedSettings: receive,
    async loadSettings() {
      const atStart = revision;
      const stored = await read();
      if (revision === atStart) receive(stored);
    },
    editSettings(change: (current: ThemeSettings) => ThemeSettings) {
      const current = snapshot.settings;
      const patch = changedFields(current, change(current));
      if (Object.keys(patch).length === 0) return;
      pending = {...pending, ...patch};
      clearTimeout(timer);
      timer = setTimeout(() => {
        void flush();
      }, delay);
      publish('pending');
    },
    flushSettings: flush,
  };
}

const getSettings = callable<[], SettingsPatch>('get_settings');
const saveSettings = callable<[settings: SettingsPatch], boolean>(
  'save_settings',
);

// Decky can keep an earlier bundle's Quick Access panel mounted across reloads.
// A shared owner serializes writes from that panel and from the current editor.
// The original owner sanitizes away the label border fields on hot reload.
const ownerKey = Symbol.for('achievement-customizer.settings-owner.v2');
const host = globalThis as typeof globalThis & {
  [ownerKey]?: ReturnType<typeof createSettingsOwner>;
};
export const {
  getSettingsSnapshot,
  subscribeSettings,
  acceptSavedSettings,
  loadSettings,
  editSettings,
  flushSettings,
} = (host[ownerKey] ??= createSettingsOwner(getSettings, saveSettings));
