import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { categoryMeta } from '@/notifications/meta';
import { initNotifications, pushPermission } from '@/notifications/push';
import { errorMessage } from '@/services/api';
import * as notificationService from '@/services/notification.service';
import { NotificationPreference, STUDENT_CATEGORIES } from '@/types/notification';
import { createStyles } from '@/constants/theme';

const DESCRIPTIONS: Record<string, string> = {
  BOOKING: 'Seat held, confirmed, cancelled or expired',
  OFFER: 'New discounts and deals',
  ANNOUNCEMENT: 'News and updates from SPACZ',
  ENROLLMENT: 'When a study hall adds you',
  ACCOUNT: 'Changes to your account status',
  UPLOAD: 'Document uploads',
  ACTIVITY: 'Confirmations of your own changes',
  REGISTRATION: 'Welcome messages',
};

/** Push on/off per category. In-app notifications are always kept. */
export default function NotificationSettingsScreen() {
  const [prefs, setPrefs] = useState<NotificationPreference[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [permission, setPermission] = useState<Awaited<ReturnType<typeof pushPermission>>>('undetermined');

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, perm] = await Promise.all([notificationService.getPreferences(), pushPermission()]);
      const mine = list.filter((p) => STUDENT_CATEGORIES.includes(p.category));
      mine.sort((a, b) => STUDENT_CATEGORIES.indexOf(a.category) - STUDENT_CATEGORIES.indexOf(b.category));
      setPrefs(mine);
      setPermission(perm);
    } catch (err) {
      setError(errorMessage(err, 'Could not load your notification settings'));
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  async function toggle(pref: NotificationPreference, pushEnabled: boolean) {
    setSaving(pref.category);
    setPrefs((prev) => prev?.map((p) => (p.category === pref.category ? { ...p, pushEnabled } : p)) ?? null);
    try {
      const updated = await notificationService.updatePreferences([{ category: pref.category, pushEnabled }]);
      setPrefs((prev) => prev?.map((p) => updated.find((u) => u.category === p.category) ?? p) ?? null);
    } catch (err) {
      setPrefs((prev) => prev?.map((p) => (p.category === pref.category ? { ...p, pushEnabled: !pushEnabled } : p)) ?? null);
      setError(errorMessage(err, 'Could not save'));
    } finally {
      setSaving(null);
    }
  }

  async function enablePush() {
    if (permission === 'denied') {
      Linking.openSettings().catch(() => undefined);
      return;
    }
    await initNotifications();
    setPermission(await pushPermission());
  }

  if (error && !prefs) return <ErrorMessage message={error} onRetry={load} />;
  if (!prefs) return <Loader fullScreen />;

  return (
    <ScreenContainer title="Notification Settings" showBackButton>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {permission === 'undetermined' || permission === 'denied' ? (
          <Pressable onPress={enablePush} style={styles.permission}>
            <Ionicons name="notifications-off-outline" size={22} color={Colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={styles.permissionTitle}>Push notifications are off</Text>
              <Text style={styles.permissionText}>
                {permission === 'denied'
                  ? 'Turn them on in your phone settings to hear about your bookings instantly.'
                  : 'Tap to allow notifications on this phone.'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
          </Pressable>
        ) : null}

        <Text style={styles.intro}>
          Choose what we send to your phone. Everything still appears in your notifications inbox.
        </Text>

        <View style={styles.card}>
          {prefs.map((pref, index) => {
            const meta = categoryMeta(pref.category);
            return (
              <View key={pref.category} style={[styles.row, index < prefs.length - 1 && styles.rowBorder]}>
                <View style={[styles.icon, { backgroundColor: meta.bg }]}>
                  <Ionicons name={meta.icon} size={18} color={meta.fg} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.label}>{pref.label || meta.label}</Text>
                  <Text style={styles.description}>{DESCRIPTIONS[pref.category] ?? ''}</Text>
                </View>
                <Switch
                  value={pref.pushEnabled}
                  disabled={saving === pref.category}
                  onValueChange={(v) => toggle(pref, v)}
                  trackColor={{ true: Colors.primary, false: Colors.border }}
                  thumbColor={Colors.white}
                  accessibilityLabel={`Push for ${pref.label}`}
                />
              </View>
            );
          })}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = createStyles(() => ({
  content: {
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  permission: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: '#FEF6E7',
    borderWidth: 1,
    borderColor: '#FCE3B0',
  },
  permissionTitle: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  permissionText: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  intro: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  description: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
}));
