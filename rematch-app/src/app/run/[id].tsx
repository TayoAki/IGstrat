import { useLocalSearchParams } from 'expo-router';

import { Summary } from '@/screens/summary';

export default function RunRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Summary id={id} />;
}
