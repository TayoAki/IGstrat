import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { zone } from '@/api/account';
import { api } from '@/api/client';
import { addKeys } from '@/api/keys';
import { queries } from '@/api/queries';
import { usePerson } from '@/api/session';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Chips } from '@/components/chips';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { spacing } from '@/theme';
import { isoDay } from '@/utils/when';
import { CAREFUL, type PlanName, PLANS, RULES } from '@site/plans';

import { TaskList } from './tasks';

const plans = (Object.keys(PLANS) as PlanName[]).map((k) => [k, PLANS[k].label] as const);
const rules = Object.entries(RULES) as ['restart' | 'continue', string][];
const STARTS = [['0', 'Today'], ['1', 'Tomorrow'], ['monday', 'Next Monday']] as const;
type Start = (typeof STARTS)[number][0];

function startDay(pick: Start) {
  const d = new Date();
  d.setDate(d.getDate() + (pick === 'monday' ? (8 - d.getDay()) % 7 || 7 : Number(pick)));
  return isoDay(d);
}

/** Start a challenge. The 75-day list is ready to go, and everything in it can change. */
export function NewChallenge() {
  const me = usePerson();
  const [plan, setPlan] = useState<PlanName>('hard');
  const [name, setName] = useState(PLANS.hard.name);
  const [list, setList] = useState(PLANS.hard.tasks.join('\n'));
  const [days, setDays] = useState(String(PLANS.hard.days));
  const [rule, setRule] = useState(PLANS.hard.rule);
  const [start, setStart] = useState<Start>('0');
  const [open, setOpen] = useState(false);
  const { busy, problem, act } = useAct();
  const tasks = list.split('\n').map((t) => t.trim()).filter(Boolean);

  const pick = (k: PlanName) => {
    setPlan(k);
    setName(PLANS[k].name);
    setList(PLANS[k].tasks.join('\n'));
    setDays(String(PLANS[k].days));
    setRule(PLANS[k].rule);
    if (k === 'own') setOpen(true);
  };
  const make = act(async () => {
    const made = await api<{ code: string; hostKey: string; member: { id: number; key: string } }>('/streaks', { body: { name, hostName: me?.name, days: Number(days), start: startDay(start), tasks, rule, tz: zone() } });
    addKeys(`streak:${made.code}`, { hostKey: made.hostKey, ...made.member });
    queries.invalidateQueries({ queryKey: ['home'] });
    router.dismissTo('/');
    router.push(`/s/${made.code}`);
  });

  return (
    <Form>
      <View style={{ gap: spacing.sm }}>
        <Words as="huge" accessibilityRole="header">Do the list. Keep the streak.</Words>
        <Words>Everyone does the same list every day, and you all see who did it.</Words>
      </View>
      <Chips label="Which challenge?" options={plans} value={plan} onPick={pick} />
      <View>
        <Words as="title" accessibilityRole="header">Every day</Words>
        <TaskList tasks={tasks} />
      </View>
      <View style={{ gap: spacing.sm }}>
        <Words as="strong">Start</Words>
        <Chips label="Start" options={STARTS} value={start} onPick={setStart} />
      </View>
      <Check title="Customize" note="The list, how long, missed days and the name." on={open} onChange={setOpen} />
      {open && (
        <>
          <Field label="Daily list" value={list} onChangeText={setList} multiline maxLength={900} hint="One per line, up to 10." />
          <Field label="How many days" value={days} onChangeText={(t) => setDays(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} />
          <View style={{ gap: spacing.sm }}>
            <Words as="strong">If someone misses a day</Words>
            <Chips label="If someone misses a day" options={rules} value={rule} onPick={setRule} />
          </View>
          <Field label="Group name" value={name} onChangeText={setName} maxLength={60} />
        </>
      )}
      <Problem words={problem} />
      <Button title="Start the challenge" disabled={busy} onPress={make} />
      <Words as="small">{plan === 'hard' ? CAREFUL.hard : CAREFUL.other}</Words>
    </Form>
  );
}
