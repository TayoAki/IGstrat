import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Invite } from '@/api/types';
import { Avatar } from '@/components/avatar';
import { Words } from '@/components/words';
import { colors, radius, spacing } from '@/theme';

/** Who's coming. Before you answer it's only a number. */
export function Faces({ e }: { e: Invite }) {
  const yes = e.guests.filter((g) => g.rsvp === 'yes');
  const maybe = e.guests.filter((g) => g.rsvp === 'maybe').length;
  const count = `${e.going} going${maybe && e.inside ? ` · ${maybe} maybe` : ''}`;
  return (
    <View style={{ gap: 12 }}>
      <Words as="title" accessibilityRole="header">Who’s coming</Words>
      {!e.inside ? (
        <View style={styles.locked}>
          <Words as="strong">{e.going} going</Words>
          <Words style={{ color: colors.soft }}>Say Going or Maybe to see who, {e.hidden ? 'where, ' : ''}and the chat.</Words>
        </View>
      ) : yes.length ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${count}. See the guest list`} onPress={() => router.push(`/e/${e.code}/guests`)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
          <View style={{ flexDirection: 'row' }}>
            {yes.slice(0, 5).map((g, i) => <View key={g.id} style={[styles.ring, i > 0 && { marginLeft: -12 }]}><Avatar name={g.name} face={g.face} /></View>)}
          </View>
          <Words as="strong" style={{ flex: 1 }}>{count}</Words>
        </Pressable>
      ) : (
        <Words style={{ color: colors.soft }}>Nobody yet. Go first.</Words>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  locked: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.card },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, minHeight: 48 },
  ring: { borderWidth: 2, borderColor: colors.ground, borderRadius: radius.full },
});
