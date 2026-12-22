import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

const T0 = Date.UTC(2027, 0, 9, 9);
async function setup(t, opts = {}) {
  const time = { now: T0 };
  const server = createApp({ now: () => time.now, adminKey: 'secret', ...opts });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = `http://localhost:${server.address().port}`;
  // Every call comes from someone with an account, unless a test sends its own x-person.
  const made = await (await fetch(`http://localhost:${server.address().port}/api/me/create`, { method: 'POST', body: JSON.stringify({ name: 'Tester', email: 't@example.com', tz: 'UTC' }) })).json(), person = { 'x-person': `${made.me.id}.${made.me.key}` };
  const call = async (path, body, headers = {}) => {
    const res = await fetch(base + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { ...person, ...headers } });
    return { status: res.status, ...(await res.json()) };
  };
  const create = (extra = {}, headers) => call('/api/races', { name: 'Park 5K', type: 'run', hostName: 'Ana', device: 'dev-ana', ...extra }, headers);
  return { time, base, call, create };
}
const host = (r) => ({ 'x-host-key': r.hostKey });

test('a full race: join, start, finish, end, rematch', async (t) => {
  const { time, call, create } = await setup(t);
  const r = await create();
  assert.equal(r.status, 201);
  const p = `/api/races/${r.code}`;
  const ben = (await call(`${p}/join`, { name: 'Ben', device: 'dev-ben' })).made;
  const cat = (await call(`${p}/add`, { name: 'Cat' }, host(r))).made;
  const { race } = await call(`${p}/start`, {}, host(r));
  assert.equal(race.startAt, T0 + 10_000);
  assert.equal((await call(`${p}/finish`, { ...ben, startAt: race.startAt, at: T0 })).status, 409, 'cannot finish in the countdown');
  time.now = race.startAt + 1_500_000;
  await call(`${p}/finish`, { ...ben, startAt: race.startAt, at: time.now });
  time.now += 60_000;
  await call(`${p}/finish`, { ...r.entry, startAt: race.startAt, at: race.startAt + 1_520_000 }); // sent late, after no signal
  const end = await call(`${p}/end`, {}, host(r));
  assert.equal(end.race.status, 'done');
  assert.deepEqual(end.race.entries.map((e) => [e.name, e.ms, e.dnf]), [['Ana', 1_520_000, false], ['Ben', 1_500_000, false], ['Cat', null, true]]);
  time.now += 60_000;
  const late = await call(`${p}/finish`, { id: cat.id, startAt: race.startAt, at: race.startAt + 1_600_000 }, host(r));
  assert.equal(late.race.entries[2].ms, 1_600_000);
  const again = await create({ parent: r.code }, host(r));
  assert.equal((await call(p)).next, again.code);
  assert.equal((await create({ parent: r.code }, host(r))).status, 409);
});

test('guests cannot control the race or other racers', async (t) => {
  const { time, call, create } = await setup(t);
  const r = await create(), p = `/api/races/${r.code}`;
  const ben = (await call(`${p}/join`, { name: 'Ben', device: 'dev-ben' })).made;
  for (const a of ['add', 'start', 'reset', 'end', 'undo', 'dnf', 'delete']) {
    assert.equal((await call(`${p}/${a}`, { id: r.entry.id, name: 'X' })).status, 403, a);
  }
  assert.equal((await call(`${p}/remove`, { id: r.entry.id, key: ben.key })).status, 403);
  assert.equal((await create({ parent: r.code })).status, 403);
  const { race } = await call(`${p}/start`, {}, host(r));
  time.now += 60_000;
  assert.equal((await call(`${p}/finish`, { id: r.entry.id, key: ben.key, startAt: race.startAt })).status, 403);
  const seen = await call(p);
  assert.equal(seen.host, false);
  assert.ok(!JSON.stringify(seen).match(/hash|device|key/i), 'no secrets in the public view');
});

test('a tap from before a restart is ignored', async (t) => {
  const { time, call, create } = await setup(t);
  const r = await create(), p = `/api/races/${r.code}`;
  const first = (await call(`${p}/start`, {}, host(r))).race.startAt;
  time.now += 20_000;
  await call(`${p}/reset`, {}, host(r));
  await call(`${p}/start`, {}, host(r));
  time.now += 20_000;
  assert.equal((await call(`${p}/finish`, { ...r.entry, startAt: first, at: first + 5000 })).status, 409);
  assert.equal((await call(p)).entries[0].ms, null);
});

