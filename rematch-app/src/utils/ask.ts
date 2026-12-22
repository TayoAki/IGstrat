import { Alert } from 'react-native';

/** The phone's own question box, for things that are hard to take back. */
export function ask(title: string, yes: string, onYes: () => void, { body, danger, no = 'Cancel', onNo }: { body?: string; danger?: boolean; no?: string; onNo?: () => void } = {}) {
  if (process.env.EXPO_OS === 'web') return void (window.confirm(title) ? onYes() : onNo?.());
  Alert.alert(title, body, [{ text: no, style: 'cancel', onPress: onNo }, { text: yes, style: danger ? 'destructive' : 'default', onPress: onYes }]);
}
