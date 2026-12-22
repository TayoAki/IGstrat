import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { type Choice, emailCode, enterEmailedCode, enterPhoneCode } from '@/api/account';
import { api } from '@/api/client';
import { usePerson } from '@/api/session';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { Line } from '@/components/line';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, spacing } from '@/theme';

import { useNext } from './welcome';

/** There's no password. A code from somewhere you're signed in, or one sent to your email, gets you in. */
export function SignIn() {
  const next = useNext();
  const signedIn = usePerson() != null;
  const { data } = useQuery({ queryKey: ['app'], queryFn: () => api<{ mail: boolean }>('/app') });
  if (signedIn) return <Redirect href={next} />;
  return (
    <Form>
      <PhoneCode />
      {data?.mail && <EmailCode />}
    </Form>
  );
}

function PhoneCode() {
  const [code, setCode] = useState('');
  const { busy, problem, act } = useAct();
  return (
    <View style={{ gap: spacing.md }}>
      <Words as="title" accessibilityRole="header">Use a code</Words>
      <Words style={{ color: colors.soft }}>In the app, open You and tap “Copy my sign-in code”. On the website, open You, tap “Add another phone”, then copy the link. It works once, for 10 minutes.</Words>
      <Field label="Sign-in code" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={200} onSubmitEditing={act(() => enterPhoneCode(code))} />
      <Problem words={problem} />
      <Button title="Sign in" disabled={busy || !code.trim()} onPress={act(() => enterPhoneCode(code))} />
    </View>
  );
}

function EmailCode() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const { busy, problem, act } = useAct();
  const enter = (pick?: string) => act(async () => setChoices(await enterEmailedCode(sentTo!, code, pick)));
  if (choices)
    return (
      <View style={{ gap: spacing.sm }}>
        <Words as="title">Which one is you?</Words>
        {choices.map((c) => <Line key={c.code} title={c.name} note={`Since ${new Date(c.since).toLocaleDateString()}, ${c.things} races, clubs and groups`} disabled={busy} onPress={enter(c.code)} />)}
        <Problem words={problem} />
      </View>
    );
  return (
    <View style={{ gap: spacing.md }}>
      <Words as="title" accessibilityRole="header">Or get a code by email</Words>
      {sentTo ? (
        <>
          <Words style={{ color: colors.soft }}>If {sentTo} has an account, a code is on its way. Look in spam too.</Words>
          <Field label="Code from the email" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={12} />
          <Problem words={problem} />
          <Button title="Sign in" disabled={busy || !code.trim()} onPress={enter()} />
          <Button title="Use another email" look="secondary" onPress={() => setSentTo(null)} />
        </>
      ) : (
        <>
          <Field label="Your email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" maxLength={254} />
          <Problem words={problem} />
          <Button title="Email me a code" look="secondary" disabled={busy || !email.trim()} onPress={act(async () => { await emailCode(email.trim()); setSentTo(email.trim()); })} />
        </>
      )}
    </View>
  );
}
