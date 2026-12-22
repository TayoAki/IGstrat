import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { Rsvp } from '@/api/types';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { Problem, Waiting } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';

import { say } from './my-answer';
import { useInvite } from './use-invite';

const back = (code: string) => (router.canGoBack() ? router.back() : router.replace(`/e/${code}`));

/** Finishes an answer started before signing in, and asks public racers for the extra things a public race needs. */
export function RsvpSheet({ code }: { code: string }) {
  const { answer } = useLocalSearchParams<{ answer?: Rsvp }>();
  const { data: e, error, refetch } = useInvite(code);
  if (!e) return <Waiting problem={error?.message} onRetry={refetch} />;
  const rsvp = answer ?? 'yes';
  return rsvp === 'yes' && e.public && !e.me?.sos && !e.host ? <Risk code={code} plus={e.me?.plus} pace={e.me?.pace} /> : <Send code={code} rsvp={rsvp} plus={e.me?.plus} pace={e.me?.pace} />;
}

type Rest = { code: string; plus?: number; pace?: string | null };

function Send({ code, rsvp, plus, pace }: Rest & { rsvp: Rsvp }) {
  const { problem, act } = useAct();
  const send = act(async () => {
    await say(code, { rsvp, plus, pace });
    back(code);
  });
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    send();
  });
  return <Waiting problem={problem} onRetry={send} />;
}

function Risk({ code, plus, pace }: Rest) {
  const [sosName, setSosName] = useState('');
  const [sosPhone, setSosPhone] = useState('');
  const [risk, setRisk] = useState(false);
  const { busy, problem, setProblem, act } = useAct();
  const join = () => {
    if (!sosName.trim() || !sosPhone.trim()) return setProblem('Add someone we can call if you’re hurt.');
    if (!risk) return setProblem('Turn on “I know the risks” to join.');
    act(async () => {
      await say(code, { rsvp: 'yes', plus, pace, risk: true, sosName, sosPhone });
      back(code);
    })();
  };
  return (
    <Form>
      <Words>This one is public, so the host needs a little more from you.</Words>
      <Field label="Emergency contact" value={sosName} onChangeText={setSosName} maxLength={40} autoComplete="off" hint="Only the host sees this." />
      <Field label="Their phone number" value={sosPhone} onChangeText={setSosPhone} maxLength={20} keyboardType="phone-pad" autoComplete="off" />
      <Check title="I know the risks" note="Running and racing can cause injury or worse. I’m well enough to take part, I’ll follow the host’s instructions, and I’m joining by choice." on={risk} onChange={setRisk} />
      <Problem words={problem} />
      <Button title="Count me in" disabled={busy} onPress={join} />
    </Form>
  );
}
