import { useLocalSearchParams } from 'expo-router';

import { RsvpSheet } from '@/screens/invite/rsvp-sheet';

export default function RsvpSheetRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <RsvpSheet code={code} />;
}
