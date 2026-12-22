import { useLocalSearchParams } from 'expo-router';

import { RacePage } from '@/screens/race';

export default function RacePageRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <RacePage code={code} />;
}
