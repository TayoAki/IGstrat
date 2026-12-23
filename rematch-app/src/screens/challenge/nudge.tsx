import { router } from 'expo-router';
import { useState } from 'react';

import { person } from '@/api/session';
import { Form } from '@/components/form';
import { Line } from '@/components/line';
import { Problem, Waiting } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { NUDGES } from '@site/plans';

import { act, useChallenge } from './use-challenge';

/** For friends who get messages from the website. */
export function Nudge({ code, to }: { code: string; to: number }) {
  const { data: group, error, refetch } = useChallenge(code);
  const { busy, problem, act: run } = useAct();
  const [quiet, setQuiet] = useState(false);
  const friend = group?.members.find((m) => m.id === to);
  if (!group || !friend) return <Waiting problem={group ? 'They’re no longer in this group.' : error?.message} onRetry={refetch} />;
  const mine = group.members.find((m) => m.id === group.me?.id)?.name ?? person()?.name;
  const send = (line: string) => run(async () => {
    const { sent } = await act<{ sent: boolean }>(code, 'nudge', { to, line });
    if (sent) router.back();
    else setQuiet(true);
  });
  return (
    <Form>
      <Words as="title" accessibilityRole="header">Nudge {friend.name}</Words>
      <Words>It pops up on their phone. One a day each, so make it count.</Words>
      {NUDGES.map(([line, label, words]) => <Line key={line} title={label} note={`“${mine} ${words}”`} end={null} disabled={busy} onPress={send(line)} />)}
      <Problem words={quiet ? `${friend.name} has nudges off. Message them instead.` : problem} />
    </Form>
  );
}
