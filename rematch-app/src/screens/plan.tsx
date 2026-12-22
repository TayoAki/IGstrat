import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { zone } from '@/api/account';
import { api, photo } from '@/api/client';
import { addKeys } from '@/api/keys';
import { COVERS, coursesFor, KINDS, PLANNABLE } from '@/api/kinds';
import { queries } from '@/api/queries';
import { usePerson } from '@/api/session';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Chips } from '@/components/chips';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { Problem } from '@/components/notice';
import { WhenField } from '@/components/when-field';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, radius, spacing } from '@/theme';
import { nextSaturday } from '@/utils/when';

const kinds = PLANNABLE.map((k) => [k, KINDS[k].label] as const);

/** Make an invite. Your name is already known, so it's what, when and where. */
export function Plan() {
  const me = usePerson();
  const [kind, setKind] = useState<string>('run');
  const [name, setName] = useState(KINDS.run.name);
  const [starts, setStarts] = useState(() => nextSaturday(Date.now()));
  const [place, setPlace] = useState('');
  const [hide, setHide] = useState(false);
  const [details, setDetails] = useState(KINDS.run.details);
  const [cover, setCover] = useState('run');
  const [cap, setCap] = useState('');
  const [course, setCourse] = useState<string | null>(null);
  const [teams, setTeams] = useState('');
  const { busy, problem, act } = useAct();
  const courses = coursesFor(kind);

  const pick = (next: string) => {
    // Swap in the new kind's words, but never over something they typed.
    if (name === KINDS[kind].name) setName(KINDS[next].name);
    if (details === KINDS[kind].details) setDetails(KINDS[next].details);
    if (cover === KINDS[kind].cover) setCover(KINDS[next].cover);
    setKind(next);
    setCourse(coursesFor(next)[0]?.[0] ?? null);
  };
  const make = act(async () => {
    if (!name.trim()) throw new Error('Give it a name.');
    const made = await api<{ code: string; hostKey: string; me: { id: number; key: string } }>('/events', {
      body: { kind, name, starts, tz: zone(), hostName: me?.name, place, hide: hide && !!place.trim(), details, cover, tone: 'bib', cap: cap ? Number(cap) : null, legs: courses.find(([id]) => id === course)?.[1].legs ?? [], ...(kind === 'xc' && teams.trim() && { squads: teams.split(',').map((t) => t.trim()).filter(Boolean), score: 3 }) },
    });
    addKeys(`event:${made.code}`, { hostKey: made.hostKey, ...made.me });
    queries.invalidateQueries({ queryKey: ['home'] });
    router.dismissTo('/');
    router.push(`/e/${made.code}`);
  });

  return (
    <Form>
      <Chips label="What are you planning?" options={kinds} value={kind} onPick={pick} />
      <Field label="What’s it called?" value={name} onChangeText={setName} maxLength={60} />
      <WhenField label="When" value={starts} onChange={setStarts} />
      <View style={{ gap: spacing.sm }}>
        <Field label="Where" value={place} onChangeText={setPlace} maxLength={120} placeholder="Riverside Park, main gate" />
        <Check title="Hide the address" note="Only people who say Going or Maybe see it." on={hide} onChange={setHide} />
      </View>
      {courses.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Words as="strong">The course</Words>
          <Chips label="The course" options={courses.map(([id, c]) => [id, c.label] as const)} value={course} onPick={setCourse} />
        </View>
      )}
      {kind === 'xc' && <Field label="Teams (optional)" value={teams} onChangeText={setTeams} placeholder="Blue, Green" hint="Put a comma between them. The first 3 on each team score." maxLength={160} />}
      <Field label="Details" value={details} onChangeText={setDetails} maxLength={600} multiline />
      <Field label="Most people who can come (optional)" value={cap} onChangeText={(t) => setCap(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} placeholder="No limit" />
      <View style={{ gap: spacing.sm }}>
        <Words as="strong">Cover photo</Words>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }} accessibilityRole="radiogroup" style={{ marginHorizontal: -spacing.md, paddingHorizontal: spacing.md }}>
          {COVERS.map((c) => (
            <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`${c} photo`} accessibilityState={{ checked: c === cover }} onPress={() => setCover(c)} style={({ pressed }) => [styles.photo, { borderColor: c === cover ? colors.bib : colors.clear, opacity: pressed ? 0.7 : 1 }]}>
              <Image source={photo(`${c}-s`)} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <Problem words={problem} />
      <Button title="Make the invite" disabled={busy} onPress={make} />
      <Words as="small">Check your park’s rules before you invite a crowd. Everyone takes part at their own risk.</Words>
    </Form>
  );
}

const styles = StyleSheet.create({ photo: { width: 104, height: 78, overflow: 'hidden', borderWidth: 3, borderRadius: radius.md } });
