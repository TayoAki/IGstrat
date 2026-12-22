import { useLocalSearchParams } from 'expo-router';

import { InvitePage } from '@/screens/invite';

export default function InvitePageRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <InvitePage code={code} />;
}
