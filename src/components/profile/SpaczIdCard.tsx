import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

/** Groups "SPZ4K7Q2M9" as "SPZ 4K7 Q2M9" so it is easy to read out. The copied value has no spaces. */
export function formatSpaczId(id: string): string {
  return id.length === 10 ? `${id.slice(0, 3)} ${id.slice(3, 6)} ${id.slice(6)}` : id;
}

/**
 * The student's permanent SPACZ ID with a copy button. A study hall uses this ID to add the student as a
 * tenant, so the card says that, and confirms the copy inline (works the same on Android, iOS and web).
 */
export function SpaczIdCard({ spaczId, compact = false }: { spaczId: string | null; compact?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2200);
    return () => clearTimeout(timer);
  }, [state]);

  if (!spaczId) return null;

  async function copy() {
    try {
      await Clipboard.setStringAsync(spaczId!);
      setState('copied');
    } catch {
      setState('failed');
    }
  }

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      <View style={styles.flex}>
        <Text style={styles.label}>Your SPACZ ID</Text>
        <Text style={styles.id} selectable accessibilityLabel={`SPACZ ID ${spaczId.split('').join(' ')}`}>
          {formatSpaczId(spaczId)}
        </Text>
        {!compact ? (
          <Text style={styles.hint}>Share this with your study hall so they can add you as a member.</Text>
        ) : null}
      </View>
      <Pressable
        onPress={copy}
        accessibilityRole="button"
        accessibilityLabel="Copy SPACZ ID"
        hitSlop={8}
        style={({ pressed }) => [styles.copy, state === 'copied' && styles.copied, pressed && styles.pressed]}>
        <Ionicons
          name={state === 'copied' ? 'checkmark' : 'copy-outline'}
          size={16}
          color={state === 'copied' ? Colors.white : Colors.primary}
        />
        <Text style={[styles.copyLabel, state === 'copied' && styles.copiedLabel]}>
          {state === 'copied' ? 'Copied' : state === 'failed' ? 'Try again' : 'Copy'}
        </Text>
      </Pressable>
      {state !== 'idle' ? (
        <Text accessibilityLiveRegion="polite" style={styles.srOnly}>
          {state === 'copied' ? 'SPACZ ID copied to clipboard' : 'Could not copy'}
        </Text>
      ) : null}
    </View>
  );
}

const styles = createStyles(() => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.primaryLight,
  },
  cardCompact: {
    paddingVertical: Spacing.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...Typography.small,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  id: {
    ...Typography.h3,
    color: Colors.text,
    letterSpacing: 1,
  },
  hint: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  copy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Colors.background,
  },
  copied: {
    backgroundColor: Colors.success,
  },
  pressed: {
    opacity: 0.8,
  },
  copyLabel: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  copiedLabel: {
    color: Colors.white,
  },
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
}));
