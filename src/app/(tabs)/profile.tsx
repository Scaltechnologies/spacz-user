import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { ProfileMenuItem } from '@/components/profile/ProfileMenuItem';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Divider } from '@/components/ui/Divider';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import { useNotificationStore } from '@/store/notificationStore';
import { THEME_LABELS, useThemeStore } from '@/store/themeStore';
import { todayIso } from '@/utils/date';
import { createStyles } from '@/constants/theme';

const DELETE_WORD = 'DELETE';

export default function ProfileScreen() {
  const { user, signOut, deleteAccount } = useAuth();
  const unread = useNotificationStore((state) => state.unreadCount);
  const themePreference = useThemeStore((state) => state.preference);
  const refreshUnread = useNotificationStore((state) => state.refreshUnread);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [activeBookings, setActiveBookings] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      refreshUnread();
    }, [refreshUnread])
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

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ProfileHeader name={user?.fullName ?? 'Aspirant'} verified={user?.isRegistered} />
        {user?.phoneNumber ? <Text style={styles.phone}>{user.phoneNumber}</Text> : null}
        <Divider style={styles.divider} />

        <Text style={styles.group}>Account</Text>
        <View style={styles.menu}>
          <ProfileMenuItem icon="person-outline" label="Personal Information" onPress={() => router.push('/profile/personal')} />
          <ProfileMenuItem icon="calendar-outline" label="My Bookings" onPress={() => router.push('/bookings')} />
          <ProfileMenuItem icon="card-outline" label="Payments & Refunds" onPress={() => router.push('/profile/payments')} />
          <ProfileMenuItem
            icon="notifications-outline"
            label="Notifications"
            badge={unread}
            onPress={() => router.push('/profile/notifications')}
          />
          {Config.features.documents ? (
            <ProfileMenuItem icon="document-text-outline" label="My Documents" onPress={() => router.push('/profile/documents')} />
          ) : null}
        </View>

        <Text style={styles.group}>Settings</Text>
        <View style={styles.menu}>
          <ProfileMenuItem
            icon="contrast-outline"
            label="Theme"
            value={THEME_LABELS[themePreference]}
            onPress={() => router.push('/profile/theme')}
          />
        </View>

        <Text style={styles.group}>Support & legal</Text>
        <View style={styles.menu}>
          <ProfileMenuItem icon="help-circle-outline" label="Help Center" onPress={() => router.push('/profile/help-center')} />
          {Config.features.feedback ? (
            <ProfileMenuItem icon="chatbubble-ellipses-outline" label="Give us feedback" onPress={() => router.push('/profile/feedback')} />
          ) : null}
          <ProfileMenuItem icon="document-outline" label="Terms and Conditions" onPress={() => router.push('/profile/terms')} />
          <ProfileMenuItem icon="shield-checkmark-outline" label="Privacy Policy" onPress={() => router.push('/profile/privacy')} />
        </View>

        <Divider style={styles.divider} />
        <View style={styles.menu}>
          <ProfileMenuItem icon="log-out-outline" label="Logout" onPress={() => setConfirmLogout(true)} destructive />
          <ProfileMenuItem icon="trash-outline" label="Delete Account" onPress={openDelete} destructive />
        </View>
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

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  phone: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  divider: {
    marginVertical: Spacing.sm,
  },
  group: {
    ...Typography.small,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: Spacing.sm,
  },
  menu: {
    gap: 2,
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
