import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler, Text, View } from 'react-native';

import { AuthFormScreen } from '@/components/auth/AuthFormScreen';
import { usePasswordRecovery } from '@/components/auth/PasswordRecovery';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

const backToLogin = () => router.dismissTo('/(auth)/login');

/** Step 4 of password recovery. Every way out of here leads to the login screen. */
export default function PasswordResetSuccessScreen() {
  const { isComplete } = usePasswordRecovery();

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      backToLogin();
      return true;
    });
    return () => subscription.remove();
  }, []);

  if (!isComplete) return <Redirect href="/(auth)/forgot-password" />;

  return (
    <AuthFormScreen footer={<Button label="Back to Login" onPress={backToLogin} />}>
      <View style={styles.content}>
        <View style={styles.icon}>
          <Ionicons name="checkmark" size={44} color={Colors.successText} />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Password Reset
        </Text>
        <Text style={styles.message}>Your password has been successfully reset.</Text>
      </View>
    </AuthFormScreen>
  );
}

const styles = createStyles(() => ({
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: Radius.full,
    backgroundColor: Colors.successLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  title: {
    ...Typography.h1,
    color: Colors.text,
    textAlign: 'center',
  },
  message: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
}));
