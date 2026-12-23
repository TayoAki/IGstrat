import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { syncKeys } from '@/api/account';
import { api, photo } from '@/api/client';
import { keysOf } from '@/api/keys';
import { kindOf } from '@/api/kinds';
import type { ChallengeRow, Home as HomeData } from '@/api/types';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Problem, Waiting } from '@/components/notice';
import { Words } from '@/components/words';
import { useNow } from '@/hooks/use-now';
import { colors, radius, spacing } from '@/theme';
import { clock } from '@/utils/format';
import { countdown, day, dayName, plural, when } from '@/utils/when';

import { PasteLink } from './paste-link';

const PLUS = { ios: 'plus', android: 'add', web: 'add' } as const;
const ANSWER = { yes: 'You’re going', maybe: 'You said maybe', no: 'You can’t go' } as const;

type Row = { path: `/${'e' | 'r' | 's'}/${string}`; name: string; cover: string; line: string; tag: string; sort: number; past: boolean };

function rowsOf(data: HomeData, now: number): Row[] {
  const invites = data.invites.map((i): Row => {
    const past = i.starts < now - 12 * 3_600_000 || i.status !== 'open' && i.status !== 'running';
    return { path: `/e/${i.code}`, name: i.name, cover: i.cover, line: when(i.starts, i.tz), sort: i.starts, past, tag: i.status === 'cancelled' ? 'Cancelled' : `${i.host ? 'You’re hosting' : i.rsvp ? ANSWER[i.rsvp] : 'Answer the invite'} · ${i.going} going` };
  });
  const races = data.races.map((r): Row => {
    const past = r.status === 'done';
    return { path: `/r/${r.code}`, name: r.name, cover: kindOf(r.type).cover, line: past ? day(r.starts ?? r.made) : r.starts ? when(r.starts) : 'Any time', sort: r.starts ?? r.made, past, tag: r.status === 'running' ? 'Racing now' : past ? (r.ms != null ? `Your time ${clock(r.ms)}` : 'Finished') : `${r.host ? 'You’re hosting' : 'You’re in'} · ${plural(r.racers, 'racer')}` };
  });
  const rows = [...invites, ...races];
  return [...rows.filter((r) => !r.past).sort((a, b) => a.sort - b.sort), ...rows.filter((r) => r.past).sort((a, b) => b.sort - a.sort)];
}

function challengeRow({ code, name, days, people, me }: ChallengeRow): Row {
  const line = !me ? 'You’re not doing this one' : me.finished ? `${days} days done` : me.begun ? `Day ${me.day} of ${days}` : `Starts ${dayName(me.start)}`;
  const tag = !me || me.finished ? `${people} in the group` : !me.begun ? 'Starts soon' : me.done ? `Done today · ${me.streak}-day streak` : `${plural(me.left, 'thing')} left today`;
  return { path: `/s/${code}`, name, cover: `coach-${me?.done || me?.finished ? 'win' : me?.begun ? 'happy' : 'asleep'}`, line, tag, sort: 0, past: !me || me.finished };
}

/** Everything you're part of, whichever phone or browser you joined it from. */
export function Home() {
  const now = useNow(true, 30_000);
  const { data, error, refetch } = useQuery({ queryKey: ['home'], queryFn: () => api<HomeData>('/me/home', { body: {} }), refetchInterval: 30_000 });
  const [pulling, setPulling] = useState(false);

  // Something joined on the website: fetch its keys, so it's ours to answer and race here too.
  useEffect(() => {
    const missing = data && [...data.invites.filter((i) => i.rsvp || i.host).map((i) => `event:${i.code}`), ...data.races.map((r) => `race:${r.code}`), ...data.streaks.map((s) => `streak:${s.code}`)].some((about) => !keysOf(about).key && !keysOf(about).hostKey);
    if (missing) syncKeys().catch(() => {});
  }, [data]);

  if (!data) return <Waiting problem={error?.message} onRetry={refetch} />;
  const rows = rowsOf(data, now);
  const challenges = data.streaks.map(challengeRow).sort((a, b) => Number(a.past) - Number(b.past));
  const firstPast = rows.findIndex((r) => r.past);
  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => r.path}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.ground }}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl tintColor={colors.bib} refreshing={pulling} onRefresh={() => { setPulling(true); refetch().finally(() => setPulling(false)); }} />}
      ListHeaderComponent={
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <Problem words={error && `${error.message} This is what we last saw.`} />
          {challenges.length > 0 && (
            <View>
              <Words as="title" accessibilityRole="header">Challenges</Words>
              {challenges.map((c) => <Card key={c.path} row={c} soon={null} />)}
            </View>
          )}
          <Button title="Plan a race" icon={PLUS} onPress={() => router.push('/plan')} />
          <Button title="Start a challenge" look="secondary" icon={{ ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' }} onPress={() => router.push('/challenge')} />
          {challenges.length > 0 && rows.length > 0 && !rows[0].past && <Words as="title" accessibilityRole="header">Races</Words>}
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Words as="title">No races yet</Words>
          <Words style={{ color: colors.soft }}>Plan one and send the link to friends, or paste a link someone sent you.</Words>
        </View>
      }
      ListFooterComponent={<PasteLink />}
      renderItem={({ item, index }) => (
        <>
          {index === firstPast && <Words as="title" accessibilityRole="header" style={{ paddingVertical: spacing.sm }}>Past</Words>}
          <Card row={item} soon={item.past ? null : countdown(item.sort, now)} />
        </>
      )}
    />
  );
}

function Card({ row, soon }: { row: Row; soon: string | null }) {
  const coach = row.cover.startsWith('coach-');
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(row.path)} accessibilityLabel={`${row.name}. ${row.line}. ${row.tag}`} style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.card }]}>
      <Image source={photo(coach ? row.cover : `${row.cover}-s`)} style={styles.photo} contentFit={coach ? 'contain' : 'cover'} accessible={false} />
      <View style={{ flex: 1, gap: 2 }}>
        <Words as="title" numberOfLines={2}>{row.name}</Words>
        <Words as="small">{row.line}{soon && row.line !== 'Any time' ? ` · ${soon}` : ''}</Words>
        <Words as="small" style={!row.past && { color: colors.bib }}>{row.tag}</Words>
      </View>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={18} color={colors.soft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.md, paddingBottom: spacing.xl * 2 },
  empty: { gap: spacing.xs, paddingVertical: spacing.lg },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  photo: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.card },
});
