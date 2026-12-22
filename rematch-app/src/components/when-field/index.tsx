import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Words } from '@/components/words';
import { colors, spacing } from '@/theme';
import { day, hour } from '@/utils/when';

export type WhenProps = { label: string; value: number; onChange: (ms: number) => void };

/** Each phone's own date and time pickers. */
export function WhenField({ label, value, onChange }: WhenProps) {
  const date = new Date(value);
  const ask = (mode: 'date' | 'time') =>
    DateTimePickerAndroid.open({ value: date, mode, minimumDate: mode === 'date' ? new Date() : undefined, onChange: (e, next) => { if (e.type === 'set' && next) onChange(next.getTime()); } });
  return (
    <View style={{ gap: spacing.sm }}>
      <Words as="strong">{label}</Words>
      {process.env.EXPO_OS === 'ios' ? (
        <DateTimePicker value={date} mode="datetime" display="compact" themeVariant="dark" accentColor={colors.bib} minimumDate={new Date()} onChange={(_, next) => next && onChange(next.getTime())} style={{ alignSelf: 'flex-start' }} />
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button title={day(value)} look="secondary" style={{ flex: 3 }} onPress={() => ask('date')} />
          <Button title={hour(value)} look="secondary" style={{ flex: 2 }} onPress={() => ask('time')} />
        </View>
      )}
    </View>
  );
}
