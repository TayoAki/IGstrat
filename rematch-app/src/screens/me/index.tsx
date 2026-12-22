import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';

import { deleteAccount, signOut } from '@/api/account';
import { api, SITE } from '@/api/client';
import { queries } from '@/api/queries';
import type { Me as Profile } from '@/api/types';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Field } from '@/components/field';
import { Line } from '@/components/line';
import { Problem, Waiting } from '@/components/notice';
import { Stat } from '@/components/stat';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, spacing } from '@/theme';
import { ask } from '@/utils/ask';
import { clock } from '@/utils/format';
import { day, ordinal } from '@/utils/when';

const OUT = { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' } as const;

export function Me() {
  const { data: me, error, refetch } = useQuery({ queryKey: ['me'], queryFn: () => api<Profile>('/me/view', { body: {} }) });
  const { busy, problem, act } = useAct();
  if (!me) return <Waiting problem={error?.message} onRetry={refetch} />;
  const out = () => ask('Sign out of this phone?', 'Sign out', act(signOut), { body: 'Your races stay on your account, and your runs stay on this phone. You’ll need a code to get back in, so copy one first or stay signed in on the website.', danger: true });
  const gone = () => ask('Delete your account?', 'Delete my account', act(deleteAccount), { body: 'This removes your name, email and profile everywhere, on the website too. Runs saved on this phone stay until you delete them. You can’t undo this.', danger: true });
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ backgroundColor: colors.ground }} contentContainerStyle={styles.page}>
      <Problem words={error && `${error.message} This is what we last saw.`} />
      <View style={{ gap: spacing.xs }}>
        <Words as="huge" accessibilityRole="header">{me.name}</Words>
        <Words selectable style={{ color: colors.soft }}>{[me.email, me.phone].filter(Boolean).join(' · ')}</Words>
      </View>
      <View style={styles.stats}>
        <Stat label="Races" value={String(me.totals.races)} />
        <Stat label="Wins" value={String(me.totals.wins)} />
        {me.bests.map((b) => <Stat key={b.label} label={`Best ${b.label}`} value={clock(b.ms)} />)}
      </View>
      {me.mail && !me.confirmed && <ConfirmEmail email={me.email} />}
      {me.races.length > 0 && (
        <View>
          <Words as="title" accessibilityRole="header">Your races</Words>
          {me.races.slice(0, 5).map((r) => <Line key={r.code} title={r.name} note={`${day(r.at)} · ${ordinal(r.place)} of ${r.of} · ${clock(r.ms)}`} onPress={() => router.push(`/r/${r.code}`)} />)}
        </View>
      )}
      <View>
        <Words as="title" accessibilityRole="header">Your account</Words>
        <Line title="Change your details" icon={{ ios: 'pencil', android: 'edit', web: 'edit' }} onPress={() => router.push('/edit-me')} />
        <Emails me={me} />
        <CopyCode />
        <Line title="Sign out" end={null} icon={OUT} disabled={busy} onPress={out} />
        <Line title="Delete my account" end={null} icon={{ ios: 'trash', android: 'delete', web: 'delete' }} danger disabled={busy} onPress={gone} />
        <Problem words={problem} />
      </View>
      <View>
        <Line title="Terms" onPress={() => Linking.openURL(`${SITE}/terms`)} />
        <Line title="Privacy" onPress={() => Linking.openURL(`${SITE}/privacy`)} />
      </View>
    </ScrollView>
  );
}

/** Gets you into the website, or another phone, as the same person. */
function CopyCode() {
  const [copied, setCopied] = useState(false);
  const { busy, problem, act } = useAct();
  const copy = act(async () => {
    const { token } = await api<{ token: string }>('/me/move', { body: {} });
    await Clipboard.setStringAsync(`${SITE}/me#move=${token}`);
    setCopied(true);
  });
  return (
    <View>
      <Line title={copied ? 'Copied' : 'Copy my sign-in code'} note={copied ? 'Open it on the website, or paste it under “I already have an account” in the app. It works once, for 10 minutes. Don’t share it.' : 'To use the website or another phone as you.'} icon={{ ios: 'key', android: 'key', web: 'key' }} end={null} disabled={busy} onPress={copy} />
      <Problem words={problem} />
    </View>
  );
}

function Emails({ me }: { me: Profile }) {
  const { busy, problem, act } = useAct();
  const set = (news: boolean) => act(async () => queries.setQueryData(['me'], await api<Profile>('/me/edit', { body: { news } })))();
  return (
    <>
      <Check title="Email me race news and tips" on={me.news} disabled={busy} onChange={set} />
      <Problem words={problem} />
    </>
  );
}

function ConfirmEmail({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const { busy, problem, act } = useAct();
  return (
    <View style={{ gap: spacing.md }}>
      <Words as="title">Confirm your email</Words>
      <Words style={{ color: colors.soft }}>It’s how you get back in if you lose this phone.</Words>
      {sent && <Field label={`The code we sent to ${email}`} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={12} />}
      <Problem words={problem} />
      {sent ? (
        <Button title="Confirm" disabled={busy || !code.trim()} onPress={act(async () => { await api('/me/confirm', { body: { code } }); await queries.invalidateQueries({ queryKey: ['me'] }); })} />
      ) : (
        <Button title="Email me a code" look="secondary" disabled={busy} onPress={act(async () => { await api('/me/sendcode', { body: {} }); setSent(true); })} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.lg },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
