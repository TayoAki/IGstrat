import { View } from 'react-native';

import { Words } from '@/components/words';

export function Stat({ label, value, say }: { label: string; value: string; say?: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${say ?? value}`} style={{ flex: 1, minWidth: 90 }}>
      <Words as="number">{value}</Words>
      <Words as="small">{label}</Words>
    </View>
  );
}
