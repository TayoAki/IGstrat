import { Stack } from 'expo-router/stack';

import { colors } from '@/theme';

export default function RunsLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.ink, headerShadowVisible: false }}>
      <Stack.Screen name="index" options={{ title: 'My runs', headerLargeTitleEnabled: true }} />
    </Stack>
  );
}
