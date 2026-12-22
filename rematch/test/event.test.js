import test from 'node:test';
import assert from 'node:assert/strict';
import { nextSlot } from '../clubs.js';
import { setup } from './helpers.js';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const at = (d, h = 0, m = 0) => Date.UTC(2027, 0, d, h, m); // 9 January 2027 is a Saturday
const plan = { kind: 'run', name: 'Park 5K', hostName: 'Ana', starts: at(16, 10), tz: 'UTC', place: '12 Elm St', details: 'Easy pace', cover: 'run', tone: 'mint' };
const field = { ...plan, kind: 'field', name: 'Field day', teams: 3, games: [{ name: 'Sack race', how: 'Hop' }, { name: 'Tug of war' }] };
const club = { name: 'River RC', hostName: 'Ana', weekday: 6, time: '08:00', place: 'Cafe', distance: '5 km', about: 'All welcome', groups: ['Easy', 'Fast'], tz: 'UTC' };
const host = (x) => ({ 'x-host-key': x.hostKey }), as = (m) => ({ 'x-member': `${m.id}.${m.key}` });

test('invite: RSVP, plus-ones, limit, claiming a name, hidden address', async (t) => {
  const { call } = await setup(t), e = await call('/events', { ...plan, cap: 3, hide: true }), url = `/events/${e.code}`;
  assert.equal(e.status, 201);
  assert.equal((await call(url)).place, '');
  assert.equal((await call(url)).hidden, true);
  const ben = (await call(`${url}/rsvp`, { name: 'Ben', rsvp: 'yes', plus: 1 })).made;
  let v = await call(url, null, as(ben));
  assert.deepEqual([v.place, v.going, v.me.plus], ['12 Elm St', 3, 1]);
  assert.equal((await call(`${url}/rsvp`, { ...ben, rsvp: 'yes', plus: 1, pace: 'Walk' })).view.me ?? (await call(url, null, as(ben))).me.pace, 'Walk');
  assert.equal((await call(`${url}/rsvp`, { name: 'Cy', rsvp: 'yes' })).status, 409);
  const cy = (await call(`${url}/rsvp`, { name: 'Cy', rsvp: 'maybe' })).made;
  assert.equal((await call(`${url}/rsvp`, { ...ben, rsvp: 'no' })).status, 200);
  assert.equal((await call(url, null, as(ben))).place, '');
  assert.equal((await call(`${url}/rsvp`, { ...cy, rsvp: 'yes' })).view.going, 2);
  assert.equal((await call(`${url}/rsvp`, { name: 'cy', rsvp: 'no' })).status, 409);
  assert.equal((await call(`${url}/rsvp`, { name: 'cy', rsvp: 'no', claim: true })).view.guests.find((g) => g.name === 'Cy').rsvp, 'no');
  for (const plus of [-1, 6, 1.5]) assert.equal((await call(`${url}/rsvp`, { ...ben, rsvp: 'yes', plus })).status, 400);
});

test('invite: only the host controls it, and people only touch their own things', async (t) => {
  const { call } = await setup(t), e = await call('/events', plan), url = `/events/${e.code}`;
  const ben = (await call(`${url}/rsvp`, { name: 'Ben', rsvp: 'yes' })).made, cy = (await call(`${url}/rsvp`, { name: 'Cy', rsvp: 'yes' })).made;
  for (const v of ['update', 'edit', 'cancel', 'race', 'delete', 'teams', 'games', 'result', 'move']) assert.equal((await call(`${url}/${v}`, { ...ben, ...plan, body: 'x' }, as(ben))).status, 403, v);
  assert.equal((await call(`${url}/rsvp`, { id: cy.id, key: ben.key, rsvp: 'no' })).status, 403);
  await call(`${url}/comment`, { ...cy, body: 'hi' });
  const post = (await call(url)).posts[0];
  assert.equal((await call(`${url}/unpost`, { ...ben, post: post.id })).status, 403);
  assert.equal((await call(`${url}/remove`, { guest: cy.id, key: ben.key })).status, 403);
  assert.equal((await call(`${url}/unpost`, { ...cy, post: post.id })).view.posts.length, 0);
  assert.equal((await call(`${url}/remove`, { guest: e.me.id }, host(e))).status, 409);
  assert.equal((await call(`${url}/remove`, cy)).view.guests.length, 2);
  assert.ok(!JSON.stringify(await call(url)).includes(ben.key));
});

