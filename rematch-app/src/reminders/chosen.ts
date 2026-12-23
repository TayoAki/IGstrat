/** Which challenges this phone reminds you about. */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

const KEY = 'reminding';
const read = () => Storage.getItemSync(KEY) ?? '';
const listeners = new Set<() => void>();
const watch = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

export const isOn = (code: string) => read().split(' ').includes(code);
export const useChosen = () => useSyncExternalStore(watch, read);
export function useReminding(code: string): [on: boolean, set: (on: boolean) => void] {
  const on = useChosen().split(' ').includes(code);
  return [
    on,
    (next) => {
      Storage.setItemSync(KEY, [...read().split(' ').filter((c) => c && c !== code), ...(next ? [code] : [])].join(' '));
      listeners.forEach((tell) => tell());
    },
  ];
}
