import { Stack } from 'expo-router/stack';

import { colors } from '@/theme';

export default function MeLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.ink, headerShadowVisible: false }}>
      <Stack.Screen name="index" options={{ title: 'You', headerLargeTitleEnabled: true }} />
    </Stack>
  );
}
