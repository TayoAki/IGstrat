import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { addKeys, device } from '@/api/keys';
import { queries } from '@/api/queries';
import { person } from '@/api/session';
import { Button } from '@/components/button';
import { Chips } from '@/components/chips';
import { Field } from '@/components/field';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, radius, spacing } from '@/theme';
import { ask } from '@/utils/ask';

import { act, type LiveRace } from './use-race';

/** Get on the start list. We know your name, so it's one tap, unless you're entering a relay team. */
export function Join({ race, title }: { race: LiveRace; title: string }) {
  const relay = race.type === 'relay';
  const [team, setTeam] = useState('');
  const [squad, setSquad] = useState<string | null>(null);
  const { busy, problem, act: run } = useAct();
  const name = relay ? team : (person()?.name ?? '');

  const join = async (claim?: boolean) => {
    try {
      const made = await act<{ id: number; key: string }>(race.code, 'join', { name, device: device(), claim, squad });
      addKeys(`race:${race.code}`, made);
      await queries.invalidateQueries({ queryKey: ['race', race.code] });
    } catch (e) {
      if (claim || !(e instanceof ApiError) || e.status !== 409 || !/already on the start list/.test(e.message)) throw e;
      const mine = await new Promise((done) => ask(`${name} is already in. Is that you?`, 'Yes, that’s me', () => done(true), { body: 'Say yes if you joined from another phone or browser.', no: 'No', onNo: () => done(false) }));
      if (!mine) throw new Error(relay ? 'Pick another team name.' : 'Someone with your name is already in. Change your name under You, then join again.', { cause: e });
      await join(true);
    }
  };
  return (
    <View style={styles.panel}>
      {relay && <Field label="Your team name" value={team} onChangeText={setTeam} maxLength={30} autoComplete="off" />}
      {race.squads.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Words as="strong">Your team</Words>
          <Chips label="Your team" options={race.squads.map((s) => [s, s] as const)} value={squad} onPick={setSquad} />
        </View>
      )}
      <Problem words={problem} />
      <Button title={title} disabled={busy || !name.trim()} onPress={run(() => join())} />
      {!relay && <Words as="small">You’ll race as {name}.</Words>}
    </View>
  );
}

const styles = StyleSheet.create({ panel: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.card } });