test('invite: messages, reminders, plan changes and cancelling', async (t) => {
  const { call, inbox, at: clock, add, time } = await setup(t), e = await call('/events', { ...plan, hide: true }), url = `/events/${e.code}`;
  await call(`${url}/subscribe`, { ...e.me, sub: add('ana') });
  const ben = (await call(`${url}/rsvp`, { name: 'Ben', rsvp: 'yes' })).made;
  assert.deepEqual(inbox.splice(0).map((m) => [m.to, m.title]), [['ana', 'Ben is coming']]);
  await call(`${url}/subscribe`, { ...ben, sub: add('ben'), hello: true });
  assert.equal(inbox.splice(0)[0].title, 'Coach Rewind here!');
  await call(`${url}/subscribe`, { ...ben, sub: add('ben'), hello: true }); inbox.splice(0);
  await call(`${url}/update`, { body: 'Bring water' }, host(e));
  assert.deepEqual(inbox.splice(0).map((m) => [m.to, m.body]), [['ana', 'Bring water'], ['ben', 'Bring water']]);
  assert.deepEqual(await clock(at(15, 12)), []);
  assert.equal((await clock(at(15, 18, 5))).length, 2);
  assert.deepEqual(await clock(at(15, 18, 6)), []);
  assert.equal((await clock(at(16, 9, 5)))[0].title, 'Park 5K starts soon');
  time.now = at(10);
  const v = (await call(`${url}/edit`, { ...plan, hide: true, place: 'Secret barn', starts: at(17, 10) }, host(e))).view;
  assert.ok(!v.posts[0].body.includes('barn'));
  assert.equal(inbox.splice(0).length, 2);
  assert.equal((await clock(at(16, 18, 1))).length, 2); // reminds again for the new day
  await call(`${url}/rsvp`, { ...ben, rsvp: 'no' });
  await call(`${url}/cancel`, {}, host(e));
  assert.deepEqual(inbox.splice(0).map((m) => m.to), ['ana']);
  assert.deepEqual(await clock(at(17, 9, 30)), []);
  assert.equal((await call(`${url}/rsvp`, { ...ben, rsvp: 'yes' })).status, 409);
});

test('field day: even teams, results, points, undo', async (t) => {
  const { call } = await setup(t), e = await call('/events', field), url = `/events/${e.code}`;
  for (const [name, plus] of [['B', 3], ['C', 0], ['D', 1], ['E', 0], ['F', 0]]) await call(`${url}/rsvp`, { name, rsvp: 'yes', plus });
  await call(`${url}/rsvp`, { name: 'Maybe', rsvp: 'maybe' });
  let v = (await call(`${url}/teams`, {}, host(e))).view;
  const size = (i) => v.guests.reduce((n, g) => n + (g.team === i ? 1 + g.plus : 0), 0);
  assert.deepEqual([0, 1, 2].map(size).sort(), [3, 3, 4]);
  v = (await call(`${url}/rsvp`, { name: 'Late', rsvp: 'yes' })).view;
  assert.ok(v.guests.find((g) => g.name === 'Late').team != null);
  assert.equal(v.guests.find((g) => g.name === 'Maybe').team, null);
  const result = (game, order) => call(`${url}/result`, { game, order }, host(e));
  for (const bad of [[0, 1], [0, 0, 1], [0, 1, 3], 'x']) assert.equal((await result(0, bad)).status, 400);
  assert.equal((await result(9, [0, 1, 2])).status, 400);
  assert.equal((await result('constructor', [0, 1, 2])).status, 400);
  v = (await result(0, [2, 0, 1])).view;
  assert.deepEqual([v.teams.map((x) => x.points), v.status], [[2, 1, 3], 'running']);
  assert.equal((await call(`${url}/games`, { games: field.games }, host(e))).status, 409);
  assert.equal((await result(1, [0, 1, 2])).view.status, 'done');
  v = (await result(1, null)).view;
  assert.deepEqual([v.teams.map((x) => x.points), v.status], [[2, 1, 3], 'running']);
});

