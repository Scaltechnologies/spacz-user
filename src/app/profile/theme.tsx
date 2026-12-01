import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { THEME_LABELS, ThemePreference, useThemeStore } from '@/store/themeStore';

const OPTIONS: { value: ThemePreference; icon: keyof typeof Ionicons.glyphMap; description: string }[] = [
  { value: 'light', icon: 'sunny-outline', description: 'Always use the light appearance.' },
  { value: 'dark', icon: 'moon-outline', description: 'Always use the dark appearance.' },
  { value: 'system', icon: 'phone-portrait-outline', description: "Follow your device's light or dark setting." },
];

/** Settings → Theme. The choice is saved on this device and kept across logout and login. */
export default function ThemeScreen() {
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);

  return (
    <ScreenContainer title="Theme" showBackButton>
      <View style={styles.list} accessibilityRole="radiogroup">
        {OPTIONS.map((option) => {
          const selected = preference === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => {
                if (!selected) setPreference(option.value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={THEME_LABELS[option.value]}
              style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.pressed]}>
              <Ionicons name={option.icon} size={22} color={selected ? Colors.primary : Colors.textSecondary} />
              <View style={styles.text}>
                <Text style={styles.title}>{THEME_LABELS[option.value]}</Text>
                <Text style={styles.description}>{option.description}</Text>
              </View>
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={selected ? Colors.primary : Colors.textMuted}
              />
            </Pressable>
          );
        })}
      </View>
    </ScreenContainer>
  );
}

const styles = createStyles(() => ({
  list: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  optionSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  pressed: {
    opacity: 0.85,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  description: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
}));
