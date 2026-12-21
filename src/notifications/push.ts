import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { getSession } from '@/services/api';
import * as notificationService from '@/services/notification.service';
import { useNotificationStore } from '@/store/notificationStore';
import { STUDENT_CATEGORIES } from '@/types/notification';
import { openNotification, targetFromPushData } from '@/notifications/routing';

/**
 * Phone push for the student app (FCM through notification-service, app USER_APP): Android channels,
 * permission, device registration, token refresh, foreground pushes (in-app banner) and taps
 * (deep links). On web, and wherever FCM is not set up (Expo Go, no google-services.json), push is
 * skipped and the in-app inbox still works.
 */
const supported = Platform.OS === 'android' || Platform.OS === 'ios';
const appVersion = (Constants.expoConfig?.version ?? '').slice(0, 40) || undefined;
const platform = (): 'IOS' | 'ANDROID' => (Platform.OS === 'ios' ? 'IOS' : 'ANDROID');

let deviceToken: string | null = null;
let listenersAttached = false;
let channelsCreated = false;
let lastHandledResponse: string | null = null;

if (supported) {
  // Foreground pushes are shown by our own banner, not the system heads-up.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function handleResponse(response: Notifications.NotificationResponse | null) {
  if (!response) return;
  const key = response.notification.request.identifier;
  if (key && key === lastHandledResponse) return;
  lastHandledResponse = key;
  // The route tree may still be mounting after a cold start.
  setTimeout(() => openNotification(targetFromPushData(response.notification.request.content.data)), 300);
}

function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  const store = useNotificationStore.getState;

  Notifications.addNotificationReceivedListener((n) => {
    const content = n.request.content;
    const data = (content.data ?? {}) as Record<string, unknown>;
    store().refreshUnread();
    store().inboxChanged();
    store().showBanner({
      title: content.title ?? 'New notification',
      body: content.body ?? undefined,
      category: typeof data.category === 'string' ? data.category : undefined,
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    });
  });

  Notifications.addNotificationResponseReceivedListener(handleResponse);

  // FCM rotates tokens: register the new one (safe to repeat).
  Notifications.addPushTokenListener((t) => {
    if (!getSession() || typeof t.data !== 'string') return;
    deviceToken = t.data;
    notificationService.registerDevice({ token: t.data, platform: platform(), appVersion }).catch(() => undefined);
  });
}

/** One Android channel per student category (spacz_<category>), labelled from the backend. */
async function createChannels() {
  if (Platform.OS !== 'android' || channelsCreated) return;
  let channels = STUDENT_CATEGORIES.map((c) => ({ id: `spacz_${c.toLowerCase()}`, name: c[0] + c.slice(1).toLowerCase() }));
  try {
    const categories = await notificationService.getCategories();
    const mine = categories.filter((c) => STUDENT_CATEGORIES.includes(c.category));
    if (mine.length) channels = mine.map((c) => ({ id: c.androidChannelId, name: c.label }));
  } catch {
    // offline: keep the default names
  }
  await Promise.all(
    channels.map((ch) =>
      Notifications.setNotificationChannelAsync(ch.id, {
        name: ch.name,
        importance: AndroidImportance.HIGH,
        lightColor: '#1976ED',
        vibrationPattern: [0, 200, 120, 200],
      }).catch(() => undefined)
    )
  );
  channelsCreated = true;
}

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
  return asked.granted;
}

let appStateAttached = false;

/** Call once the student is signed in (after login and on every app start). */
export async function initNotifications(): Promise<void> {
  const store = useNotificationStore.getState();
  store.refreshUnread();
  if (!appStateAttached) {
    appStateAttached = true;
    AppState.addEventListener('change', (state) => {
      if (state === 'active') useNotificationStore.getState().refreshUnread();
    });
  }
  if (!supported || !getSession()) return;
  attachListeners();
  try {
    handleResponse(await Notifications.getLastNotificationResponseAsync());
  } catch {
    // ignore
  }
  try {
    await createChannels(); // before the prompt: Android 13+ needs a channel
    if (!(await ensurePermission())) return;
    if (Platform.OS === 'ios') {
      // The backend sends through FCM; on iOS the Firebase SDK must turn the APNs token into an FCM
      // token (@react-native-firebase/messaging). Until then iOS uses the in-app inbox only.
      return;
    }
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data !== 'string' || !data) return;
    deviceToken = data;
    await notificationService.registerDevice({ token: data, platform: platform(), appVersion });
  } catch (err) {
    // Expo Go / no google-services.json / offline: push is off, the inbox still works.
    if (__DEV__) console.warn('[push] registration skipped:', (err as Error)?.message ?? err);
  }
}

/** Is push permission granted on this device (for the settings screen)? */
export async function pushPermission(): Promise<'granted' | 'denied' | 'undetermined' | 'unsupported'> {
  if (!supported) return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** Logout: stop push to this phone. Must run BEFORE the session is cleared. */
export async function shutdownNotifications(): Promise<void> {
  useNotificationStore.getState().reset();
  if (!supported || !getSession()) return;
  try {
    const token =
      deviceToken ?? (Platform.OS === 'android' ? (await Notifications.getDevicePushTokenAsync()).data : null);
    if (typeof token === 'string' && token) await notificationService.unregisterDevice(token);
  } catch {
    // best effort
  } finally {
    deviceToken = null;
  }
  Notifications.dismissAllNotificationsAsync().catch(() => undefined);
}
