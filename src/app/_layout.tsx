import {
  Montserrat_400Regular,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
  useFonts,
} from '@expo-google-fonts/montserrat';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';

import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const hydrate = useAuthStore((state) => state.hydrate);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const [fontsLoaded, fontsError] = useFonts({
    Montserrat_400Regular,
    Montserrat_600SemiBold,
    Montserrat_700Bold,
  });
  const [splashHidden, setSplashHidden] = useState(false);
  const hydrateTheme = useThemeStore((state) => state.hydrate);
  const themeHydrated = useThemeStore((state) => state.isHydrated);
  const scheme = useThemeStore((state) => state.scheme);
  const isReady = isHydrated && themeHydrated && (fontsLoaded || !!fontsError);

  useEffect(() => {
    hydrateTheme();
    hydrate();
  }, [hydrate, hydrateTheme]);

  useEffect(() => {
    if (isReady && !splashHidden) {
      SplashScreen.hideAsync()
        .catch(() => {})
        .finally(() => setSplashHidden(true));
    }
  }, [isReady, splashHidden]);

  if (!isReady) {
    return <Loader fullScreen />;
  }

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: Colors.primary,
      background: Colors.background,
      card: Colors.background,
      text: Colors.text,
      border: Colors.border,
      notification: Colors.error,
    },
  };

  // Keyed by the scheme: a theme change re-renders every screen with the new palette (see constants/theme.ts).
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack key={scheme} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="study-centre" />
        <Stack.Screen name="bookings" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="offers" />
      </Stack>
    </ThemeProvider>
  );
}
