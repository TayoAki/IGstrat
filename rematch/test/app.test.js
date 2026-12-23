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
