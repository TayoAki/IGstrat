import { useLocalSearchParams } from 'expo-router';

import { Waiver } from '@/screens/invite/waiver';

export default function WaiverRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Waiver code={code} />;
}
