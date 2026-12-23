import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, type TextInputInstance } from 'react-native';

import { AuthFormScreen } from '@/components/auth/AuthFormScreen';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { recoveryErrorMessage, usePasswordRecovery } from '@/components/auth/PasswordRecovery';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { VerificationExpiredError } from '@/services/auth.service';
import { validatePin } from '@/utils/validation';

const digitsOnly = (text: string) => text.replace(/\D/g, '').slice(0, 4);

/**
 * Step 3 of password recovery. SPACZ student accounts log in with a 4-digit PIN, so that is the "password" the
 * backend resets. Only reachable after the OTP was verified.
 */
export default function ResetPasswordScreen() {
  const { isVerified, resetPin } = usePasswordRecovery();
  // Checked once, when the screen opens: a successful reset clears the proof just before Success is shown.
  const [wasVerifiedOnMount] = useState(isVerified);
  const confirmInput = useRef<TextInputInstance>(null);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [errors, setErrors] = useState<{ pin?: string | null; confirmPin?: string | null; submit?: string | null }>({});
  const [hasExpired, setHasExpired] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!wasVerifiedOnMount) return <Redirect href="/(auth)/forgot-password" />;

  const verifyAgain = () => router.dismissTo('/(auth)/forgot-password');

  async function handleReset() {
    if (isSaving) return;
    const pinError = validatePin(pin);
    const next = { pin: pinError, confirmPin: !pinError && confirmPin !== pin ? 'Passwords do not match' : null };
    setErrors(next);
    if (next.pin || next.confirmPin) return;
    setIsSaving(true);
    try {
      await resetPin(pin);
      router.replace('/(auth)/forgot-password/success');
    } catch (err) {
      setHasExpired(err instanceof VerificationExpiredError);
      setErrors({ submit: recoveryErrorMessage(err, 'Could not reset your password. Please try again.') });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AuthFormScreen
      onBack={verifyAgain}
      footer={
        hasExpired ? (
          <Button label="Verify Again" onPress={verifyAgain} />
        ) : (
          <Button label="Reset Password" onPress={handleReset} loading={isSaving} />
        )
      }>
      <AuthHeader heading="Reset Password" subheading="Your SPACZ password is the 4-digit PIN you log in with. Choose a new one." />
      <Input
        label="New Password (4-digit PIN)"
        value={pin}
        onChangeText={(text) => {
          const value = digitsOnly(text);
          setPin(value);
          if (value.length === 4 && pin.length < 4) confirmInput.current?.focus();
        }}
        placeholder="••••"
        keyboardType="number-pad"
        secureTextEntry
        maxLength={4}
        autoComplete="new-password"
        textContentType="newPassword"
        accessibilityLabel="New Password, 4-digit PIN"
        autoFocus
        editable={!isSaving}
        error={errors.pin}
      />
      <Input
        ref={confirmInput}
        label="Confirm New Password"
        value={confirmPin}
        onChangeText={(text) => setConfirmPin(digitsOnly(text))}
        placeholder="••••"
        keyboardType="number-pad"
        secureTextEntry
        maxLength={4}
        autoComplete="new-password"
        textContentType="newPassword"
        accessibilityLabel="Confirm New Password"
        editable={!isSaving}
        onSubmitEditing={handleReset}
        error={errors.confirmPin}
      />
      <Text style={styles.hint}>Use exactly 4 digits. Your other devices will be signed out.</Text>
      {errors.submit ? (
        <Text style={styles.error} accessibilityRole="alert">
          {errors.submit}
        </Text>
      ) : null}
    </AuthFormScreen>
  );
}

const styles = createStyles(() => ({
  hint: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
}));
