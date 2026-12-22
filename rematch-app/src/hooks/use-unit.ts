import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { Unit } from '@/utils/format';

const listeners = new Set<() => void>();

/** Miles where road signs use miles, unless someone has chosen. */
function guess(): Unit {
  return /-(US|GB|LR|MM)\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'mi' : 'km';
}
let unit: Unit | null = null;
const read = () => (unit ??= (Storage.getItemSync('unit') as Unit | null) ?? guess());

export const useUnit = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, read);

export function setUnit(next: Unit) {
  unit = next;
  Storage.setItemSync('unit', next);
  listeners.forEach((tell) => tell());
}
