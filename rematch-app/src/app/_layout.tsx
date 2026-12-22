import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, useFonts } from '@expo-google-fonts/barlow-condensed';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { colors } from '@/theme';
import { ready } from '@/tracking/db';
import { recover, useLive } from '@/tracking/recorder';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.ground, card: colors.ground, text: colors.ink, border: colors.line, primary: colors.bib },
};

export default function RootLayout() {
  const [loaded, failed] = useFonts({ BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });
  const [stored, setStored] = useState(!ready);
  useEffect(() => void ready?.then(() => setStored(true)), []);
  // If the font fails, the phone's own font is better than no app.
  return stored && (loaded || failed) ? <App /> : null;
}

function App() {
  useOpenRun();
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerTintColor: colors.ink }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="recording" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="run/[id]" options={{ title: '' }} />
      </Stack>
    </ThemeProvider>
  );
}

/** Opens straight to a run that's still going, and checks tracking each time the app comes back. */
function useOpenRun() {
  const open = useLive().run != null;
  useEffect(() => {
    recover().catch(console.warn);
    const watching = AppState.addEventListener('change', (state) => {
      if (state === 'active') recover().catch(console.warn);
    });
    return () => watching.remove();
  }, []);
  useEffect(() => {
    if (open) router.navigate('/recording');
    // Only when the app opens. Later, the Start button does it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
