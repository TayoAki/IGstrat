import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Invite, Post } from '@/api/types';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Icon } from '@/components/icon';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, radius, spacing } from '@/theme';
import { ask } from '@/utils/ask';

import { act } from './use-invite';

/** Messages from everyone going, and louder ones from the host. */
export function Chat({ e }: { e: Invite }) {
  const [words, setWords] = useState('');
  const { busy, problem, act: run } = useAct();
  const send = (verb: 'comment' | 'update') => run(async () => {
    await act(e.code, verb, { body: words });
    setWords(''); // only once it's sent, so a dropped signal never loses it
  });
  const off = e.status === 'cancelled';
  return (
    <View style={{ gap: spacing.md }}>
      <Words as="title" accessibilityRole="header">Chat</Words>
      {e.posts.map((p) => <Message key={p.id} e={e} p={p} onDelete={() => ask('Delete this message?', 'Delete', run(() => act(e.code, 'unpost', { post: p.id })), { danger: true })} />)}
      {!e.posts.length && <Words style={{ color: colors.soft }}>No messages yet.</Words>}
      {!off && (
        <>
          <Field label="Write a message" value={words} onChangeText={setWords} maxLength={280} multiline style={{ minHeight: 64 }} />
          <Problem words={problem} />
          {!!words.trim() && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {e.me && <Button title="Send" style={{ flexGrow: 1 }} disabled={busy} onPress={send('comment')} />}
              {e.host && <Button title="Message everyone" look={e.me ? 'secondary' : 'primary'} style={{ flexGrow: 1 }} disabled={busy} onPress={send('update')} />}
            </View>
          )}
          {e.host && !!words.trim() && <Words as="small">“Message everyone” stands out here and also notifies people who turned on messages on the website.</Words>}
        </>
      )}
    </View>
  );
}

function Message({ e, p, onDelete }: { e: Invite; p: Post; onDelete: () => void }) {
  const face = e.guests.find((g) => g.id === p.guest)?.face;
  return (
    <View style={[styles.message, p.loud && styles.loud]}>
      {!p.loud && <Avatar name={p.name ?? '?'} face={face} size={36} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Words as="small" style={p.loud && { color: colors.bib }}>{p.loud ? 'From the host' : p.name}</Words>
        <Words selectable>{p.body}</Words>
      </View>
      {(e.host || (p.guest != null && p.guest === e.me?.id)) && (
        <Pressable accessibilityRole="button" accessibilityLabel="Delete this message" hitSlop={8} onPress={onDelete} style={styles.x}>
          <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} color={colors.soft} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  message: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  loud: { padding: spacing.md, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.card },
  x: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
