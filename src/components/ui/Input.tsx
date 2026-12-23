import { Ionicons } from '@expo/vector-icons';
import { Ref, useState } from 'react';
import { Pressable, Text, TextInput, type TextInputInstance, TextInputProps, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  ref?: Ref<TextInputInstance>;
}

/** Secure fields (password / PIN) get an eye button that shows or hides what was typed. */
export function Input({ label, error, style, secureTextEntry, ...rest }: InputProps) {
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.container}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View>
        <TextInput
          style={[styles.input, secureTextEntry ? styles.inputWithToggle : null, error ? styles.inputError : null, style]}
          placeholderTextColor={Colors.textMuted}
          secureTextEntry={secureTextEntry && !revealed}
          {...rest}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setRevealed((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide' : 'Show'}
            hitSlop={8}
            style={styles.toggle}>
            <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={20} color={Colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    gap: Spacing.xxs,
  },
  label: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    fontSize: Typography.body.fontSize,
    color: Colors.text,
    backgroundColor: Colors.background,
  },
  inputWithToggle: {
    paddingRight: 44,
  },
  toggle: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputError: {
    borderColor: Colors.error,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
}));
