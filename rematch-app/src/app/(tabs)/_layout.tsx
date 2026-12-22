import { NativeTabs } from 'expo-router/native-tabs';

import { colors } from '@/theme';

export default function TabsLayout() {
  return (
    <NativeTabs
      backgroundColor={colors.ground}
      indicatorColor={colors.raised}
      tintColor={colors.bib}
      iconColor={{ default: colors.soft, selected: colors.bib }}
      labelStyle={{ default: { color: colors.soft }, selected: { color: colors.bib } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="figure.run" md="directions_run" />
        <NativeTabs.Trigger.Label>Run</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="runs">
        <NativeTabs.Trigger.Icon sf="list.bullet" md="format_list_bulleted" />
        <NativeTabs.Trigger.Label>My runs</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
