import { useLocalSearchParams } from 'expo-router';

import { ChallengePage } from '@/screens/challenge';

export default function ChallengePageRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <ChallengePage code={code} />;
}
