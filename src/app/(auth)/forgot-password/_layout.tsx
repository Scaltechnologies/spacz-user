import { Stack } from 'expo-router';

import { PasswordRecoveryProvider } from '@/components/auth/PasswordRecovery';

export default function ForgotPasswordLayout() {
  return (
    <PasswordRecoveryProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="otp" />
        <Stack.Screen name="reset" />
        {/* The reset is done: swiping back into it makes no sense. */}
        <Stack.Screen name="success" options={{ gestureEnabled: false }} />
      </Stack>
    </PasswordRecoveryProvider>
  );
}
