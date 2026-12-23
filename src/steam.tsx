/**
 * @fileoverview The only file that touches Valve and Decky internals. Every
 * access is optional and failures fall back to stock Steam behavior.
 */

import {type ToastData, callable, toaster} from '@decky/api';
import {
  ErrorBoundary,
  Navigation,
  afterPatch,
  beforePatch,
  callOriginal,
  findClassModule,
  replacePatch,
} from '@decky/ui';
import {
  Component,
  type ComponentType,
  type ReactNode,
  createElement,
} from 'react';

import {assetUrl} from './assets';
import {ensureMainWindowCss, mainDocument} from './main_window';
import {revealSettledMs} from './motion';
import {PLATINUM_SETTLED_MS} from './platinum';
import {type ToastPosition, getCurrentSettings} from './settings';
import {
  type ToastAchievement,
  type ToastEdge,
  AchievementToast,
  displayDuration,
  rarityTier,
} from './toast';

// EClientNotificationType.Achievement
const ACHIEVEMENT_TYPE = 5;
// Toast render locations: 1 = Gamepad UI popup, 3 = Quick Access notifications
// tray.
const POPUP_LOCATION = 1;
// Steam's notification sound ids; Decky's default is ToastMisc (6).
const SOUND_ACHIEVEMENT = 5;
// ProcessNotification's update kind: 0 = New, 1 = Update, 2 = Remove.
const NEW_NOTIFICATION = 0;
// ENotificationSource: 1 = client, 2 = server.
const CLIENT_SOURCE = 1;
const FIRST_TEST_NOTIFICATION_ID = 10000;
const CSS_CLASS_PATTERN = /^[A-Za-z0-9_-]+$/;

interface NotificationTarget {
  proto?: {fromObject?: (fields: Record<string, unknown>) => unknown};
  [key: string]: unknown;
}

interface NotificationStore {
  GetNotificationTargets?: () => Record<number, NotificationTarget | undefined>;
  ProcessNotification?: (
    target: NotificationTarget,
    toast: Record<string, unknown>,
    updateKind: number,
  ) => void;
  PopNextToastNotification?: (appId: number) => unknown;
  /** Steam's own "show a toast for this notification?", asked before queueing. */
  BShowToast?: (target: unknown, toast: unknown) => unknown;
  /** Tells the toast host that the head of the queue changed. */
  DispatchNextToast?: () => void;
  /** Toasts waiting their turn in Game Mode; the host shows one at a time. */
  m_rgNotificationToasts?: PoppedToast[];
  PlayNotificationSound?: (toast: unknown) => void;
  /** The sound Steam would play for a toast, or a falsy value for none. */
  ChooseSound?: (target: unknown, toast: unknown) => unknown;
  m_nNextTestNotificationID?: number;
}

interface ToastNotification {
  notificationID?: number;
  nToastDurationMS?: number;
  decky?: boolean;
  data?: unknown;
}

interface ToastGroup {
  eType?: number;
  decky?: boolean;
  notifications?: ToastNotification[];
}

interface ToastRenderProps {
  location?: number;
  group?: ToastGroup;
  onDismiss?: () => void;
}

interface PoppedToast {
  eType?: number;
  decky?: boolean;
  nToastDurationMS?: number;
  notificationID?: number;
  data?: unknown;
  /**
   * Set on some client toasts: the host then shows the toast until this
   * returns true and never reads its duration.
   */
  fnNotificationResolved?: () => boolean;
}

interface LibraryAchievement {
  strID?: unknown;
  bAchieved?: unknown;
  rtUnlocked?: unknown;
}

interface AchievementList {
  data?: {rgAchievements?: LibraryAchievement[]};
}

interface AppLifetimeEvent {
  unAppID?: number;
  bRunning?: boolean;
}

/** A deserialized protobuf message: each field is a getter method. */
interface ProtoMessage {
  [field: string]: (() => unknown) | undefined;
}

// Decky and Steam install these on the shared context's global object.
const steamGlobals = globalThis as typeof globalThis & {
  __TOASTER_INSTANCE?: {toastPatch?: {object?: {component?: unknown}}};
  NotificationStore?: NotificationStore;
  SteamClient?: {
    Apps?: {
      GetMyAchievementsForApp?: (appId: string) => Promise<AchievementList>;
    };
    GameSessions?: {
      RegisterForAppLifetimeNotifications?: (
        callback: (event: AppLifetimeEvent) => void,
      ) => {unregister?: () => void} | undefined;
    };
  };
  SteamUIStore?: {RunningApps?: Array<{appid?: number}>};
  appStore?: {
    GetAppOverviewByAppID?: (appId: number) => {display_name?: string} | null;
  };
};

const takeScreenshot = callable<[name: string], string>('take_screenshot');
const SCREENSHOT_DELAY_MS = 1000;
const SCREENSHOT_REVEAL_BUFFER_MS = 50;
const PLATINUM_SCREENSHOT_DELAY_MS = PLATINUM_SETTLED_MS + 400;

interface VisibleToast {
  key: number | string;
  root: HTMLElement;
  capture?: ReturnType<typeof setTimeout>;
  wantsCapture?: boolean;
  removeVisibilityCheck?: () => void;
}
let visibleToast: VisibleToast | undefined;

export function cancelScreenshot(): void {
  if (!visibleToast) return;
  clearTimeout(visibleToast.capture);
  visibleToast.capture = undefined;
  visibleToast.wantsCapture = false;
  visibleToast.removeVisibilityCheck?.();
  visibleToast.removeVisibilityCheck = undefined;
}

function captureUnlock(
  toast: VisibleToast,
  achievement: ToastAchievement,
): void {
  if (visibleToast !== toast || !toast.wantsCapture) return;
  const {root} = toast;
  if (
    !root.isConnected ||
    root.ownerDocument.hidden ||
    !root.getClientRects().length ||
    !getCurrentSettings().screenshotOnUnlock
  ) {
    cancelScreenshot();
    return;
  }
  cancelScreenshot();
  const game = gameName(achievement.appId);
  const name = game ? `${game} - ${achievement.name}` : achievement.name;
  const failed = (error: unknown): void => {
    console.warn('[AchievementCustomizer] screenshot failed', error);
    trace(toast.key, 'screenshot could not be saved');
    if (toastRuntimeActive) {
      toaster.toast({
        title: 'Screenshot failed',
        body: 'Achievement screenshot could not be saved.',
      });
    }
  };
  void takeScreenshot(name).then((path) => {
    if (!path) failed('Backend returned no file');
  }, failed);
}

