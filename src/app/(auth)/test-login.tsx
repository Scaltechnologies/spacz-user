import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthHeader } from '@/components/auth/AuthHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAuth } from '@/hooks/useAuth';
import { ApiError, errorMessage } from '@/services/api';
import { validateEmail, validateFullName } from '@/utils/validation';
import { createStyles } from '@/constants/theme';

/** Same rule as the backend's RegisterUserRequest. */
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;

/**
 * Dev-only email/password login for testing while OTP delivery is unavailable.
 * Uses real backend accounts, so screens load real data. Students never see this:
 * the link and this route are both limited to development builds.
 */
export default function TestLoginScreen() {
  const { testLogin, isSubmitting } = useAuth();
  const [isCreating, setIsCreating] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!__DEV__) return <Redirect href="/(auth)/mobile-number" />;

  async function handleSubmit() {
    const validationError =
      (isCreating ? validateFullName(fullName) : null) ??
      validateEmail(email) ??
      (isCreating && !PASSWORD_PATTERN.test(password)
        ? 'Password needs 8-72 characters with a letter and a number'
        : null) ??
      (password ? null : 'Password is required');
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    try {
      await testLogin(email.trim(), password, isCreating ? fullName.trim() : undefined);
      router.replace('/(tabs)/home');
    } catch (err) {
      // errorMessage() reads every 401 as an expired session; here it means wrong credentials.
      setError(
        err instanceof ApiError && err.status === 401
          ? 'Incorrect email or password'
          : errorMessage(err, 'Could not log in. Please try again.')
      );
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AuthHeader
          heading={isCreating ? 'Create test account' : 'Test login'}
          subheading="Development builds only. This uses a real account on the live backend."
        />
        {isCreating ? <Input label="Full Name" value={fullName} onChangeText={setFullName} placeholder="Full Name" /> : null}
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Input
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text
          style={styles.link}
          onPress={() => {
            setIsCreating((current) => !current);
            setError(null);
          }}>
          {isCreating ? 'I already have a test account' : 'Create a test account'}
        </Text>
      </ScrollView>
      <Button
        label={isCreating ? 'Create and log in' : 'Log in'}
        onPress={handleSubmit}
        loading={isSubmitting}
        style={styles.button}
      />
    </SafeAreaView>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.lg,
  },
  content: {
    paddingTop: Spacing.xxl,
    gap: Spacing.md,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
  link: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  button: {
    marginBottom: Spacing.xl,
  },
}));
