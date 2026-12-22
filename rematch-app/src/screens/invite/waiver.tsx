import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Invite } from '@/api/types';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Chips } from '@/components/chips';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { Problem, Waiting } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, radius, spacing } from '@/theme';

import { act, useInvite } from './use-invite';

type Kind = 'me' | 'adult' | 'child';

export function Waiver({ code }: { code: string }) {
  const { data: e, error, refetch } = useInvite(code);
  if (!e) return <Waiting problem={error?.message} onRetry={refetch} />;
  if (!e.waiver?.left) return <Form><Words as="title">All signed</Words><Words>The host has what they need from your group.</Words><Button title="Done" onPress={() => router.back()} /></Form>;
  // A new form for each person, so one person's ticks never carry over to the next.
  return <Sign key={e.waiver.mine.length + e.waiver.version} e={e} waiver={e.waiver} />;
}

function Sign({ e, waiver }: { e: Invite; waiver: NonNullable<Invite['waiver']> }) {
  const [kind, setKind] = useState<Kind>(waiver.mine.length ? 'adult' : 'me');
  const [child, setChild] = useState('');
  const [signer, setSigner] = useState('');
  const [age, setAge] = useState(false);
  const [agree, setAgree] = useState(false);
  const { busy, problem, setProblem, act: run } = useAct();
  const isChild = kind === 'child';
  const sign = () => {
    if (isChild && !child.trim()) return setProblem('Add the child’s full name.');
    if (!age || !agree) return setProblem('Turn on both switches to sign.');
    if (!signer.trim()) return setProblem('Type your full name to sign.');
    run(() => act(e.code, 'sign', { kind, person: child, signer, agree, adult: !isChild && age, guardian: isChild && age, version: waiver.version }))();
  };
  return (
    <Form>
      {waiver.mine.length > 0 && <Words>{waiver.left === 1 ? '1 more person' : `${waiver.left} more people`} in your group to sign.</Words>}
      <View style={styles.text}><Words selectable>{waiver.body}</Words></View>
      <View style={{ gap: spacing.sm }}>
        <Words as="strong">Who is this for?</Words>
        <Chips label="Who is this for?" options={[['me', 'Me'], ['adult', 'Another adult, signing here'], ['child', 'A child I look after']] as const} value={kind} onPick={(k) => { setKind(k); setAge(false); setAgree(false); setSigner(''); }} />
      </View>
      {isChild && <Field label="The child’s full name" value={child} onChangeText={setChild} maxLength={80} autoComplete="off" />}
      <Check title={isChild ? 'I’m their parent or legal guardian' : 'I’m 18 or older'} on={age} onChange={setAge} />
      <Check title="I’ve read it and I agree" note="Typing the name below counts as a signature." on={agree} onChange={setAgree} />
      <Field label={isChild ? 'Your full name' : 'Full name'} value={signer} onChangeText={setSigner} maxLength={80} autoComplete={kind === 'me' ? 'name' : 'off'} hint="The host gets the name, the time, your account email and these exact words." />
      <Problem words={problem} />
      <Button title="Sign it" disabled={busy} onPress={sign} />
    </Form>
  );
}

const styles = StyleSheet.create({ text: { padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.card } });
