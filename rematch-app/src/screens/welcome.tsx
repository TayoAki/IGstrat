import { Image } from 'expo-image';
import { type Href, Link, Redirect, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Linking, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { optsInBySigningUp, WORDS } from '@site/consent';

import { signUp, zone } from '@/api/account';
import { SITE } from '@/api/client';
import { usePerson } from '@/api/session';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, spacing } from '@/theme';

/** Where to go once someone is in. Only ever a page in this app. */
export const useNext = (): Href => {
  const { next } = useLocalSearchParams<{ next?: string }>();
  return (next && /^\/[ers]\/[a-z0-9]{8}(\/rsvp\?answer=(yes|maybe|no))?$/.test(next) ? next : '/') as Href;
};

/** The gate. A name and an email first, then everything opens. */
export function Welcome() {
  const insets = useSafeAreaInsets();
  const next = useNext();
  const signedIn = usePerson() != null;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [news, setNews] = useState(false);
  const [tried, setTried] = useState(false);
  const emailBox = useRef<ComponentRef<typeof TextInput>>(null);
  const phoneBox = useRef<ComponentRef<typeof TextInput>>(null);
  const { busy, problem, act } = useAct();
  const auto = optsInBySigningUp(zone());

  if (signedIn) return <Redirect href={next} />;

  const noName = !name.trim() && 'Add your name.';
  const badEmail = !/^\S+@\S+\.\S{2,}$/.test(email.trim()) && (email.trim() ? 'Check your email. It should look like maya@gmail.com.' : 'Add your email.');
  const go = () => {
    setTried(true);
    if (!noName && !badEmail) act(() => signUp({ name, email: email.trim(), phone, news }))();
  };
  const invited = next !== '/';
  const challenge = next.toString().startsWith('/s/');

  return (
    <Form
      top={
        <View style={[styles.hero, { paddingTop: insets.top }]}>
          <Image source={require('@/assets/images/welcome.webp')} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
          <View style={[StyleSheet.absoluteFill, styles.shade]} />
          <Words as="huge" accessibilityRole="header">{challenge ? 'Join the challenge.' : invited ? 'Who’s coming?' : 'Race your friends.'}</Words>
          <Words>{challenge ? 'Add your name and email to see the list and who’s in.' : invited ? 'Add your name and email to answer the invite.' : 'Add your name and email to get started.'}</Words>
        </View>
      }>
      <Field label="Your name" value={name} onChangeText={setName} maxLength={30} autoComplete="name" textContentType="name" returnKeyType="next" onSubmitEditing={() => emailBox.current?.focus()} submitBehavior="submit" hint="A first name or nickname is enough. Friends you join see it." problem={tried ? noName || null : null} />
      <Field ref={emailBox} label="Email" value={email} onChangeText={setEmail} maxLength={254} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="next" onSubmitEditing={() => phoneBox.current?.focus()} submitBehavior="submit" hint="Only you and Rematch see it." problem={tried ? badEmail || null : null} />
      <Field ref={phoneBox} label="Phone (optional)" value={phone} onChangeText={setPhone} maxLength={20} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      {!auto && <Check title={WORDS.box} note="Optional. Turn it off any time." on={news} onChange={setNews} />}
      <Problem words={problem} />
      <Button title="Continue" disabled={busy} onPress={go} />
      <Button title="I already have an account" look="secondary" onPress={() => router.push({ pathname: '/sign-in', params: invited ? { next: String(next) } : {} })} />
      <Words as="small">
        {auto ? WORDS.us : WORDS.other} You must be 13 or older.{' '}
        <Words as="small" accessibilityRole="link" style={styles.link} onPress={() => Linking.openURL(`${SITE}/terms`)}>Terms</Words>
        {'  '}
        <Words as="small" accessibilityRole="link" style={styles.link} onPress={() => Linking.openURL(`${SITE}/privacy`)}>Privacy</Words>
      </Words>
      {next.toString().startsWith('/e/') && <Link href={next.toString().split('/rsvp')[0] as Href} style={styles.link}><Words style={styles.link}>Back to the invite</Words></Link>}
    </Form>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 320, justifyContent: 'flex-end', padding: spacing.md, gap: spacing.xs, overflow: 'hidden' },
  shade: { experimental_backgroundImage: `linear-gradient(to bottom, ${colors.clear} 20%, ${colors.ground} 100%)` },
  link: { color: colors.bib, textDecorationLine: 'underline' },
});
