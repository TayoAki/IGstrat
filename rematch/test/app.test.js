import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const START = Date.UTC(2027, 0, 16, 9), plan = { kind: 'run', name: 'Park 5K', starts: START, tz: 'America/Chicago', hostName: 'Ana', place: 'Main gate', hide: true, details: '5 km', cover: 'run' };
const join = async (call, name) => { const { me } = await call('/me/create', { name, email: `${name}@example.com`, tz: 'UTC' }); return { 'x-person': `${me.id}.${me.key}` }; };

test('an invite shows the plan, but not who or where, until you answer', async (t) => {
  const { call } = await setup(t), made = await call('/events', plan), p = `/events/${made.code}`, bo = await join(call, 'Bo');
  await call(`${p}/comment`, { id: made.me.id, key: made.me.key, body: 'See you there' });
  const out = await call(p, null, bo);
  assert.deepEqual([out.name, out.by, out.going, out.inside, out.place, out.posts.length, out.guests.map((g) => g.name)], ['Park 5K', 'Ana', 1, false, '', 0, ['Ana']]);
  // No account, no answer.
  assert.equal((await call(`${p}/rsvp`, { name: 'Cy', rsvp: 'yes' }, { 'x-person': '' })).status, 401);
  const { made: me } = await call(`${p}/rsvp`, { name: 'Bo', rsvp: 'yes' }, bo), key = { ...bo, 'x-member': `${me.id}.${me.key}` }, inside = await call(p, null, key);
  assert.deepEqual([inside.inside, inside.place, inside.posts.length, inside.guests.length], [true, 'Main gate', 1, 2]);
  await call(`${p}/rsvp`, { id: me.id, key: me.key, rsvp: 'no' }, bo);
  assert.equal((await call(p, null, key)).inside, false);
});

test('home lists your invites and races once each, and nobody else’s', async (t) => {
  const { call } = await setup(t), ana = await join(call, 'Ana'), bo = await join(call, 'Bo'), made = await call('/events', plan, ana), p = `/events/${made.code}`;
  await call(`${p}/rsvp`, { name: 'Bo', rsvp: 'maybe' }, bo);
  await call(`${p}/race`, { device: 'd' }, { ...ana, 'x-host-key': made.hostKey });
  const alone = await call('/races', { name: 'Mile', type: 'track', hostName: 'Bo', device: 'b' }, bo);
  const a = await call('/me/home', {}, ana), b = await call('/me/home', {}, bo);
  assert.deepEqual([a.invites.length, a.races.length, a.invites[0].host, a.invites[0].rsvp, a.invites[0].going], [1, 0, true, 'yes', 1]);
  assert.deepEqual([b.invites[0].host, b.invites[0].rsvp, b.races.map((r) => [r.code, r.host, r.racers])], [false, 'maybe', [[alone.code, true, 1]]]);
  assert.equal((await call('/me/home', {}, { 'x-person': '' })).status, 401);
  assert.equal((await call('/app')).mail, false);
});

test('home lists your challenges and where you are today', async (t) => {
  const { call } = await setup(t), ana = await join(call, 'Ana'), bo = await join(call, 'Bo');
  const made = await call('/streaks', { name: 'Us', hostName: 'Ana', days: 75, start: '2027-01-09', tasks: ['Read', 'Walk'], rule: 'restart', tz: 'UTC' }, ana);
  const { made: b } = await call(`/streaks/${made.code}/join`, { name: 'Bo', tz: 'UTC' }, bo);
  await call(`/streaks/${made.code}/tick`, { ...b, day: '2027-01-09', task: 0, on: true }, bo);
  const [mine] = (await call('/me/home', {}, bo)).streaks;
  assert.deepEqual([mine.code, mine.days, mine.tasks, mine.host, mine.people, mine.me.day, mine.me.left, mine.me.done, mine.me.remind], [made.code, 75, 2, false, 2, 1, 1, false, '18:00']);
  await call(`/streaks/${made.code}/tick`, { ...b, day: '2027-01-09', task: 1, on: true }, bo);
  assert.deepEqual((({ done, streak }) => [done, streak])((await call('/me/home', {}, bo)).streaks[0].me), [true, 1]);
  assert.equal((await call('/me/home', {}, ana)).streaks[0].host, true);
  await call(`/streaks/${made.code}/remove`, { id: made.member.id, key: made.member.key }, { ...ana, 'x-host-key': made.hostKey });
  assert.equal((await call('/me/home', {}, ana)).streaks[0].me, null);
  await call(`/streaks/${made.code}/delete`, {}, { ...ana, 'x-host-key': made.hostKey });
  assert.deepEqual((await call('/me/home', {}, bo)).streaks, []);
});

test('nudges reach the app until its owner signs out, switches off or deletes it', async (t) => {
  const { call, apps, receipts, gone, time, at, inbox } = await setup(t), ana = await join(call, 'Ana'), bo = await join(call, 'Bo'), token = (n) => `ExponentPushToken[${n.padEnd(22, 'x')}]`;
  const made = await call('/streaks', { name: 'Us', hostName: 'Ana', days: 75, start: '2027-01-09', tasks: ['Read', 'Walk'], rule: 'restart', tz: 'UTC' }, ana), p = `/streaks/${made.code}`;
  const { made: b } = await call(`${p}/join`, { name: 'Bo', tz: 'UTC' }, bo), DAY = 86_400_000;
  const nudge = async () => (await call(`${p}/nudge`, { ...made.member, to: b.id, line: 'wave' }, ana));
  const reach = async () => (await call(p, null, ana)).members.find((m) => m.name === 'Bo').reachable;
  assert.equal((await call('/me/phone', { token: 'https://evil.example' }, bo)).status, 400);
  assert.equal((await call('/me/phone', { token: token('a') }, { 'x-person': '' })).status, 401);
  assert.equal(await reach(), false);
  assert.equal((await nudge()).made.sent, false);
  await call('/me/phone', { token: token('a') }, bo); await call('/me/phone', { token: token('b') }, bo);
  assert.equal(await reach(), true);
  assert.equal((await nudge()).made.sent, true);
  assert.deepEqual(apps.map((m) => [m.to, m.data.code, m.channelId]), [[token('b'), made.code, 'challenges']], 'one address per sign-in');
  assert.match(apps[0].title + apps[0].body, /Ana/);
  assert.equal((await nudge()).status, 409);

  // Reminders are the phone's own job.
  apps.length = 0;
  assert.deepEqual(await at(Date.UTC(2027, 0, 9, 18)), []);
  assert.equal(apps.length, 0);

  // Google says later that the app is gone.
  receipts.t1 = { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } };
  await at(time.now + 60_000);
  assert.equal(await reach(), false);

  // The next day: gone right away.
  time.now += DAY - 8 * 3_600_000;
  await call('/me/phone', { token: token('c') }, bo); gone.add(token('c'));
  await nudge();
  assert.equal(await reach(), false);

  // Someone else signs in on the same phone, so it's no longer Bo's.
  await call('/me/phone', { token: token('d') }, bo);
  await call('/me/phone', { token: token('d') }, ana);
  assert.equal(await reach(), false);
  await call('/me/phone', { token: token('e') }, bo);
  await call('/me/phone', { token: null }, bo);
  assert.equal(await reach(), false);
  await call('/me/phone', { token: token('e') }, bo);
  assert.equal(await reach(), true);
  await call('/me/signout', {}, bo);
  assert.equal(await reach(), false);
  assert.equal(inbox.length, 0);
});
