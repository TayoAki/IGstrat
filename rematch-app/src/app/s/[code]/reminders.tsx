import { useLocalSearchParams } from 'expo-router';

import { ReminderSettings } from '@/screens/challenge/reminders';

export default function RemindersRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <ReminderSettings code={code} />;
}
