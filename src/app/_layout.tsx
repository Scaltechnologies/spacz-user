import {
  Montserrat_400Regular,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
  Montserrat_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/montserrat';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

import { BrandSplash } from '@/components/common/Brand';
import { Colors } from '@/constants/colors';
import { InAppBanner } from '@/components/notifications/InAppBanner';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Widest the app gets in a browser; beyond it the page shows the app as a centred column. */
const MAX_APP_WIDTH = 560;

export default function RootLayout() {
  const hydrate = useAuthStore((state) => state.hydrate);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const [fontsLoaded, fontsError] = useFonts({
    Montserrat_400Regular,
    Montserrat_600SemiBold,
    Montserrat_700Bold,
    Montserrat_800ExtraBold,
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
    return <BrandSplash />;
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
      {/* On a wide browser window the app is a centred phone-width column, as in the designs. */}
      <View style={Platform.OS === 'web' ? { flex: 1, backgroundColor: Colors.surface } : { flex: 1 }}>
      <View style={Platform.OS === 'web' ? { flex: 1, width: '100%', maxWidth: MAX_APP_WIDTH, alignSelf: 'center', backgroundColor: Colors.background } : { flex: 1 }}>
      <Stack key={scheme} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="study-centre" />
        <Stack.Screen name="bookings" />
        <Stack.Screen name="transfers" />
        <Stack.Screen name="refunds" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="offers" />
        <Stack.Screen name="coming-soon" />
      </Stack>
      <InAppBanner />
      </View>
      </View>
    </ThemeProvider>
  );
}
