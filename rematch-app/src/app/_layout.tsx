import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, useFonts } from '@expo-google-fonts/barlow-condensed';
import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, type NativeStackNavigationOptions, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Pressable } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { queries } from '@/api/queries';
import { usePerson } from '@/api/session';
import { Icon } from '@/components/icon';
import { useReminders } from '@/reminders';
import { colors } from '@/theme';
import { ready } from '@/tracking/db';
import * as outbox from '@/tracking/outbox';
import { recover, runPath, useLive } from '@/tracking/recorder';

SplashScreen.preventAutoHideAsync();

// Opening an invite from a link still leaves home underneath to go back to.
export const unstable_settings = { anchor: '(tabs)' };

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.ground, card: colors.ground, text: colors.ink, border: colors.line, primary: colors.bib },
};
// An iPhone has no back arrow on a page that slides up, and swiping it down is easy to miss.
const pops = {
  presentation: 'modal',
  headerLeft: process.env.EXPO_OS === 'ios' ? () => (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={18} />
    </Pressable>
  ) : undefined,
} satisfies NativeStackNavigationOptions;
const sheet = { presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.6, 1], contentStyle: { backgroundColor: colors.ground } } satisfies NativeStackNavigationOptions;

export default function RootLayout() {
  const [loaded, failed] = useFonts({ BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });
  const [stored, setStored] = useState(!ready);
  useEffect(() => void ready?.then(() => setStored(true)), []);
  // If the font fails, the phone's own font is better than no app.
  return stored && (loaded || failed) ? <App /> : null;
}

function App() {
  const signedIn = usePerson() != null;
  useGate(signedIn);
  useOpenRun(signedIn);
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <QueryClientProvider client={queries}>
      <Reminders signedIn={signedIn} />
      <KeyboardProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerTintColor: colors.ink, headerShadowVisible: false }}>
            {/* The gate: without a name and an email, only an invite opens, and answering it asks for them. See useGate. */}
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Protected guard={signedIn}>
              <Stack.Screen name="recording" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
              <Stack.Screen name="run/[id]" options={{ title: '' }} />
              <Stack.Screen name="plan" options={{ title: 'Plan a race', ...pops }} />
              <Stack.Screen name="challenge" options={{ title: 'Start a challenge', ...pops }} />
              <Stack.Screen name="s/[code]/nudge" options={{ title: '', ...sheet }} />
              <Stack.Screen name="s/[code]/reminders" options={{ title: 'Reminders', ...sheet }} />
              <Stack.Screen name="edit-me" options={{ title: 'Your details', ...pops }} />
              <Stack.Screen name="e/[code]/rsvp" options={{ title: 'Before you join', ...sheet }} />
              <Stack.Screen name="e/[code]/guests" options={{ title: 'Who’s coming', ...sheet }} />
              <Stack.Screen name="e/[code]/waiver" options={{ title: 'Sign the waiver', ...pops }} />
            </Stack.Protected>
            <Stack.Screen name="welcome" options={{ headerShown: false }} />
            <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
            <Stack.Screen name="e/[code]/index" options={{ title: '', headerTransparent: true }} />
            <Stack.Screen name="r/[code]" options={{ title: '' }} />
            <Stack.Screen name="s/[code]/index" options={{ title: '' }} />
          </Stack>
        </ThemeProvider>
      </KeyboardProvider>
    </QueryClientProvider>
  );
}

function Reminders({ signedIn }: { signedIn: boolean }) {
  useReminders(signedIn);
  return null;
}

/** Signed out, or signed out from somewhere else: everything but links and signing in leads to welcome. */
function useGate(signedIn: boolean) {
  const at = useSegments()[0] as string | undefined;
  const open = signedIn || ['welcome', 'sign-in', 'e', 'r', 's'].includes(at ?? '');
  useEffect(() => {
    if (open) return;
    // Next tick, once the router has let go of the page that just closed.
    const timer = setTimeout(() => router.replace('/welcome'));
    return () => clearTimeout(timer);
  }, [open, at]);
}

/** Opens straight to a run that's still going, checks tracking, and sends any saved times each time the app comes back. */
function useOpenRun(signedIn: boolean) {
  const { run } = useLive();
  useEffect(() => {
    const wake = () => {
      recover().catch(console.warn);
      outbox.send();
    };
    wake();
    const watching = AppState.addEventListener('change', (state) => state === 'active' && wake());
    const again = setInterval(() => AppState.currentState === 'active' && outbox.send(), 15_000);
    return () => {
      watching.remove();
      clearInterval(again);
    };
  }, []);
  useEffect(() => {
    if (run && signedIn) router.navigate(runPath(run));
    // Only when the app opens. Later, the buttons do it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
