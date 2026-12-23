import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { AuthFormScreen } from '@/components/auth/AuthFormScreen';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { OtpInput } from '@/components/auth/OtpInput';
import { recoveryErrorMessage, usePasswordRecovery } from '@/components/auth/PasswordRecovery';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { maskPhoneNumber } from '@/utils/formatting';
import { validateOtp } from '@/utils/validation';

/** Step 2 of password recovery: the OTP. Only reachable after an OTP was sent. */
export default function ForgotPasswordOtpScreen() {
  const { phone, resendAt, sendOtp, verifyOtp } = usePasswordRecovery();
  const secondsLeft = useCountdown(resendAt) ?? 0;
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);

  if (!phone) return <Redirect href="/(auth)/forgot-password" />;

  async function handleVerify() {
    if (busy) return;
    setNotice(null);
    const validationError = validateOtp(otp);
    setError(validationError);
    if (validationError) return;
    setBusy('verify');
    try {
      await verifyOtp(otp);
      // Replaced, not pushed: the OTP is used up, so "back" from the next step returns to the number.
      router.replace('/(auth)/forgot-password/reset');
    } catch (err) {
      setError(recoveryErrorMessage(err, 'Could not verify the OTP. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleResend() {
    if (!phone || busy || secondsLeft > 0) return;
    setError(null);
    setNotice(null);
    setBusy('resend');
    try {
      await sendOtp(phone);
      setOtp('');
      setNotice('A new OTP has been sent.');
    } catch (err) {
      setError(recoveryErrorMessage(err, 'Could not resend the OTP. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthFormScreen
      onBack={() => router.back()}
      footer={
        <Button label="Verify OTP" onPress={handleVerify} loading={busy === 'verify'} disabled={busy === 'resend'} />
      }>
      <AuthHeader heading="Verify OTP" subheading={`Enter the 6-digit OTP sent to +91\u00A0${maskPhoneNumber(phone)}`} />
      <OtpInput
        value={otp}
        onChange={(value) => {
          setOtp(value);
          setError(null);
        }}
        autoFocus
        smsAutofill
        hasError={!!error}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {notice ? (
        <Text style={styles.notice} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}
      {busy === 'resend' ? (
        <Text style={styles.hint}>Sending a new OTP…</Text>
      ) : secondsLeft > 0 ? (
        <Text style={styles.hint}>Resend OTP in {formatCountdown(secondsLeft)}</Text>
      ) : (
        <Text style={styles.hint}>
          {"Didn't get the OTP? "}
          <Text style={styles.link} onPress={handleResend} accessibilityRole="button">
            Resend OTP
          </Text>
        </Text>
      )}
    </AuthFormScreen>
  );
}

const styles = createStyles(() => ({
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
  notice: {
    ...Typography.caption,
    color: Colors.successText,
  },
  hint: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  link: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
}));
