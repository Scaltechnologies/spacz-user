import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthHeader } from '@/components/auth/AuthHeader';
import { BackButton } from '@/components/common/BackButton';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/api';
import { toEmailOrPhone, validateEmailOrPhone, validateFullName, validatePin } from '@/utils/validation';

type Field = 'name' | 'identifier' | 'pin' | 'confirmPin' | 'submit';

/** Create a student account: name, email or phone number, and a 4-digit PIN. */
export default function CreateAccountScreen() {
  const { createAccountWithPin, isSubmitting } = useAuth();
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string | null>>>({});

  const digitsOnly = (text: string) => text.replace(/\D/g, '').slice(0, 4);

  async function handleCreate() {
    const next: Partial<Record<Field, string | null>> = {
      name: validateFullName(name),
      identifier: validateEmailOrPhone(identifier),
      pin: validatePin(pin),
      confirmPin: confirmPin !== pin ? 'PINs do not match' : null,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    try {
      await createAccountWithPin({ name, ...toEmailOrPhone(identifier), pin });
      router.replace('/(tabs)/home');
    } catch (err) {
      setErrors({ submit: errorMessage(err, 'Could not create your account. Please try again.') });
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <BackButton />
          <AuthHeader heading="Create Account" subheading="Use your email or phone number and choose a 4-digit PIN" />
          <Input
            label="Full name"
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            autoComplete="name"
            textContentType="name"
            error={errors.name}
          />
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
            label="Choose a 4-digit PIN"
            value={pin}
            onChangeText={(text) => setPin(digitsOnly(text))}
            placeholder="••••"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            autoComplete="new-password"
            textContentType="newPassword"
            error={errors.pin}
          />
          <Input
            label="Confirm PIN"
            value={confirmPin}
            onChangeText={(text) => setConfirmPin(digitsOnly(text))}
            placeholder="••••"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            onSubmitEditing={handleCreate}
            error={errors.confirmPin}
          />
          <Text style={styles.hint}>Use the same email or phone number and PIN to log in next time.</Text>
          {errors.submit ? (
            <Text style={styles.submitError} accessibilityRole="alert">
              {errors.submit}
            </Text>
          ) : null}
          <Text style={styles.text}>
            Already have an account?{' '}
            <Text style={styles.link} onPress={() => router.replace('/(auth)/login')} accessibilityRole="link">
              Log in
            </Text>
          </Text>
        </ScrollView>
        <Button label="Create Account" onPress={handleCreate} loading={isSubmitting} style={styles.button} />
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
  hint: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  submitError: {
    ...Typography.caption,
    color: Colors.error,
  },
  text: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  link: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  button: {
    marginBottom: Spacing.lg,
  },
}));
