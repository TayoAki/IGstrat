import { FlatList, StyleSheet, View } from 'react-native';

import type { Guest } from '@/api/types';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Problem, Waiting } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, spacing } from '@/theme';
import { ask } from '@/utils/ask';

import { act, useInvite } from './use-invite';

const ORDER = { yes: 0, maybe: 1, no: 2 } as const;
const SAID = { yes: 'Going', maybe: 'Maybe', no: 'Can’t go' } as const;

export function Guests({ code }: { code: string }) {
  const { data: e, error, refetch } = useInvite(code);
  const { busy, problem, act: run } = useAct();
  if (!e) return <Waiting problem={error?.message} onRetry={refetch} />;
  const note = (g: Guest) => [SAID[g.rsvp], g.host && 'Host', g.pace, g.plus > 0 && `+${g.plus}${g.names.some(Boolean) ? ` (${g.names.filter(Boolean).join(', ')})` : ''}`, g.here && 'Here'].filter(Boolean).join(' · ');
  return (
    <FlatList
      data={[...e.guests].sort((a, b) => ORDER[a.rsvp] - ORDER[b.rsvp])}
      keyExtractor={(g) => String(g.id)}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.ground }}
      contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl * 2 }}
      ListHeaderComponent={<Problem words={problem} />}
      ListEmptyComponent={<Words>Answer the invite to see who’s coming.</Words>}
      renderItem={({ item: g }) => (
        <View style={styles.row}>
          <Avatar name={g.name} face={g.face} />
          <View style={{ flex: 1 }}>
            <Words as="strong">{g.name}{g.id === e.me?.id ? ' (you)' : ''}</Words>
            <Words as="small">{note(g)}</Words>
          </View>
          {e.host && !g.host && <Button title="Remove" look="secondary" style={{ minHeight: 44, paddingHorizontal: spacing.md }} disabled={busy} onPress={() => ask(`Remove ${g.name} from the list?`, 'Remove', run(() => act(code, 'remove', { guest: g.id })), { danger: true })} />}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line } });
