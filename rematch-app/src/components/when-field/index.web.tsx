import { Field } from '@/components/field';

import type { WhenProps } from '.';

const typed = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** The browser version, for looking at the app on a computer. */
export function WhenField({ label, value, onChange }: WhenProps) {
  return <Field label={label} defaultValue={typed(value)} onChangeText={(t) => { const ms = Date.parse(t); if (ms) onChange(ms); }} />;
}