function scheduleScreenshot(
  toast: VisibleToast,
  achievement: ToastAchievement,
  settings: ReturnType<typeof getCurrentSettings>,
  tier: ReturnType<typeof rarityTier>,
): void {
  if (!achievement.achieved || !getCurrentSettings().screenshotOnUnlock) return;
  const {root} = toast;
  const height = root.parentElement?.clientHeight ?? 0;
  const compact = height >= 40 && height < 100;
  // Follow the actual mounted presentation, including a host that expanded
  // after Steam had already committed a short duration.
  const ceremony = root.classList?.contains('ac-celebrate');
  const reduced =
    !settings.ignoreReducedMotion &&
    root.ownerDocument.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
  const settled =
    tier === 'none'
      ? 0
      : revealSettledMs(
          settings.trophyReveal,
          settings.duration,
          tier === 'platinum',
          {
            preserveHoth: settings.decorativeElements === 'pixel-hoth',
            iconSize: compact
              ? 40
              : settings.layout.custom
                ? settings.layout.icon.size
                : 48,
          },
          reduced,
        );
  const delay = ceremony
    ? reduced
      ? SCREENSHOT_DELAY_MS
      : PLATINUM_SCREENSHOT_DELAY_MS
    : Math.max(SCREENSHOT_DELAY_MS, settled + SCREENSHOT_REVEAL_BUFFER_MS);
  toast.wantsCapture = true;
  const page = root.ownerDocument;
  const onVisibility = () => {
    if (visibleToast === toast && page.hidden) cancelScreenshot();
  };
  page.addEventListener('visibilitychange', onVisibility);
  toast.removeVisibilityCheck = () =>
    page.removeEventListener('visibilitychange', onVisibility);
  const since = performance.now();
  toast.capture = setTimeout(() => {
    if (performance.now() - since >= settings.duration) {
      if (visibleToast === toast) cancelScreenshot();
      return;
    }
    captureUnlock(toast, achievement);
  }, delay);
}

/** The game's name as Steam's library shows it, if it knows the app. */
function gameName(appId: number): string | undefined {
  try {
    return (
      steamGlobals.appStore?.GetAppOverviewByAppID?.(appId)?.display_name ||
      undefined
    );
  } catch {
    return undefined;
  }
}

const logEvent = callable<[line: string], void>('log_event');

/**
 * Writes one stage of an achievement toast's life to the plugin's log
 * (received, popped, rendered, shown, revealed, closed, or why not), so a
 * toast that went wrong shows where it did.
 */
function trace(id: number | string | undefined, stage: string): void {
  logEvent(`#${id ?? '?'} ${stage}`).catch(() => {});
}

/** What an achievement toast is about: an unlock or progress, and of what. */
interface Subject {
  unlock: boolean;
  key: string;
}

// The achievement toast Steam's host has on screen, from its pop until it is
// taken down.
interface Showing {
  toast: PoppedToast;
  subject: Subject;
  /** When Steam popped the toast, and when its window first showed. */
  since: number;
  visibleSince?: number;
  /** The host's own dismiss, as it hands it to the renderer. */
  dismiss?: () => void;
  root?: HTMLElement;
  leaving?: boolean;
  /** Its reveal finished (the trophy covers the icon). */
  revealed?: boolean;
}
let showing: Showing | undefined;
// The toast whose render was last written to the log: a toast renders often.
let lastRendered: number | string | undefined;

function subjectOf(toast: PoppedToast | undefined): Subject | null {
  if (!toast || toast.eType !== ACHIEVEMENT_TYPE || toast.decky) return null;
  const achievement = readAchievement(toast.data);
  if (!achievement) return null;
  // Without an id two toasts cannot be told to be about one achievement.
  const key = achievement.id
    ? `${achievement.appId}:${achievement.id}`
    : `#${toast.notificationID}`;
  return {unlock: achievement.achieved, key};
}

// Past its display time by this much, a toast is no longer on screen.
const STALE_MS = 2000;

/**
 * The achievement toast on screen, if it still is: one whose window never
 * showed is never taken down, so its record is dropped once its time is up.
 */
function onScreenNow(): Showing | undefined {
  const lived = showing
    ? performance.now() - (showing.visibleSince ?? showing.since)
    : 0;
  if (showing && lived > (showing.toast.nToastDurationMS ?? 0) + STALE_MS) {
    showing = undefined;
  }
  return showing;
}

interface Unlock {
  achievementId: string;
  notificationID?: number;
  popped?: boolean;
  unlockedAt?: number;
}

interface AchievementSession {
  pending: Map<string, Unlock>;
  locked?: Set<string>;
  retryOnNotice?: boolean;
  waited?: boolean;
  release?: () => void;
}

// A distinct session object prevents an old snapshot from updating a restarted game.
const sessions = new Map<number, AchievementSession>();
const testCompletions = new Map<number, boolean>();
const completedNotices = new Set<number>();
const MAX_COMPLETED_NOTICES = 32;
let poppedCompletion:
  | {
      notificationID: number;
      completes: boolean;
      beforeRender?: PoppedToast;
    }
  | undefined;
let toastRuntimeActive = false;
const TEST_DISPATCH = Symbol.for('achievement-customizer.fireTestAchievement');
const sharedRuntime = globalThis as typeof globalThis & {
  [TEST_DISPATCH]?: (achievement: ToastAchievement) => void;
};

/** Calls a protobuf getter; a missing or throwing getter reads as undefined. */
function readField(message: ProtoMessage, field: string): unknown {
  try {
    return message[field]?.();
  } catch {
    return undefined;
  }
}

function stringField(message: ProtoMessage, field: string): string {
  const value = readField(message, field);
  return typeof value === 'string' ? value : '';
}

