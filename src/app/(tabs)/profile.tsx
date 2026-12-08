import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SpaczIdCard } from '@/components/profile/SpaczIdCard';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as profileService from '@/services/profile.service';
import { useNotificationStore } from '@/store/notificationStore';
import { useAuthStore } from '@/store/authStore';
import { THEME_LABELS, useThemeStore } from '@/store/themeStore';
import { UserProgram } from '@/types/user';
import { todayIso } from '@/utils/date';
import { createStyles } from '@/constants/theme';

const DELETE_WORD = 'DELETE';

export default function ProfileScreen() {
  const { user, signOut, deleteAccount } = useAuth();
  const unread = useNotificationStore((state) => state.unreadCount);
  const themePreference = useThemeStore((state) => state.preference);
  const refreshUnread = useNotificationStore((state) => state.refreshUnread);
  const updateUser = useAuthStore((state) => state.updateUser);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [activeBookings, setActiveBookings] = useState<number | null>(null);
  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [myPrograms, setMyPrograms] = useState<UserProgram[]>([]);

  useFocusEffect(
    useCallback(() => {
      refreshUnread();
      bookingService
        .getMyBookings()
        .then((bookings) => {
          // Seats booked together count once.
          const active = bookings.filter((b) => bookingService.isActiveBooking(b, todayIso()));
          setActiveCount(new Set(active.map((b) => b.groupReference ?? b.id)).size);
        })
        .catch(() => setActiveCount(null));
      profileService
        .getMyPrograms()
        .then(setMyPrograms)
        .catch(() => undefined);
      // Keeps the photo and SPACZ ID current (a stored session may predate them).
      profileService
        .getProfile()
        .then(updateUser)
        .catch(() => undefined);
    }, [refreshUnread, updateUser])
  );

  async function handleLogout() {
    setLoggingOut(true);
    await signOut();
    setLoggingOut(false);
    setConfirmLogout(false);
    router.replace('/(auth)/intro');
  }

  function openDelete() {
    setDeleteText('');
    setDeleteError(null);
    setActiveBookings(null);
    setConfirmDelete(true);
    bookingService
      .getMyBookings()
      .then((bookings) => setActiveBookings(bookings.filter((b) => bookingService.isActiveBooking(b, todayIso())).length))
      .catch(() => setActiveBookings(null));
  }

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      setConfirmDelete(false);
      router.replace('/(auth)/intro');
    } catch (err) {
      setDeleteError(errorMessage(err, 'Could not delete your account. Please try again.'));
    } finally {
      setDeleting(false);
    }
  }

  const initials =
    (user?.fullName ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join('') || 'S';
  const examValue = myPrograms.length
    ? `${myPrograms[0].programName}${myPrograms.length > 1 ? ` +${myPrograms.length - 1}` : ''}`
    : 'Add';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title} accessibilityRole="header">
          Profile
        </Text>

        <View style={styles.card}>
          <View style={styles.identity}>
            <View style={styles.avatar}>
              {user?.avatarUrl ? (
                <ImagePlaceholder uri={user.avatarUrl} icon="person-outline" borderRadius={0} style={styles.avatarImage} accessibilityLabel="Profile photo" />
              ) : (
                <Text style={styles.avatarText}>{initials}</Text>
              )}
            </View>
            <View style={styles.flex}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {user?.fullName || 'Aspirant'}
                </Text>
                {user?.isRegistered ? <Ionicons name="checkmark-circle" size={16} color={Colors.primary} /> : null}
              </View>
              {user?.phoneNumber ? <Text style={styles.contact}>{user.phoneNumber}</Text> : null}
              {user?.email ? (
                <Text style={styles.contact} numberOfLines={1}>
                  {user.email}
                </Text>
              ) : null}
            </View>
          </View>
          {user?.spaczId ? <SpaczIdCard spaczId={user.spaczId} compact /> : null}
          <Pressable
            onPress={() => router.push('/profile/personal')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
            <Text style={styles.editText}>Edit profile</Text>
          </Pressable>
        </View>

        <View style={styles.tiles}>
          <Pressable
            onPress={() => router.push('/bookings')}
            accessibilityRole="button"
            accessibilityLabel={`My bookings${activeCount != null ? `, ${activeCount} active` : ''}`}
            style={({ pressed }) => [styles.tile, styles.tileDeep, pressed && styles.pressed]}>
            <Ionicons name="calendar-outline" size={22} color="#F8C76B" />
            <View>
              <Text style={[styles.tileTitle, styles.tileTitleDeep]}>My bookings</Text>
              <Text style={[styles.tileSub, styles.tileSubDeep]}>
                {activeCount == null ? 'View all' : activeCount ? `${activeCount} active` : 'None active'}
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => router.push('/profile/payments')}
            accessibilityRole="button"
            accessibilityLabel="Payments and refunds"
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <Ionicons name="card-outline" size={22} color={Colors.primary} />
            <View>
              <Text style={styles.tileTitle}>Payments</Text>
              <Text style={styles.tileSub}>History & refunds</Text>
            </View>
          </Pressable>
        </View>

        <Group title="ACCOUNT">
          <Row icon="person-outline" label="Personal information" onPress={() => router.push('/profile/personal')} />
          {Config.features.documents ? (
            <Row icon="document-text-outline" label="Documents" onPress={() => router.push('/profile/documents')} />
          ) : null}
          <Row
            icon="school-outline"
            label="Exam preferences"
            value={examValue}
            onPress={() => router.push({ pathname: '/profile/personal', params: { section: 'exam' } })}
          />
        </Group>

        <Group title="PREFERENCES">
          <Row icon="notifications-outline" label="Notifications" badge={unread} onPress={() => router.push('/profile/notifications')} />
          <Row icon="moon-outline" label="Theme" value={THEME_LABELS[themePreference]} onPress={() => router.push('/profile/theme')} />
        </Group>

        <Group title="SUPPORT">
          <Row icon="help-circle-outline" label="Help centre" onPress={() => router.push('/profile/help-center')} />
          {Config.features.feedback ? (
            <Row icon="chatbubble-ellipses-outline" label="Share feedback" onPress={() => router.push('/profile/feedback')} />
          ) : null}
          <Row icon="document-outline" label="Terms and conditions" onPress={() => router.push('/profile/terms')} />
          <Row icon="shield-checkmark-outline" label="Privacy policy" onPress={() => router.push('/profile/privacy')} />
        </Group>

        <Pressable
          onPress={() => setConfirmLogout(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.logout, pressed && styles.pressed]}>
          <Ionicons name="log-out-outline" size={18} color={Colors.errorText} />
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
        <Pressable onPress={openDelete} accessibilityRole="button" hitSlop={8} style={styles.deleteLink}>
          <Text style={styles.deleteText}>Delete account</Text>
        </Pressable>
        <Text style={styles.version}>SPACZ {Constants.expoConfig?.version ?? ''}</Text>
      </ScrollView>

      <ConfirmDialog
        visible={confirmLogout}
        title="Log out?"
        message="You will need your phone number and a one-time code to log in again."
        confirmLabel="Log out"
        cancelLabel="Stay"
        destructive
        loading={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setConfirmLogout(false)}
      />

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete your account?"
        message="This permanently erases your profile, exam choices and uploaded documents, and signs you out on every device. Your phone number is released. Booking and payment records are kept only as anonymous financial records. This cannot be undone."
        confirmLabel="Delete account"
        cancelLabel="Keep account"
        destructive
        loading={deleting}
        confirmDisabled={deleteText.trim().toUpperCase() !== DELETE_WORD}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}>
        {activeBookings ? (
          <View style={styles.warning}>
            <Text style={styles.warningText}>
              You have {activeBookings} active booking{activeBookings === 1 ? '' : 's'}. Deleting your account does not
              cancel or refund them — cancel unpaid bookings first, and contact {Config.supportEmail} about paid ones.
            </Text>
          </View>
        ) : null}
        <Text style={styles.typeHint}>Type {DELETE_WORD} to confirm</Text>
        <TextInput
          value={deleteText}
          onChangeText={setDeleteText}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={DELETE_WORD}
          placeholderTextColor={Colors.textMuted}
          style={styles.input}
          accessibilityLabel={`Type ${DELETE_WORD} to confirm`}
        />
      </ConfirmDialog>
    </SafeAreaView>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.groupCard}>{children}</View>
    </View>
  );
}