test('finish times cannot be in the future, and the first tap wins', async (t) => {
  const { time, call, create } = await setup(t);
  const r = await create(), p = `/api/races/${r.code}`;
  const { startAt } = (await call(`${p}/start`, {}, host(r))).race;
  time.now = startAt + 5000;
  await call(`${p}/finish`, { ...r.entry, startAt, at: startAt + 999_999 });
  time.now += 5000;
  const { race } = await call(`${p}/finish`, { ...r.entry, startAt, at: time.now });
  assert.equal(race.entries[0].ms, 5000);
});

test('bad input is refused', async (t) => {
  const { base, call, create } = await setup(t);
  assert.equal((await create({ name: ' ' })).status, 400);
  assert.equal((await create({ type: 'nope' })).status, 400);
  assert.equal((await create({ starts: 'soon' })).status, 400);
  assert.equal((await create({ details: 'x'.repeat(9000) })).status, 413);
  assert.equal((await call('/api/races/zzzzzzzz')).status, 404);
  assert.equal((await fetch(`${base}/api/races`, { method: 'POST', body: '[1' })).status, 400);
  const r = await create();
  assert.equal((await call(`/api/races/${r.code}/join`, { name: 'ana', device: 'd' })).status, 409, 'duplicate name');
  for (let i = 0; i < 199; i++) await call(`/api/races/${r.code}/join`, { name: `R${i}`, device: 'd' });
  assert.equal((await call(`/api/races/${r.code}/join`, { name: 'Late', device: 'd' })).status, 409, 'full');
});

test('race names are escaped in link previews', async (t) => {
  const { base, create } = await setup(t);
  const r = await create({ name: '<script>alert(1)</script> $&' });
  const page = await (await fetch(`${base}/r/${r.code}`)).text();
  assert.ok(!page.includes('<script>alert'));
  assert.ok(page.includes('$&#38;'));
});

test('stats count repeat groups and guests who host', async (t) => {
  const { time, call, create } = await setup(t);
  const run = async (hostName, guest) => {
    const r = await create({ hostName, device: `dev-${hostName}` }), p = `/api/races/${r.code}`;
    const g = (await call(`${p}/join`, { name: guest, device: `dev-${guest}` })).made;
    const { startAt } = (await call(`${p}/start`, {}, host(r))).race;
    time.now = startAt + 1000;
    for (const e of [r.entry, g]) await call(`${p}/finish`, { ...e, startAt, at: time.now });
    return r;
  };
  await run('Ana', 'Ben');
  time.now += 20 * 86_400_000;
  await run('Ana', 'Cat');
  await run('Ben', 'Dee');
  await create({ hostName: 'Zed', device: 'dev-Zed' });
  assert.equal((await call('/api/stats')).status, 403);
  const { status, ...s } = await call('/api/stats', null, { 'x-admin-key': 'secret' });
  assert.deepEqual(s, { emailsConfirmed: 0, racesCreated: 4, racesRun: 3, groups: 2, groupsRepeatedIn30Days: 1, guests: 3, guestsWhoHosted: 1, boardsCreated: 0, boardsTwoWeeksOld: 0, boardsActiveInWeekTwo: 0, streakGroups: 0, streakGroupsTwoWeeksOld: 0, streakGroupsAlive: 0, streakPeople: 0, streakPeopleReminded: 0, eventsCreated: 0, eventsWithFiveGoing: 0, clubsCreated: 0, clubsMonthOld: 0, clubsAlive: 0, profiles: 1, emailsAgreed: 0, publicRaces: 0, publicClubs: 0 });
});

test('deleting a race removes it', async (t) => {
  const { call, create } = await setup(t);
  const r = await create();
  assert.equal((await call(`/api/races/${r.code}/delete`, {}, host(r))).status, 200);
  assert.equal((await call(`/api/races/${r.code}`)).status, 404);
});

test('an offline finish counts after the race ends, unless the host ruled that racer out', async (t) => {
  const { time, call, create } = await setup(t);
  const r = await create(), p = `/api/races/${r.code}`;
  const ben = (await call(`${p}/join`, { name: 'Ben', device: 'dev-ben' })).made;
  const cat = (await call(`${p}/join`, { name: 'Cat', device: 'dev-cat' })).made;
  const { startAt } = (await call(`${p}/start`, {}, host(r))).race;
  time.now = startAt + 90_000;
  await call(`${p}/dnf`, { id: cat.id }, host(r));
  await call(`${p}/end`, {}, host(r));
  assert.equal((await call(`${p}/finish`, { ...ben, startAt, at: startAt + 60_000 })).race.entries[1].ms, 60_000);
  assert.equal((await call(`${p}/finish`, { ...cat, startAt, at: startAt + 60_000 })).status, 409);
});
