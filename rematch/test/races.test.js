import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, teamScores } from '../public/races.js';
import { setup } from './helpers.js';

// Finish order as team letters, first to last.
const finish = (order) => [...order].map((s, i) => ({ squad: s === '-' ? null : s, ms: 1000 + i, bib: i }));

test('cross country: first five score, the next two push others back, the rest are left out', () => {
  let r = teamScores(finish('AAAAABBBBB'), ['A', 'B'], 5);
  assert.deepEqual(r.table.map((t) => [t.squad, t.points, t.rank]), [['A', 15, 1], ['B', 40, 2]]);
  // A's sixth and seventh push B back. A's eighth doesn't. C has no full team and a loner has no team, so neither takes a place.
  r = teamScores(finish('C-AAAAAAAABBBBB'), ['A', 'B', 'C'], 5);
  assert.deepEqual(r.table.map((t) => [t.squad, t.points]), [['A', 15], ['B', 50]]);
  assert.deepEqual(r.short, [{ squad: 'C', finished: 1 }]);
});

test('cross country: a tie goes to the better next runner', () => {
  // Two score. A: 1+4, B: 2+3. B's third runner beats A's.
  let r = teamScores(finish('ABBABA'), ['A', 'B'], 2);
  assert.deepEqual(r.table.map((t) => [t.squad, t.points, t.rank]), [['B', 5, 1], ['A', 5, 2]]);
  // Nobody has a third runner: a real tie.
  r = teamScores(finish('ABBA'), ['A', 'B'], 2);
  assert.deepEqual(r.table.map((t) => t.rank), [1, 1]);
});

test('distance is only claimed when the words are clear', () => {
  assert.equal(distance({ type: 'xc', name: 'Saturday cross country', details: '5 km on grass' }), 5);
  assert.equal(distance({ type: 'track', name: 'Track mile', details: '1 mile: four laps plus 9 meters.' }), 1.609344);
  assert.equal(distance({ type: 'tri', name: '5 km', details: '' }), null);
  assert.equal(distance({ type: 'run', name: '10K', details: '5 km' }), null);
});

test('every race type can be planned, opened and run', async (t) => {
  const { call } = await setup(t);
  for (const kind of ['run', 'xc', 'trail', 'track', 'walk', 'mud', 'tri', 'fitness', 'relay']) {
    const e = await call('/events', { kind, name: kind, hostName: 'Ana', starts: Date.UTC(2027, 0, 16), tz: 'UTC', cover: kind, legs: ['mud', 'tri', 'fitness'].includes(kind) ? ['Run 1 km', 'Bike 5 km'] : [] });
    assert.equal(e.status, 201, kind);
    const made = (await call(`/events/${e.code}/race`, { ...e.me, device: 'd' }, { 'x-host-key': e.hostKey })).made;
    assert.equal((await call(`/races/${made.code}`)).type, kind);
  }
});

test('cross country invite: teams carry over to the race and can be changed', async (t) => {
  const { call } = await setup(t), host = (x) => ({ 'x-host-key': x.hostKey });
  const plan = { kind: 'xc', name: 'Meet', hostName: 'Ana', starts: Date.UTC(2027, 0, 16), tz: 'UTC', cover: 'xc', squads: ['East', 'West', 'east', ''], score: 2 };
  const e = await call('/events', plan), url = `/events/${e.code}`;
  assert.deepEqual((await call(url)).groups, ['East', 'West']);
  assert.equal((await call('/events', { ...plan, score: 9 })).status, 400);
  await call(`${url}/rsvp`, { ...e.me, rsvp: 'yes', pace: 'East' });
  const ben = (await call(`${url}/rsvp`, { name: 'Ben', rsvp: 'yes', pace: 'West', plus: 1, names: ['Cy'] })).made;
  assert.equal((await call(`${url}/edit`, { ...plan, squads: ['East', 'North', 'West'] }, host(e))).view.groups.length, 3);
  const made = (await call(`${url}/race`, { ...e.me, device: 'd' }, host(e))).made, r = `/races/${made.code}`, squads = async () => Object.fromEntries((await call(r)).entries.map((x) => [x.name, x.squad]));
  assert.deepEqual(await squads(), { Ana: 'East', Ben: 'West', Cy: 'West' });
  await call(`${url}/rsvp`, { ...ben, rsvp: 'yes', pace: 'North', plus: 1 });
  assert.deepEqual(await squads(), { Ana: 'East', Ben: 'North', Cy: 'North' });
  const dee = (await call(`${r}/join`, { name: 'Dee', device: 'x', squad: 'West' })).made, id = (await call(r)).entries.find((x) => x.name === 'Ben').id;
  assert.equal((await squads()).Dee, 'West');
  assert.equal((await call(`${r}/squad`, { id, key: dee.key, squad: 'East' })).status, 403);
  assert.equal((await call(`${r}/squad`, { ...dee, squad: 'Nope' })).status, 400);
  assert.equal((await call(`${r}/squad`, { ...dee, squad: 'East' })).status, 200);
  assert.equal((await call(`${r}/squad`, { id, squad: null }, host(made))).status, 200);
  assert.deepEqual(await squads(), { Ana: 'East', Ben: null, Cy: 'North', Dee: 'East' });
});
