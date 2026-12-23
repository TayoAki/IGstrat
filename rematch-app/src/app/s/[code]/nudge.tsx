import { useLocalSearchParams } from 'expo-router';

import { Nudge } from '@/screens/challenge/nudge';

export default function NudgeRoute() {
  const { code, to } = useLocalSearchParams<{ code: string; to: string }>();
  return <Nudge code={code} to={Number(to)} />;
}
