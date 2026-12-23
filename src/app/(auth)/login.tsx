import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthHeader } from '@/components/auth/AuthHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/api';
import { validateEmailOrPhone, validatePin } from '@/utils/validation';

/** Log in with the registered email address or phone number and a 4-digit PIN. */
export default function LoginScreen() {
  const { loginWithPin, isSubmitting } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [errors, setErrors] = useState<{ identifier?: string | null; pin?: string | null; submit?: string | null }>({});

  async function handleLogin() {
    const next = { identifier: validateEmailOrPhone(identifier), pin: validatePin(pin) };
    setErrors(next);
    if (next.identifier || next.pin) return;
    try {
      await loginWithPin(identifier, pin);
      router.replace('/(tabs)/home');
    } catch (err) {
      setPin('');
      setErrors({ submit: errorMessage(err, 'Could not log in. Please try again.') });
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AuthHeader heading="Welcome back" subheading="Log in with your email or phone number and PIN" />
          <Input
            label="Email or phone number"
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="you@example.com or 9876543210"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="username"
            textContentType="username"
            error={errors.identifier}
          />
          <Input
            label="4-digit PIN"
            value={pin}
            onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 4))}
            placeholder="••••"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            autoComplete="password"
            textContentType="password"
            onSubmitEditing={handleLogin}
            error={errors.pin}
          />
          <Text
            style={[styles.link, styles.forgot]}
            onPress={() => router.push('/(auth)/forgot-password')}
            accessibilityRole="link">
            Forgot Password?
          </Text>
          {errors.submit ? (
            <Text style={styles.submitError} accessibilityRole="alert">
              {errors.submit}
            </Text>
          ) : null}

          <View style={styles.links}>
            <Text style={styles.text}>
              New to SPACZ?{' '}
              <Text style={styles.link} onPress={() => router.push('/(auth)/create-account')} accessibilityRole="link">
                Create Account
              </Text>
            </Text>
            <Text style={styles.link} onPress={() => router.push('/(auth)/mobile-number')} accessibilityRole="link">
              Log in with a one-time code instead
            </Text>
          </View>
        </ScrollView>
        <Button label="Login" onPress={handleLogin} loading={isSubmitting} style={styles.button} />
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
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  submitError: {
    ...Typography.caption,
    color: Colors.error,
  },
  links: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  text: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  link: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  forgot: {
    alignSelf: 'flex-end',
  },
  button: {
    marginBottom: Spacing.lg,
  },
}));