function numberField(message: ProtoMessage, field: string): number {
  const value = readField(message, field);
  // Steam's float fields can carry NaN or Infinity.
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function booleanField(message: ProtoMessage, field: string): boolean {
  const value = readField(message, field);
  return typeof value === 'boolean' ? value : true;
}

// The popup notification's `data` is the deserialized
// CClientNotificationAchievement protobuf.
function readAchievement(data: unknown): ToastAchievement | null {
  if (!data || typeof data !== 'object') return null;
  // Protobuf messages expose each field as a getter method.
  const message = data as ProtoMessage;
  const name = stringField(message, 'name');
  if (!name) return null;
  const globalPercent = numberField(message, 'global_achieved_pct');
  return {
    appId: numberField(message, 'appid'),
    id: stringField(message, 'achievement_id'),
    name,
    description: stringField(message, 'description'),
    image: stringField(message, 'image_url'),
    achieved: booleanField(message, 'achieved'),
    // Above 100% is bad data: treat it as unknown.
    globalPercent: globalPercent <= 100 ? globalPercent : 0,
    progress: {
      min: numberField(message, 'min_progress'),
      current: numberField(message, 'current_progress'),
      max: numberField(message, 'max_progress'),
    },
  };
}

// Marker carried by the fallback Decky toast so the render patch can pick it
// up.
interface MarkedToastData extends ToastData {
  achievementToast?: ToastAchievement;
}

function achievementFromProps(
  props: ToastRenderProps,
): ToastAchievement | null {
  const group = props.group;
  const first = group?.notifications?.[0];
  if (!group || !first) return null;
  // Steam wraps popups in its own group, so Decky's flag sits on the
  // notification there.
  if (group.decky || first.decky) {
    // Decky toasts carry the ToastData they were created with.
    const data = first.data as MarkedToastData | undefined;
    return data?.achievementToast ?? null;
  }
  if (group.eType !== ACHIEVEMENT_TYPE) return null;
  const achievement = readAchievement(first.data);
  if (
    achievement &&
    first.notificationID !== undefined &&
    poppedCompletion?.notificationID === first.notificationID
  ) {
    achievement.completesGame = poppedCompletion.completes;
    poppedCompletion.beforeRender = undefined;
  }
  return achievement;
}

// Steam's own route to a game's achievement list; its bare /achievements root
// renders an empty page on 2026 clients.
function openAchievements(appId: number): void {
  if (appId > 0) {
    Navigation.Navigate(`/library/app/${appId}/achievements/my/individual`);
  }
}

/** Route of the Achievement Creation page. */
export const EDITOR_ROUTE = '/achievement-customizer/creation';

/** Closes Quick Access and opens the Achievement Creation page. */
export function openEditor(): void {
  Navigation.CloseSideMenus();
  Navigation.Navigate(EDITOR_ROUTE);
}

/** Leaves the Achievement Creation page. */
export function closeEditor(): void {
  Navigation.NavigateBack();
}

interface GuardProps {
  id: number | string;
  original: ComponentType<ToastRenderProps>;
  renderProps: ToastRenderProps;
  children?: ReactNode;
}

/**
 * Catches an error thrown while the toast renders and shows Steam's own toast
 * in its place (a Valve boundary would show its error panel or nothing).
 */
class ToastGuard extends Component<GuardProps, {failed: boolean}> {
  override state = {failed: false};

  static getDerivedStateFromError(): {failed: boolean} {
    return {failed: true};
  }

  override componentDidCatch(error: unknown): void {
    console.warn('[AchievementCustomizer] toast render failed', error);
    trace(
      this.props.id,
      `error rendering, Steam's toast shown: ${String(error)}`,
    );
  }

  override render(): ReactNode {
    const {original, renderProps, children} = this.props;
    return this.state.failed ? createElement(original, renderProps) : children;
  }
}

/**
 * Renders achievement popups with AchievementToast and hands every other toast
 * back to Steam. Returns the uninstaller.
 *
 * Decky trampolines Valve's toast renderer and swaps its `component`; stacking
 * a patch on that same object lets this run first.
 */
export function installToastRenderPatch(): (() => void) | undefined {
  const host = steamGlobals.__TOASTER_INSTANCE?.toastPatch?.object;
  if (!host || typeof host.component !== 'function') {
    return undefined;
  }
  const render = (args: unknown[]) => {
    // Valve's renderer receives its props as the only argument.
    const props = args[0] as ToastRenderProps | undefined;
    if (!props || props.location !== POPUP_LOCATION) return callOriginal;
    const achievement = achievementFromProps(props);
    if (!achievement) return callOriginal;
    const current = getCurrentSettings();
    try {
      ensureMainWindowCss(current, buildToastWindowCss(current.position));
    } catch (error) {
      // Nothing thrown here may reach Steam's renderer: the toast still shows,
      // in the window as it is.
      console.warn('[AchievementCustomizer] window CSS failed', error);
    }
    const notification = props.group?.notifications?.[0];
    const onScreen =
      showing && showing.toast.notificationID === notification?.notificationID
        ? showing
        : undefined;
    if (onScreen) {
      // An unlock that came in before this progress toast first rendered
      // could not move it aside yet.
      if (!onScreen.dismiss && !onScreen.subject.unlock) {
        queueMicrotask(makeWay);
      }
      onScreen.dismiss = props.onDismiss;
    }
    // The reveal is centred in the time this toast is really shown: timed by
    // the setting alone, one that Steam shows for less would leave first.
    const shown = notification?.nToastDurationMS;
    const settings =
      typeof shown === 'number' && shown > 0 && shown !== current.duration
        ? {...current, duration: shown}
        : current;
    // Keyed per notification so a follow-up toast remounts and replays its
    // entrance.
    const key = notification?.notificationID ?? achievement.id;
    if (key !== lastRendered) {
      lastRendered = key;
      const tier = rarityTier(achievement, settings.rarityEffects);
      const trophy = tier === 'none' ? '' : settings.trophyImages[tier];
      // An imported file that has not loaded would show the built-in instead.
      const loaded = (name: string): string =>
        !name ? 'built-in' : assetUrl(name) ? 'custom' : 'custom, not loaded';
      trace(
        key,
        `rendered ${achievement.achieved ? tier : `progress (${tier})`}, reveal ${settings.trophyReveal}, glow ${settings.tierGlow}, preset ${settings.preset}, ${settings.position}, ${settings.duration} ms, trophy ${loaded(trophy)}, sound ${loaded(settings.customSound)}`,
      );
    }
    // What the log should see of this toast: the reveal ends in the trophy
    // (platinum's celebration reports none).
    const tierNow = rarityTier(achievement, settings.rarityEffects);
    const expectsReveal =
      achievement.achieved &&
      tierNow !== 'none' &&
      tierNow !== 'platinum' &&
      settings.trophyReveal !== 'off' &&
      settings.trophyReveal !== 'trophy';
    return createElement(
      ErrorBoundary,
      {key},
      createElement(
        ToastGuard,
        {
          id: key,
          original: patch.original as ComponentType<ToastRenderProps>,
          renderProps: props,
        },
        createElement(AchievementToast, {
          achievement,
          settings,
          mode: 'live',
          edgeOf: readToastEdge,
          onActivate: () => {
            if (visibleToast?.key === key) cancelScreenshot();
            stopAudio(key);
            openAchievements(achievement.appId);
            props.onDismiss?.();
          },
          onStage: (stage, root) => {
            if (!toastRuntimeActive) return;
            const mine = showing === onScreen ? onScreen : undefined;
            if (stage === 'shown') {
              if (onScreen && !mine) return;
              if (visibleToast?.root === root && visibleToast.key === key)
                return;
              if (visibleToast) stopAudio(visibleToast.key);
              cancelScreenshot();
              const now = performance.now();
              const visible = {key, root};
              visibleToast = visible;
              if (mine) {
                mine.root = root;
                mine.visibleSince = now;
              }
              trace(key, 'shown');
              scheduleScreenshot(visible, achievement, settings, tierNow);
              return;
            }
            const lived = mine
              ? ` after ${Math.round(performance.now() - (mine.visibleSince ?? mine.since))} ms`
              : '';
            if (stage === 'revealed') {
              if (mine) mine.revealed = true;
              trace(key, `revealed${lived}`);
              return;
            }
            const owned =
              visibleToast?.root === root && visibleToast.key === key;
            if (owned) {
              cancelScreenshot();
              visibleToast = undefined;
            }
            if (owned || mine || (!onScreen && !showing)) stopAudio(key);
            const why = mine?.leaving
              ? ', interrupted'
              : mine && expectsReveal && !mine.revealed
                ? ', no reveal reported'
                : '';
            trace(key, `${stage}${lived}${why}`);
            if (mine) showing = undefined;
          },
        }),
      ),
    );
  };
  const patch = replacePatch(host, 'component', (args: unknown[]) => {
    try {
      return render(args);
    } catch (error: unknown) {
      // Steam's own toast is better than none.
      console.warn('[AchievementCustomizer] toast render failed', error);
      trace(
        undefined,
        `error rendering, Steam's toast shown: ${String(error)}`,
      );
      return callOriginal;
    }
  });
  toastRuntimeActive = true;
  sharedRuntime[TEST_DISPATCH] = sendTestAchievement;
  return () => {
    toastRuntimeActive = false;
    cancelScreenshot();
    visibleToast = undefined;
    if (sharedRuntime[TEST_DISPATCH] === sendTestAchievement) {
      delete sharedRuntime[TEST_DISPATCH];
    }
    patch.unpatch();
  };
}

/** Whether Steam's toast queue is ready to accept the runtime hooks. */
export function toastQueueReady(): boolean {
  return (
    typeof steamGlobals.NotificationStore?.PopNextToastNotification ===
    'function'
  );
}

/**
 * Applies the user's display duration to achievement toasts. Returns the
 * uninstaller.
 *
 * The toast host takes the next toast from PopNextToastNotification right
 * before rendering it and reads nToastDurationMS from that object.
 * (ProcessNotification is a bound, non-writable MobX action.)
 */
export function installDurationPatch(): () => void {
  const store = steamGlobals.NotificationStore;
  if (!store || typeof store.PopNextToastNotification !== 'function') {
    return () => {};
  }
  // The handler gets the call's arguments, then its return value.
  const patch = afterPatch(
    store,
    'PopNextToastNotification',
    (...[, popped]: [unknown[], unknown]) => {
      // The store's queue holds toast objects (or nothing).
      const toast = popped as PoppedToast | undefined;
      if (toast && toast.eType === ACHIEVEMENT_TYPE && !toast.decky) {
        toast.nToastDurationMS = getCurrentSettings().duration;
        if (toast.fnNotificationResolved) {
          // Left in, Steam would take the toast down whenever its client
          // says so: before the reveal, or with no exit.
          toast.fnNotificationResolved = undefined;
          trace(
            toast.notificationID,
            'Steam would end this toast itself: shown for the Display Duration instead',
          );
        }
      }
      return popped;
    },
  );
  return () => {
    patch.unpatch();
  };
}

/**
 * The queue policy: an unlock never waits behind progress. Among the
 * achievement toasts waiting in Steam's queue the unlocks go first, in the
 * order they came, and progress follows; progress for an achievement whose
 * unlock is waiting or on screen is out of date and is dropped. Toasts of
 * other kinds keep their places. Returns the ids of the dropped toasts.
 */
function prioritizeUnlocks(store: NotificationStore): number[] {
  const queue = store.m_rgNotificationToasts;
  if (!Array.isArray(queue) || queue.length === 0) return [];
  const subjects = queue.map(subjectOf);
  const unlocked = new Set<string>();
  const shown = onScreenNow();
  if (shown?.subject.unlock) unlocked.add(shown.subject.key);
  for (const subject of subjects) {
    if (subject?.unlock) unlocked.add(subject.key);
  }
  const unlocks: PoppedToast[] = [];
  const progress: PoppedToast[] = [];
  const dropped: number[] = [];
  queue.forEach((toast, index) => {
    const subject = subjects[index];
    if (!subject) return;
    if (subject.unlock) {
      unlocks.push(toast);
    } else if (unlocked.has(subject.key)) {
      dropped.push(toast.notificationID ?? -1);
    } else {
      progress.push(toast);
    }
  });
  // Each achievement toast's place is refilled in the new order; the places
  // of dropped ones close up.
  const ordered = [...unlocks, ...progress];
  const next = queue.flatMap((toast, index) =>
    subjects[index] ? ordered.splice(0, 1) : [toast],
  );
  if (next.every((toast, index) => toast === queue[index]) && !dropped.length) {
    return dropped;
  }
  const head = queue[0];
  queue.splice(0, queue.length, ...next);
  if (queue[0] !== head) store.DispatchNextToast?.();
  return dropped;
}

// How long the progress toast on screen takes to fade for a waiting unlock.
const MAKE_WAY_MS = 180;
// A progress toast that was up for less than this has not been read yet.
const PROGRESS_READ_MS = 2500;
// Progress toasts put back after an unlock: Steam's host plays a toast's sound
// each time it mounts, and this one was heard on its first showing.
const returned = new Set<number>();
const MAX_RETURNED = 32;
// The fade-out of makeWay, between its start and the dismiss.
let makingWay: ReturnType<typeof setTimeout> | undefined;

/**
 * Takes the progress toast on screen down for an unlock that is waiting: it
 * fades out and Steam's host shows the unlock next, instead of after the
 * progress toast's whole display time. Progress for another achievement that
 * was up for less than PROGRESS_READ_MS comes back after the unlocks; any
 * other has been read, or is out of date, and is done.
 */
function makeWay(): void {
  const store = steamGlobals.NotificationStore;
  const queue = store?.m_rgNotificationToasts;
  const current = onScreenNow();
  if (!store || !Array.isArray(queue) || !current?.dismiss) return;
  if (current.subject.unlock || current.leaving) return;
  const seen =
    current.visibleSince === undefined
      ? 0
      : Math.round(performance.now() - current.visibleSince);
  const waiting = queue
    .map(subjectOf)
    .filter((subject) => subject?.unlock)
    .map((subject) => subject?.key);
  if (waiting.length === 0) return;
  current.leaving = true;
  const outOfDate = waiting.includes(current.subject.key);
  const comesBack = !outOfDate && seen < PROGRESS_READ_MS;
  if (comesBack) {
    queue.unshift(current.toast);
    // Only a toast whose window showed it has been heard: one put back
    // earlier still has its first showing, and its sound, to come.
    if (current.root && current.toast.notificationID !== undefined) {
      returned.add(current.toast.notificationID);
      if (returned.size > MAX_RETURNED) {
        returned.delete(returned.values().next().value as number);
      }
    }
    prioritizeUnlocks(store);
  }
  let outcome = 'done';
  if (outOfDate) outcome = 'out of date';
  if (comesBack) outcome = 'comes back after it';
  trace(
    current.toast.notificationID,
    `made way for an unlock after ${seen} ms, ${outcome}`,
  );
  try {
    const card =
      current.root?.querySelector?.<HTMLElement>('.ac-card') ?? current.root;
    const opacity =
      card?.ownerDocument?.defaultView?.getComputedStyle(card).opacity;
    card?.animate(
      {opacity: [opacity || '1', '0']},
      {duration: MAKE_WAY_MS, easing: 'ease-in', fill: 'forwards'},
    );
  } catch {
    // Without the fade it leaves at once.
  }
  makingWay = setTimeout(
    () => {
      makingWay = undefined;
      // The host's dismiss takes down whatever toast is up by now: if this
      // one has left by itself meanwhile, it would hide the unlock.
      if (showing === current) {
        stopAudio(current.toast.notificationID);
        current.dismiss?.();
      }
    },
    current.root ? MAKE_WAY_MS : 0,
  );
}

// Steam has decided to show `toast` and has queued it (or not).
function onArrival(
  store: NotificationStore,
  toast: PoppedToast,
  subject: Subject,
): void {
  const what = `${subject.unlock ? 'unlock' : 'progress'} ${subject.key}`;
  const queue = store.m_rgNotificationToasts;
  // By id: Steam's queue is a MobX array, which holds its own copy of the
  // toast it was given.
  const placeOf = (): number =>
    Array.isArray(queue)
      ? queue.findIndex(
          (queued) => queued.notificationID === toast.notificationID,
        )
      : -1;
  if (!Array.isArray(queue) || placeOf() < 0) {
    trace(toast.notificationID, `received ${what}, not in Steam's toast queue`);
    return;
  }
  const dropped = prioritizeUnlocks(store);
  const place = placeOf();
  const stale = dropped.filter((id) => id !== toast.notificationID);
  trace(
    toast.notificationID,
    place < 0
      ? `received ${what}, dropped: its unlock is waiting or on screen`
      : `received ${what}, queued ${place + 1} of ${queue.length}${stale.length > 0 ? `, dropped out-of-date progress #${stale.join(' #')}` : ''}`,
  );
  if (subject.unlock) makeWay();
}

/**
 * Keeps unlocks ahead of progress toasts (prioritizeUnlocks, makeWay) and
 * writes each achievement toast's arrival and pop to the log. Returns the
 * uninstaller. Install it after the duration and completion patches: it logs
 * what they decided.
 *
 * ProcessNotification cannot be patched (a bound MobX action); BShowToast is
 * the plain method it calls on every notification just before queueing it.
 */
export function installQueuePolicy(): () => void {
  const store = steamGlobals.NotificationStore;
  if (!store || typeof store.PopNextToastNotification !== 'function') {
    return () => {};
  }
  const cleanup: Array<() => void> = [];
  let active = true;
  const stop = () => {
    active = false;
    clearTimeout(makingWay);
    makingWay = undefined;
    returned.clear();
    showing = undefined;
    runCleanups(cleanup);
  };
  try {
    // Also here, so the order holds on a client without BShowToast.
    const order = beforePatch(store, 'PopNextToastNotification', () => {
      try {
        prioritizeUnlocks(store);
      } catch (error: unknown) {
        console.warn('[AchievementCustomizer] queue order failed', error);
      }
    });
    cleanup.push(() => order.unpatch());
    const pop = afterPatch(
      store,
      'PopNextToastNotification',
      (...[, popped]: [unknown[], unknown]) => {
        const toast = popped as PoppedToast | undefined;
        const subject = subjectOf(toast);
        if (toast) {
          cancelScreenshot();
          visibleToast = undefined;
          stopAudio();
        }
        if (toast && subject) {
          showing = {toast, subject, since: performance.now()};
          const share = readAchievement(toast.data)?.globalPercent ?? 0;
          const completes =
            poppedCompletion?.notificationID === toast.notificationID &&
            poppedCompletion?.completes === true;
          trace(
            toast.notificationID,
            `popped ${subject.unlock ? 'unlock' : 'progress'} ${subject.key}, share ${share}%, completes game ${completes}, ${toast.nToastDurationMS} ms, ${store.m_rgNotificationToasts?.length ?? '?'} waiting`,
          );
        } else if (toast) {
          showing = undefined;
        }
        return popped;
      },
    );
    cleanup.push(() => pop.unpatch());
    if (typeof store.BShowToast === 'function') {
      const arrival = afterPatch(
        store,
        'BShowToast',
        (...[args, shown]: [unknown[], unknown]) => {
          const toast = args[1] as PoppedToast | undefined;
          const subject = subjectOf(toast);
          if (toast && subject && shown) {
            // Steam queues the toast right after this call returns.
            queueMicrotask(() => {
              if (!active) return;
              try {
                onArrival(store, toast, subject);
              } catch (error: unknown) {
                console.warn('[AchievementCustomizer] arrival failed', error);
              }
            });
          } else if (toast && subject) {
            trace(
              toast.notificationID,
              `received ${subject.unlock ? 'unlock' : 'progress'} ${subject.key}, not shown: Steam's notification settings`,
            );
          }
          return shown;
        },
      );
      cleanup.push(() => arrival.unpatch());
    }
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

function runCleanups(cleanup: Array<() => void>): void {
  for (const uninstall of cleanup.splice(0).reverse()) {
    try {
      uninstall();
    } catch (error) {
      console.warn('[AchievementCustomizer] hook cleanup failed', error);
    }
  }
}

interface PlayingSound {
  key?: number;
  audio: HTMLAudioElement;
  timeout?: ReturnType<typeof setTimeout>;
}
let playing: PlayingSound | undefined;

function stopAudio(key?: number | string): void {
  const sound = playing;
  if (!sound || (key !== undefined && sound.key !== key)) return;
  playing = undefined;
  clearTimeout(sound.timeout);
  sound.audio.pause();
}

/**
 * Plays the user's imported sound in place of Steam's achievement sound.
 * Returns the uninstaller.
 *
 * Steam plays a toast's sound through PlayNotificationSound as the toast
 * shows; its ChooseSound applies Steam's own "play a sound" setting.
 */
export function installSoundPatch(): () => void {
  const store = steamGlobals.NotificationStore;
  if (!store || typeof store.PlayNotificationSound !== 'function') {
    return () => {};
  }
  const patch = replacePatch(
    store,
    'PlayNotificationSound',
    (args: unknown[]) => {
      const toast = args[0] as PoppedToast | undefined;
      if (
        toast?.eType === ACHIEVEMENT_TYPE &&
        returned.has(toast.notificationID ?? -1)
      ) {
        return undefined;
      }
      if (
        playing &&
        playing.key === toast?.notificationID &&
        toast?.eType === ACHIEVEMENT_TYPE
      ) {
        return undefined;
      }
      stopAudio();
      const settings = getCurrentSettings();
      const url = assetUrl(settings.customSound);
      if (!url || toast?.eType !== ACHIEVEMENT_TYPE) return callOriginal;
      try {
        const target = store.GetNotificationTargets?.()[ACHIEVEMENT_TYPE];
        if (store.ChooseSound && !store.ChooseSound(target, toast)) {
          return undefined;
        }
        const audio = new Audio(url);
        const sound: PlayingSound = {key: toast.notificationID, audio};
        playing = sound;
        audio.play().catch((error: unknown) => {
          if (playing !== sound) return;
          stopAudio();
          console.warn('[AchievementCustomizer] custom sound failed', error);
          patch.original.call(store, toast);
        });
        // Keep a cap if Steam never mounts the toast or reports its dismissal.
        sound.timeout = setTimeout(() => {
          if (playing === sound) stopAudio();
        }, toast.nToastDurationMS || settings.duration);
        return undefined;
      } catch (error: unknown) {
        stopAudio();
        console.warn('[AchievementCustomizer] custom sound failed', error);
        return callOriginal;
      }
    },
  );
  return () => {
    stopAudio();
    patch.unpatch();
  };
}

function nativeDuration(
  achievement: Pick<ToastAchievement, 'achieved' | 'completesGame'>,
): number {
  const settings = getCurrentSettings();
  try {
    const doc = mainDocument();
    const view = doc?.defaultView ?? globalThis;
    const reduce =
      view.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const duration = displayDuration(settings, achievement, reduce);
    // Only reserve extra time once we can expand the host. A missing
    // window or placeholder leaves Steam's compact card without a ceremony.
    if (
      duration > settings.duration &&
      !ensureMainWindowCss(settings, buildToastWindowCss(settings.position))
    )
      return settings.duration;
    return duration;
  } catch {
    return settings.duration;
  }
}

function reserveCeremony(toast: PoppedToast): void {
  toast.nToastDurationMS = Math.max(
    toast.nToastDurationMS ?? 0,
    nativeDuration({achieved: true, completesGame: true}),
  );
}

function applyUnlock(session: AchievementSession, unlock: Unlock): void {
  const {locked} = session;
  if (
    locked?.delete(unlock.achievementId) &&
    locked.size === 0 &&
    unlock.notificationID !== undefined
  ) {
    // Steam can pop during the first snapshot. Until the renderer reads
    // the notification we can still promote it and reserve its full time.
    // Once committed, never change its tier or leak its ID to a later toast.
    if (unlock.popped) {
      if (
        poppedCompletion?.notificationID === unlock.notificationID &&
        poppedCompletion.beforeRender
      ) {
        poppedCompletion.completes = true;
        reserveCeremony(poppedCompletion.beforeRender);
      }
      return;
    }
    completedNotices.add(unlock.notificationID);
    if (completedNotices.size > MAX_COMPLETED_NOTICES) {
      completedNotices.delete(completedNotices.values().next().value as number);
    }
  }
}

// A launch lookup can already include the unlock that arrived while it
// was in flight. Only recover a transition with a unique latest timestamp
// matching that pending notice. Never infer one from 100% alone.
function freshCompletion(
  list: LibraryAchievement[],
  pending: Map<string, Unlock>,
  started: number,
): string | undefined {
  let latest = 0;
  let id: string | undefined;
  for (const row of list) {
    const time = row.rtUnlocked;
    if (typeof time !== 'number' || !Number.isSafeInteger(time) || time <= 0)
      return;
    if (time === latest) id = undefined;
    if (time > latest) {
      latest = time;
      id = row.strID as string;
    }
  }
  if (
    id &&
    latest >= started &&
    latest <= Math.floor(Date.now() / 1000) &&
    pending.get(id)?.unlockedAt === latest
  )
    return id;
  return;
}

async function loadLocked(appId: number, retried = false): Promise<void> {
  const session: AchievementSession = {pending: new Map()};
  const started = Math.floor(Date.now() / 1000);
  sessions.set(appId, session);
  try {
    const list = (
      await steamGlobals.SteamClient?.Apps?.GetMyAchievementsForApp?.(
        String(appId),
      )
    )?.data?.rgAchievements;
    if (sessions.get(appId) !== session || !Array.isArray(list) || !list.length)
      return;
    if (
      list.some(
        (a) =>
          typeof a?.strID !== 'string' ||
          !a.strID ||
          typeof a.bAchieved !== 'boolean',
      )
    )
      return;
    session.locked = new Set(
      list.filter((a) => !a.bAchieved).map((a) => a.strID as string),
    );
    if (!session.locked.size && session.pending.size) {
      const last = freshCompletion(list, session.pending, started);
      if (last) session.locked.add(last);
    }
    for (const unlock of session.pending.values()) applyUnlock(session, unlock);
  } catch (error: unknown) {
    console.warn(
      '[AchievementCustomizer] could not load achievements of',
      appId,
      error,
    );
  } finally {
    session.pending.clear();
    session.release?.();
    if (!session.locked && sessions.get(appId) === session) {
      if (retried) sessions.delete(appId);
      else session.retryOnNotice = true;
    }
  }
}

function noteUnlock(toast: PoppedToast, canShow = true, popping = false): void {
  if (
    toast.eType !== ACHIEVEMENT_TYPE ||
    toast.decky ||
    testCompletions.has(toast.notificationID ?? -1)
  )
    return;
  // Completion needs identity and achieved state, even when an incomplete
  // protobuf would be unsuitable to render as a toast.
  const data = toast.data as ProtoMessage | undefined;
  if (!data) return;
  const appId = numberField(data, 'appid');
  // The game can start before Steam's achievements API is ready. Retry
  // once on real activity, including progress, and only for a running game.
  if (sessions.get(appId)?.retryOnNotice) void loadLocked(appId, true);
  const session = sessions.get(appId);
  if (!session || readField(data, 'achieved') !== true) return;
  const achievementId = stringField(data, 'achievement_id');
  if (!achievementId) return;
  const unlock: Unlock = {
    achievementId,
    notificationID: canShow ? toast.notificationID : undefined,
  };
  if (session.locked) applyUnlock(session, unlock);
  else {
    unlock.unlockedAt = numberField(data, 'rtime_unlocked');
    const pending = session.pending.get(achievementId) ?? unlock;
    if (popping && pending.notificationID === toast.notificationID)
      pending.popped = true;
    session.pending.set(achievementId, pending);
  }
}

function decideCompletion(toast: PoppedToast): boolean {
  const id = toast.notificationID;
  if (id !== undefined && testCompletions.has(id)) {
    const completes = testCompletions.get(id) === true;
    testCompletions.delete(id);
    return completes;
  }
  noteUnlock(toast, true, true);
  return id !== undefined && completedNotices.delete(id);
}

// Steam can commit the tier synchronously when it sees a new queue head.
// Give an in-flight launch snapshot one short chance to identify a final
// unlock. Steam retains the actual queue entry, duration and sound throughout.
const SNAPSHOT_GRACE_MS = 180;

function waitForSnapshot(store: NotificationStore): boolean {
  const head = store.m_rgNotificationToasts?.[0];
  if (
    head?.eType !== ACHIEVEMENT_TYPE ||
    head.decky ||
    head.notificationID === undefined ||
    !head.data
  )
    return false;
  const data = head.data as ProtoMessage;
  const session = sessions.get(numberField(data, 'appid'));
  if (!session || session.locked || !session.pending.size) return false;
  const unlock = session.pending.get(stringField(data, 'achievement_id'));
  if (
    unlock?.notificationID !== head.notificationID ||
    unlock.popped ||
    readField(data, 'achieved') !== true
  )
    return false;
  if (session.release) return true;
  if (session.waited) return false;
  session.waited = true;
  const release = () => {
    clearTimeout(timer);
    session.release = undefined;
    // Let unpatching or game shutdown finish before notifying the host.
    queueMicrotask(() => {
      if (
        store.m_rgNotificationToasts?.[0]?.notificationID ===
        head.notificationID
      )
        store.DispatchNextToast?.();
    });
  };
  const timer = setTimeout(release, SNAPSHOT_GRACE_MS);
  session.release = release;
  return true;
}

/** Tracks unlocks on arrival even when Steam suppresses their popups. */
export function installCompletionTracking(): () => void {
  const store = steamGlobals.NotificationStore;
  if (!store || typeof store.PopNextToastNotification !== 'function') {
    return () => {};
  }
  const cleanup: Array<() => void> = [];
  const stop = () => {
    for (const session of sessions.values()) session.release?.();
    sessions.clear();
    testCompletions.clear();
    completedNotices.clear();
    poppedCompletion = undefined;
    runCleanups(cleanup);
  };
  try {
    const patch = afterPatch(
      store,
      'PopNextToastNotification',
      (...[, popped]: [unknown[], unknown]) => {
        const toast = popped as PoppedToast | undefined;
        if (
          toast?.eType === ACHIEVEMENT_TYPE &&
          !toast.decky &&
          toast.notificationID !== undefined
        ) {
          poppedCompletion = {
            notificationID: toast.notificationID,
            completes: decideCompletion(toast),
            beforeRender: toast,
          };
          if (poppedCompletion.completes) reserveCeremony(toast);
        }
        return popped;
      },
    );
    cleanup.push(() => patch.unpatch());
    if (typeof store.BShowToast === 'function') {
      if (typeof store.DispatchNextToast === 'function') {
        const dispatch = replacePatch(store, 'DispatchNextToast', () =>
          waitForSnapshot(store) ? undefined : callOriginal,
        );
        cleanup.push(() => dispatch.unpatch());
      }
      const arrival = afterPatch(
        store,
        'BShowToast',
        (...[args, shown]: [unknown[], unknown]) => {
          const toast = args[1] as PoppedToast | undefined;
          if (toast) noteUnlock(toast, Boolean(shown));
          if (!shown && toast?.notificationID !== undefined)
            testCompletions.delete(toast.notificationID);
          return shown;
        },
      );
      cleanup.push(() => arrival.unpatch());
    }
    let active = true;
    cleanup.push(() => {
      active = false;
    });
    try {
      const lifetime =
        steamGlobals.SteamClient?.GameSessions?.RegisterForAppLifetimeNotifications?.(
          (event) => {
            if (!active || !event.unAppID) return;
            if (event.bRunning) {
              if (!sessions.has(event.unAppID)) void loadLocked(event.unAppID);
            } else {
              sessions.get(event.unAppID)?.release?.();
              sessions.delete(event.unAppID);
            }
          },
        );
      if (lifetime) cleanup.push(() => lifetime.unregister?.());
    } catch (error: unknown) {
      console.warn(
        '[AchievementCustomizer] game start events unavailable',
        error,
      );
    }
    for (const app of steamGlobals.SteamUIStore?.RunningApps ?? []) {
      if (app.appid && !sessions.has(app.appid)) void loadLocked(app.appid);
    }
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

/**
 * Sends a real achievement notification through Steam's own pipeline (same
 * sound, renderer and duration as an unlock) without adding it to the tray.
 * Falls back to a Decky toast that the render patch also handles.
 */
export function fireTestAchievement(achievement: ToastAchievement): void {
  (sharedRuntime[TEST_DISPATCH] ?? sendTestAchievement)(achievement);
}

function sendTestAchievement(achievement: ToastAchievement): void {
  const store = steamGlobals.NotificationStore;
  const target = store?.GetNotificationTargets?.()[ACHIEVEMENT_TYPE];
  const fromObject = target?.proto?.fromObject;
  if (store?.ProcessNotification && target && fromObject) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const id = store.m_nNextTestNotificationID ?? FIRST_TEST_NOTIFICATION_ID;
    try {
      const data = fromObject.call(target.proto, {
        achievement_id: achievement.id,
        appid: achievement.appId,
        name: achievement.name,
        description: achievement.description,
        image_url: achievement.image,
        achieved: achievement.achieved,
        rtime_unlocked: achievement.achieved ? nowSeconds : 0,
        min_progress: achievement.progress?.min ?? 0,
        current_progress: achievement.progress?.current ?? 0,
        max_progress: achievement.progress?.max ?? 0,
        global_achieved_pct: achievement.globalPercent,
      });
      store.m_nNextTestNotificationID = id + 1;
      testCompletions.set(id, achievement.completesGame === true);
      store.ProcessNotification(
        {...target, fnTray: null},
        {
          notificationID: id,
          rtCreated: nowSeconds,
          eType: ACHIEVEMENT_TYPE,
          nToastDurationMS: 0,
          eSource: CLIENT_SOURCE,
          data,
          bNewIndicator: true,
        },
        NEW_NOTIFICATION,
      );
      return;
    } catch (error: unknown) {
      testCompletions.delete(id);
      console.warn(
        '[AchievementCustomizer] native test toast failed, using Decky toast',
        error,
      );
    }
  }

  const toast: MarkedToastData = {
    title: achievement.name,
    body: achievement.description,
    logo: createElement('img', {
      src: achievement.image,
      style: {width: 40, height: 40, objectFit: 'cover'},
    }),
    sound: SOUND_ACHIEVEMENT,
    duration: nativeDuration(achievement),
    achievementToast: achievement,
  };
  toaster.toast(toast);
}

/**
 * Class names of Steam's toast placeholder module, resolved by semantic key or
 * by what their rules do, so re-hashed builds keep working. Missing ones mean
 * the window stays stock size.
 */
export interface ToastWindowClasses {
  placeholder: string;
  inGame: string;
  positionLeft: string;
}

// Cached once found; a failed lookup is retried on the next call.
let cachedWindowModule: ToastWindowClasses | undefined;
interface ToastWindowCssMatch {
  sheet: CSSStyleSheet;
  classes: ToastWindowClasses;
}

// The two rule shapes read from Steam's stylesheets: `.a > *` and `.a.b`.
const CLASS_NAME = '([A-Za-z0-9_-]+)';
const CHILD_RULE = new RegExp(`^\\.${CLASS_NAME}\\s*>\\s*\\*$`);
const PAIR_RULE = new RegExp(`^\\.${CLASS_NAME}\\.${CLASS_NAME}$`);

/**
 * Steam's toast window classes read from the main window's stylesheets, for
 * clients whose bundle no longer exports them by name (the December 2026
 * client inlines the hashes; its rules are the same). They are found by what
 * they do: the popup delays its child's exit by `--toast-duration`, its
 * left-side class sets `left`, the placeholder shares that class, and only the
 * placeholder's in-game class has a negative `bottom`.
 */
export function toastWindowClassesFromCss(
  windowDocument: Document | null,
): ToastWindowClasses | null {
  return (
    findToastWindowClassesInSheets(
      Array.from(windowDocument?.styleSheets ?? []),
    )?.classes ?? null
  );
}

function findToastWindowClassesInSheets(
  sheets: CSSStyleSheet[],
): ToastWindowCssMatch | null {
  for (const sheet of sheets) {
    let rules: CSSStyleRule[];
    try {
      // Duck-typed: the rules belong to another window's realm.
      rules = Array.from(sheet.cssRules).filter(
        (rule): rule is CSSStyleRule => 'selectorText' in rule,
      );
    } catch {
      continue;
    }
    // The selector first: reading a rule's style is the slow part.
    const popupRule = rules.find(
      (rule) =>
        CHILD_RULE.test(rule.selectorText) &&
        rule.style.animationDelay?.includes('--toast-duration'),
    );
    const popup = popupRule && CHILD_RULE.exec(popupRule.selectorText)?.[1];
    if (!popup) continue;
    const pairs = rules.flatMap((rule) => {
      const match = PAIR_RULE.exec(rule.selectorText);
      return match
        ? [{base: match[1], extra: match[2], style: rule.style}]
        : [];
    });
    const positionLeft = pairs.find(
      (pair) => pair.base === popup && pair.style.left,
    )?.extra;
    const placeholder = pairs.find(
      (pair) => pair.extra === positionLeft && pair.base !== popup,
    )?.base;
    const inGame = pairs.find(
      (pair) =>
        pair.base === placeholder &&
        parseFloat(pair.style.bottom) < 0 &&
        !pair.style.top,
    )?.extra;
    if (placeholder && inGame && positionLeft) {
      return {sheet, classes: {placeholder, inGame, positionLeft}};
    }
  }
  return null;
}

// Reading ~25,000 rules takes about 120 ms on the Deck. Keep the match while
// its stylesheet remains attached, or rescan a miss when the sheet list changes.
const windowClassScans = new WeakMap<
  Document,
  {
    sheets: CSSStyleSheet[];
    match: ToastWindowCssMatch | null;
  }
>();

function resolveToastWindowClasses(): ToastWindowClasses | null {
  if (cachedWindowModule) return cachedWindowModule;
  const windowDocument = mainDocument();
  const sheets = Array.from(windowDocument?.styleSheets ?? []);
  const prior = windowDocument && windowClassScans.get(windowDocument);
  if (prior?.match && sheets.includes(prior.match.sheet))
    return prior.match.classes;
  try {
    const classModule =
      findClassModule(
        (candidate) =>
          candidate.GamepadToastPlaceholder && candidate.GamepadToastPopup,
      ) ?? {};
    const pick = (key: string): string =>
      CSS_CLASS_PATTERN.test(classModule[key] ?? '') ? classModule[key] : '';
    const resolved = {
      placeholder: pick('GamepadToastPlaceholder'),
      inGame: pick('InGame'),
      positionLeft: pick('PositionLeft'),
    };
    if (resolved.placeholder && resolved.inGame && resolved.positionLeft) {
      cachedWindowModule = resolved;
      return resolved;
    }
  } catch (error: unknown) {
    console.warn(
      '[AchievementCustomizer] toast placeholder classes unavailable:',
      error,
    );
  }
  if (
    !windowDocument ||
    (prior &&
      sheets.length === prior.sheets.length &&
      sheets.every((sheet, i) => sheet === prior.sheets[i]))
  ) {
    return null;
  }
  const match = findToastWindowClassesInSheets(sheets);
  windowClassScans.set(windowDocument, {sheets, match});
  return match?.classes ?? null;
}

/**
 * Returns the CSS that grows Steam's toast window to 320x128 and moves it to
 * the chosen position, or an empty string when its classes cannot be resolved.
 *
 * Steam sizes and places the notification window from this placeholder
 * (stock: 300x40 plus 20px padding on top/bottom/left, 30px from the bottom or
 * 50px from the top; 10px closer to the edge in game). Growing the padding and
 * moving the anchors by the same amount keeps a stock toast at Steam's own spot
 * while the window becomes 320x128 (320x152 in game, where the card sits so
 * close to the edge that ours has to be anchored to it instead). One window
 * serves every toast, so they all move; `!important` also beats the position a
 * game sets through Steamworks.
 */
export function buildToastWindowCss(position: ToastPosition): string {
  const classes = resolveToastWindowClasses();
  if (!classes) return '';
  const placeholder = `.${classes.placeholder}`;
  const top = position.startsWith('top');
  let horizontal = 'left: unset !important; right: 0 !important;';
  if (position.endsWith('left')) {
    horizontal = 'left: 0 !important; right: unset !important;';
  } else if (position.endsWith('center')) {
    horizontal = 'left: calc(50% - 160px) !important; right: unset !important;';
  }
  return `
    ${placeholder} {
      height: 40px !important;
      padding: 44px 0 44px 20px !important;
      ${top ? 'top: 26px !important; bottom: unset !important;' : 'top: unset !important; bottom: 6px !important;'}
      ${horizontal}
    }
    ${placeholder}.${classes.inGame} {
      padding-top: 68px !important;
      ${top ? 'top: -26px !important;' : 'bottom: -46px !important;'}
    }
  `;
}

// The popup carries Steam's own left-side class; the in-game flag only exists
// on the placeholder in the main window.
function readToastEdge(root: HTMLElement): ToastEdge | null {
  const classes = resolveToastWindowClasses();
  if (!classes) return null;
  const placeholder = mainDocument()?.querySelector(`.${classes.placeholder}`);
  return {
    inGame: placeholder?.classList.contains(classes.inGame) ?? false,
    mirrored:
      root.parentElement?.classList.contains(classes.positionLeft) ?? false,
  };
}
