import { ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  /** Keeps the confirm button disabled, e.g. until the student types a confirmation word. */
  confirmDisabled?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

/**
 * A confirmation dialog that works the same on Android, iOS and web. (React Native's Alert.alert shows
 * no buttons on web, which is why destructive actions use this instead.)
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Go back',
  destructive,
  loading,
  confirmDisabled,
  error,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={loading ? undefined : onCancel}>
      <Pressable style={styles.backdrop} onPress={loading ? undefined : onCancel} accessibilityLabel="Close dialog">
        <Pressable style={styles.card} onPress={() => undefined} accessibilityRole="alert">
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {children}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Button label={cancelLabel} variant="outline" onPress={onCancel} disabled={loading} style={styles.action} />
            <Button
              label={confirmLabel}
              onPress={onConfirm}
              loading={loading}
              disabled={confirmDisabled}
              style={[styles.action, destructive ? styles.destructive : null]}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = createStyles(() => ({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.background,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  title: {
    ...Typography.h3,
    color: Colors.text,
  },
  message: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  action: {
    flex: 1,
    paddingHorizontal: Spacing.sm,
  },
  destructive: {
    backgroundColor: Colors.error,
  },
}));
