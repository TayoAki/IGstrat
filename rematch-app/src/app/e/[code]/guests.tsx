import { useLocalSearchParams } from 'expo-router';

import { Guests } from '@/screens/invite/guests';

export default function GuestsRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Guests code={code} />;
}