test('invite turns into a race with the guest list on the start line', async (t) => {
  const { call } = await setup(t), e = await call('/events', { ...plan, kind: 'fitness', legs: ['Run 1 km', 'Row 500 m'] }), url = `/events/${e.code}`;
  await call(`${url}/rsvp`, { name: 'Ben', rsvp: 'yes' });
  await call(`${url}/rsvp`, { name: 'Cy', rsvp: 'maybe' });
  const r = (await call(`${url}/race`, { device: 'd1' }, host(e))).made, race = await call(`/races/${r.code}`, null, host(r));
  assert.deepEqual([race.host, race.legs.length, race.entries.map((x) => x.name)], [true, 2, ['Ana', 'Ben']]);
  assert.equal((await call(`${url}/race`, { device: 'd1' }, host(e))).made.code, r.code);
  assert.equal((await call(`/races/${r.code}/join`, { name: 'Ben', device: 'd2' })).status, 200);
  assert.equal((await call(url)).race.status, 'open');
});

test('calendar file and link previews', async (t) => {
  const { call, server } = await setup(t), e = await call('/events', { ...plan, name: 'Run, <b>fun</b>; go', details: `${'é'.repeat(200)}\nTwo`, hide: true });
  const get = async (p) => (await fetch(`http://localhost:${server.address().port}${p}`)).text(), ics = await get(`/e/${e.code}/event.ics`), page = await get(`/e/${e.code}`);
  assert.match(ics, /DTSTART:20270116T100000Z\r\n/);
  assert.match(ics, /SUMMARY:Run\\, <b>fun<\/b>\\; go\r\n/);
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  assert.ok(!ics.includes('Elm') && !page.includes('Elm') && !page.includes('<b>fun'));
  assert.match(page, /og:image" content="https:\/\/example.com\/img\/og-run.jpg"/);
});

test('weekly slot keeps its local time when the clocks change', () => {
  // US clocks go forward on Sunday 14 March 2027.
  assert.equal(new Date(nextSlot('America/New_York', 6, '08:00', Date.UTC(2027, 2, 8))).toISOString(), '2027-03-13T13:00:00.000Z');
  assert.equal(new Date(nextSlot('America/New_York', 6, '08:00', Date.UTC(2027, 2, 15))).toISOString(), '2027-03-20T12:00:00.000Z');
  assert.equal(new Date(nextSlot('America/New_York', 0, '08:00', Date.UTC(2027, 2, 13, 14))).toISOString(), '2027-03-14T12:00:00.000Z');
  assert.equal(new Date(nextSlot('Pacific/Auckland', 1, '06:00', at(9, 9))).toISOString(), '2027-01-10T17:00:00.000Z');
  assert.equal(nextSlot('UTC', 6, '08:00', at(9, 8)), at(16, 8));
});

test('club: weekly runs, check-ins, badges, skipping and moving', async (t) => {
  const { call, time } = await setup(t), c = await call('/clubs', club), url = `/clubs/${c.code}`;
  const ben = (await call(`${url}/join`, { name: 'Ben', pace: 'Fast' })).made;
  let v = await call(url, null, as(ben));
  assert.deepEqual([v.run.starts, v.run.count, v.me.rsvp], [at(16, 8), 1, null]);
  const r = (await call(`${url}/rsvp`, { ...ben, rsvp: 'yes', pace: 'Fast' })).made;
  const here = (key = ben.key) => call(`/events/${r.event}/here`, { id: r.guest, key });
  assert.equal((await here()).status, 409); // too early
  time.now = at(16, 8, 30);
  assert.equal((await here('nope')).status, 403);
  assert.equal((await here()).status, 200);
  v = await call(url, null, as(ben));
  assert.deepEqual([v.run.code, v.me.runs, v.members.find((m) => m.name === 'Ben').badges, v.me.next], [r.event, 1, [1], 5]);
  time.now = at(16, 15);
  v = await call(url);
  assert.deepEqual([v.run.starts, v.run.count, v.past.map((p) => p.here)], [at(23, 8), 0, [1]]);
  v = (await call(`${url}/skip`, {}, host(c))).view;
  assert.deepEqual([v.run.starts, v.off], [at(30, 8), [at(23, 8)]]);
  v = (await call(`${url}/edit`, { ...club, weekday: 0, time: '09:00' }, host(c))).view;
  assert.equal(new Date(v.run.starts).getUTCDay(), 0);
  assert.equal((await call(`${url}/remove`, { ...ben })).view.members.length, 1);
});

test('club: messages reach the right people, and ask those who have not answered', async (t) => {
  const { call, inbox, at: clock, add, time } = await setup(t), c = await call('/clubs', club), url = `/clubs/${c.code}`, m = {};
  for (const n of ['Ben', 'Cy', 'Di']) { m[n] = (await call(`${url}/join`, { name: n })).made; if (n !== 'Di') await call(`${url}/subscribe`, { ...m[n], sub: add(n) }); }
  await call(`${url}/rsvp`, { ...m.Ben, rsvp: 'yes' });
  const send = async (group) => { const r = (await call(`${url}/update`, { body: 'Hey', group }, host(c))).made; return [r.people, r.phones, inbox.splice(0).map((x) => x.to)]; };
  assert.deepEqual(await send('all'), [4, 2, ['Ben', 'Cy']]);
  assert.deepEqual(await send('going'), [2, 1, ['Ben']]);
  assert.deepEqual(await send('quiet'), [2, 1, ['Cy']]);
  assert.deepEqual(await send('away'), [0, 0, []]);
  assert.equal((await call(`${url}/update`, { body: 'x', group: 'toString' }, host(c))).status, 400);
  assert.equal((await call(url)).posts.length, 1); // only the one for everyone
  assert.deepEqual((await clock(at(15, 18, 1))).map((x) => [x.to, x.title]).sort(), [['Ben', 'River RC is tomorrow'], ['Cy', 'River RC tomorrow. You in?']]);
  assert.deepEqual(await clock(at(15, 18, 2)), []);
  time.now = at(9) + 30 * DAY;
  assert.deepEqual((await send('away')).slice(0, 2), [4, 2]);
});

test('club: co-leaders and awards', async (t) => {
  const { call, inbox, add } = await setup(t), c = await call('/clubs', club), url = `/clubs/${c.code}`;
  const ben = (await call(`${url}/join`, { name: 'Ben' })).made, cy = (await call(`${url}/join`, { name: 'Cy' })).made;
  await call(`${url}/subscribe`, { ...cy, sub: add('cy') });
  const award = { member: cy.id, title: 'First 5K', emblem: 'medal', note: 'You did it' };
  for (const v of ['award', 'lead', 'update', 'skip', 'edit', 'unaward', 'unpost', 'delete']) assert.equal((await call(`${url}/${v}`, { ...club, ...award, body: 'x' }, as(ben))).status, 403, v);
  assert.equal((await call(`${url}/remove`, { member: cy.id, ...ben }, as(ben))).status, 403);
  assert.ok(!('phone' in (await call(url, null, as(ben))).members[0]));
  await call(`${url}/lead`, { member: ben.id }, host(c));
  assert.equal((await call(url, null, as(ben))).host, true);
  let v = (await call(`${url}/award`, award, as(ben))).view;
  assert.deepEqual([v.awards[0].title, v.awards[0].member, inbox.splice(0)[0].title], ['First 5K', cy.id, 'You won: First 5K']);
  assert.equal((await call(`${url}/award`, { ...award, emblem: 'x' }, as(ben))).status, 400);
  assert.equal((await call(`${url}/skip`, {}, as(ben))).status, 200);
  assert.equal((await call(`${url}/delete`, {}, as(ben))).status, 403);
  assert.equal((await call(`${url}/lead`, { member: c.me.id, on: false }, as(ben))).status, 409);
  assert.equal((await call(`${url}/remove`, { member: c.me.id }, as(ben))).status, 409);
  v = (await call(`${url}/unaward`, { award: v.awards[0].id }, as(ben))).view;
  assert.equal(v.awards.length, 0);
  await call(`${url}/lead`, { member: ben.id, on: false }, host(c));
  assert.equal((await call(url, null, as(ben))).host, false);
  assert.equal((await call(`${url}/delete`, {}, host(c))).status, 200);
  assert.equal((await call(url)).status, 404);
});
