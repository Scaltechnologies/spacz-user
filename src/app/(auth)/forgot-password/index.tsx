import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { AuthFormScreen } from '@/components/auth/AuthFormScreen';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { recoveryErrorMessage, usePasswordRecovery } from '@/components/auth/PasswordRecovery';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { validateIndianMobile } from '@/utils/validation';

/** Keeps the 10-digit number, also when it is pasted or autofilled with +91 or a leading 0. */
function toMobileDigits(text: string): string {
  const digits = text.replace(/\D/g, '');
  return (digits.length > 10 ? digits.replace(/^(91|0)/, '') : digits).slice(0, 10);
}

/** Step 1 of password recovery: the registered mobile number. */
export default function ForgotPasswordScreen() {
  const { sendOtp } = usePasswordRecovery();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  async function handleContinue() {
    if (isSending) return;
    const validationError = validateIndianMobile(phone);
    setError(validationError);
    if (validationError) return;
    setIsSending(true);
    try {
      await sendOtp(phone);
      router.push('/(auth)/forgot-password/otp');
    } catch (err) {
      setError(recoveryErrorMessage(err, 'Could not send the OTP. Please try again.'));
    } finally {
      setIsSending(false);
    }
  }

  return (
    <AuthFormScreen
      onBack={() => router.dismissTo('/(auth)/login')}
      footer={<Button label="Continue" onPress={handleContinue} loading={isSending} />}>
      <AuthHeader
        heading="Forgot Password?"
        subheading="Enter your registered mobile number. We'll send you an OTP to verify your identity."
      />
      <View style={styles.field}>
        <Text style={styles.label}>Mobile number</Text>
        <View style={styles.row}>
          <View style={styles.countryCode}>
            <Text style={styles.countryCodeText}>+91</Text>
          </View>
          <View style={styles.number}>
            <Input
              value={phone}
              onChangeText={(text) => {
                setPhone(toMobileDigits(text));
                setError(null);
              }}
              placeholder="9876543210"
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              accessibilityLabel="Mobile number"
              autoFocus
              editable={!isSending}
              returnKeyType="done"
              onSubmitEditing={handleContinue}
              style={styles.input}
            />
          </View>
        </View>
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>
    </AuthFormScreen>
  );
}

const styles = createStyles(() => ({
  field: {
    gap: Spacing.xxs,
  },
  label: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  countryCode: {
    minHeight: 48,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryCodeText: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  number: {
    flex: 1,
  },
  input: {
    minHeight: 48,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
}));
