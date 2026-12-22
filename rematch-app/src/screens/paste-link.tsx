import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { spacing } from '@/theme';
import { readLink } from '@/utils/links';

/** Links open the website for now, so this is how one opens here. */
export function PasteLink() {
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const open = () => {
    const path = readLink(words);
    if (!path) return setProblem('That doesn’t look like a Rematch invite or race link.');
    setProblem(null);
    setWords('');
    router.push(path);
  };
  return (
    <View style={{ gap: spacing.md, paddingTop: spacing.lg }}>
      <Field label="Got a link?" placeholder="Paste it here" value={words} onChangeText={setWords} onSubmitEditing={open} problem={problem} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={300} returnKeyType="go" />
      {!!words.trim() && <Button title="Open it" look="secondary" onPress={open} />}
    </View>
  );
}