function Row({
  icon,
  label,
  value,
  badge,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} unread` : value ? `${label}, ${value}` : label}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={Colors.primaryDark} />
      </View>
      <Text style={styles.rowLabel} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
    </Pressable>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.lg - 4,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.85,
  },
  title: {
    ...Typography.h2,
    fontSize: 24,
    lineHeight: 30,
    color: Colors.primaryDark,
  },
  card: {
    borderRadius: 20,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    ...Typography.h2,
    color: Colors.white,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    ...Typography.h3,
    fontWeight: '700',
    color: Colors.text,
    flexShrink: 1,
  },
  contact: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  edit: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editText: {
    ...Typography.captionBold,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  tile: {
    flex: 1,
    minHeight: 96,
    borderRadius: 18,
    padding: 14,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  tileDeep: {
    backgroundColor: Colors.brandDeep,
  },
  tileTitle: {
    ...Typography.bodyBold,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  tileTitleDeep: {
    color: Colors.white,
  },
  tileSub: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  tileSubDeep: {
    color: '#C9DAF5',
  },
  group: {
    gap: Spacing.xs,
  },
  groupTitle: {
    ...Typography.small,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 1,
  },
  groupCard: {
    borderRadius: 18,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: 14,
  },
  rowPressed: {
    backgroundColor: Colors.surfaceAlt,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    ...Typography.body,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
    flex: 1,
  },
  rowValue: {
    ...Typography.caption,
    color: Colors.textSecondary,
    maxWidth: 120,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: '#D92D20',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: Colors.white,
  },
  logout: {
    height: 52,
    borderRadius: Radius.lg,
    backgroundColor: Colors.errorLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  logoutText: {
    ...Typography.bodyBold,
    fontWeight: '700',
    color: Colors.errorText,
  },
  deleteLink: {
    alignSelf: 'center',
    marginTop: -Spacing.xs,
  },
  deleteText: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
    textDecorationLine: 'underline',
  },
  version: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: -Spacing.sm,
  },
  warning: {
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.warningLight,
  },
  warningText: {
    ...Typography.caption,
    color: Colors.text,
  },
  typeHint: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    ...Typography.body,
    color: Colors.text,
    letterSpacing: 2,
  },
}));
