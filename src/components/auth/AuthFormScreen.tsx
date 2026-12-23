import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/common/BackButton';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';

interface AuthFormScreenProps {
  children: ReactNode;
  /** Pinned under the form and kept above the keyboard. */
  footer: ReactNode;
  onBack?: () => void;
}

/** Same frame as the login screen, with a back button and a footer that stays above the keyboard. */
export function AuthFormScreen({ children, footer, onBack }: AuthFormScreenProps) {
  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.select({ ios: 'padding', android: 'height', default: undefined })}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {onBack ? <BackButton onPress={onBack} /> : null}
          {children}
        </ScrollView>
        <View style={styles.footer}>{footer}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
  },
  content: {
    flexGrow: 1,
    gap: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  footer: {
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.lg,
  },
}));
