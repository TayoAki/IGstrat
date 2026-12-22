import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { newName } from '@/api/account';
import { api } from '@/api/client';
import { queries } from '@/api/queries';
import type { Me } from '@/api/types';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { Problem, Waiting } from '@/components/notice';
import { useAct } from '@/hooks/use-act';

export function EditMe() {
  const { data: me, error, refetch } = useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me/view', { body: {} }) });
  return me ? <Edit me={me} /> : <Waiting problem={error?.message} onRetry={refetch} />;
}

function Edit({ me }: { me: Me }) {
  const [name, setName] = useState(me.name);
  const [email, setEmail] = useState(me.email);
  const [phone, setPhone] = useState(me.phone);
  const { busy, problem, act } = useAct();
  const save = act(async () => {
    const next = await api<Me>('/me/edit', { body: { name, email: email.trim(), phone } });
    queries.setQueryData(['me'], next);
    newName(next.name);
    router.back();
  });
  return (
    <Form>
      <Field label="Your name" value={name} onChangeText={setName} maxLength={30} autoComplete="name" textContentType="name" hint="Races and invites you already joined keep your old name." />
      <Field label="Email" value={email} onChangeText={setEmail} maxLength={254} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} maxLength={20} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Problem words={problem} />
      <Button title="Save" disabled={busy} onPress={save} />
    </Form>
  );
}
