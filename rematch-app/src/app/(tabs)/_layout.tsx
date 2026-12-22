import { NativeTabs } from 'expo-router/native-tabs';

import { usePerson } from '@/api/session';
import { colors } from '@/theme';

export default function TabsLayout() {
  if (!usePerson()) return null; // the root layout is on its way to welcome
  return (
    <NativeTabs
      backgroundColor={colors.ground}
      indicatorColor={colors.raised}
      tintColor={colors.bib}
      iconColor={{ default: colors.soft, selected: colors.bib }}
      labelStyle={{ default: { color: colors.soft }, selected: { color: colors.bib } }}>
      <NativeTabs.Trigger name="(races)">
        <NativeTabs.Trigger.Icon sf="flag.checkered" md="sports_score" />
        <NativeTabs.Trigger.Label>Races</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="track">
        <NativeTabs.Trigger.Icon sf="figure.run" md="directions_run" />
        <NativeTabs.Trigger.Label>Run</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="runs">
        <NativeTabs.Trigger.Icon sf="list.bullet" md="format_list_bulleted" />
        <NativeTabs.Trigger.Label>My runs</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="me">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="account_circle" />
        <NativeTabs.Trigger.Label>You</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
