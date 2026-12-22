import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const START = Date.UTC(2027, 0, 9, 9), mail = { mail: { mailgun: 'secret', from: 'Rematch <rematch@example.com>', gap: 0 } };
const codeIn = (m) => m.subject.match(/\d{6}/)[0];

test('Mailgun: lose your phone, get a code by email, and get back in', async (t) => {
  const { call, letters } = await setup(t, START, mail);
  assert.equal((await call('/app')).mail, true);
  const { me } = await call('/me/create', { name: 'Ann', email: 'ann@example.com', tz: 'UTC' });
  letters.length = 0;
  await call('/me/recover', { email: 'ann@example.com' }, { 'x-person': '' });
  const [m] = letters;
  assert.equal(m.url, 'https://api.mailgun.net/v3/example.com/messages');
  assert.equal(m.sentWith.authorization, `Basic ${Buffer.from('api:secret').toString('base64')}`);
  assert.deepEqual([m.from, m.to, m['o:tracking']], ['Rematch <rematch@example.com>', 'ann@example.com', 'no']);
  assert.match(m.text, /10 minutes/);
  assert.match(m.html, /^<!DOCTYPE html>/);
  const back = await call('/me/recovered', { email: 'ann@example.com', code: codeIn(m) }, { 'x-person': '' });
  assert.equal(back.me.id, me.id);
  assert.equal((await call('/me/view', {}, { 'x-person': `${back.me.id}.${back.me.key}` })).confirmed, true);
});

test('Mailgun: a wrong key or web address keeps emails until it’s put right', async (t) => {
  const { call, letters, post, at } = await setup(t, START, mail);
  letters.length = 0;
  for (const [i, status] of [401, 404].entries()) {
    post.status = status;
    await call('/me/create', { name: 'Bo', email: `bo${i}@example.com`, tz: 'UTC' });
    assert.equal(letters.length, 0);
    post.status = 200;
    await at(START + (i + 1) * 3 * 60_000);
    assert.deepEqual(letters.splice(0).map((m) => m.to), [`bo${i}@example.com`]);
  }
});

test('Mailgun: messages keep their reply address and one-tap off button', async (t) => {
  const { server, letters } = await setup(t, START, mail);
  letters.length = 0;
  server.mail.send({ to: 'cy@example.com', subject: 'Moved & sorted', body: 'New time: 9 AM', button: ['Open it', 'https://example.com/e/abc'], reply: 'host@example.com', off: { person: 'abc', kind: 'alerts' } });
  await server.settled();
  assert.equal(letters[0]['h:Reply-To'], 'host@example.com');
  assert.match(letters[0]['h:List-Unsubscribe'], /^<https:\/\/example\.com\/email-off\?/);
  assert.equal(letters[0]['h:List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.equal(letters[0].subject, 'Moved & sorted');
});
