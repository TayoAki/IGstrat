import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';
import { NONE, GYM } from '../challenges.js';

const DAY = 86_400_000;
async function setup(t, start = Date.UTC(2027, 0, 9, 9), opts = {}) {
  const time = { now: start };
  const server = createApp({ now: () => time.now, adminKey: 'k', ...opts });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  // Every call comes from someone with an account, unless a test sends its own x-person.
  const made = await (await fetch(`http://localhost:${server.address().port}/api/me/create`, { method: 'POST', body: JSON.stringify({ name: 'Tester', email: 't@example.com', tz: 'UTC' }) })).json(), person = { 'x-person': `${made.me.id}.${made.me.key}` };
  const call = async (path, body, headers = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { ...person, ...headers } });
    return { status: res.status, ...(await res.json()) };
  };
  return { time, call };
}
const host = (r) => ({ 'x-host-key': r.hostKey });
const station = { name: 'Fit', type: 'fitness', hostName: 'Ana', device: 'a', legs: ['Run', ' Row ', '', 'Lunges'] };

test('station splits: in order, repeats ignored, undo, late taps, finish', async (t) => {
  const { time, call } = await setup(t);
  assert.equal((await call('/races', { ...station, legs: ['Run'] })).status, 400);
  assert.equal((await call('/races', { ...station, legs: Array(25).fill('Run') })).status, 400);
  const r = await call('/races', station), p = `/races/${r.code}`;
  const { race } = await call(`${p}/start`, {}, host(r)), startAt = race.startAt;
  assert.deepEqual(race.legs, ['Run', 'Row', 'Lunges']);
  time.now = startAt + 500_000;
  const split = (leg, ms) => call(`${p}/split`, { ...r.entry, startAt, leg, at: startAt + ms });
  await split(0, 100_000);
  assert.deepEqual((await split(0, 120_000)).race.entries[0].splits, [100_000], 'repeat ignored');
  assert.deepEqual((await split(1, 200_000)).race.entries[0].splits, [100_000, 200_000]);
  assert.equal((await split(2, 210_000)).status, 409, 'last part needs finish');
  assert.deepEqual((await call(`${p}/unsplit`, { ...r.entry, startAt, leg: 1 })).race.entries[0].splits, [100_000]);
  assert.equal((await call(`${p}/split`, { id: r.entry.id, key: 'no', startAt, leg: 1 })).status, 403);
  await split(1, 220_000);
  const done = await call(`${p}/finish`, { ...r.entry, startAt, at: startAt + 300_000 });
  assert.equal(done.race.entries[0].ms, 300_000);
  assert.equal(done.race.status, 'done', 'ends by itself when everyone is in');
  await call(`${p}/undo`, { id: r.entry.id }, host(r));
  const reset = await call(`${p}/reset`, {}, host(r));
  assert.deepEqual([reset.race.entries[0].splits, reset.race.entries[0].ms], [[], null]);
});

const makeBoard = (call, extra = {}) => call('/boards', { name: 'Gym', kit: 'gym', tz: 'America/New_York', device: 'c', ...extra });
const setTime = (call, b, day, kind = 'time') => call(`/boards/${b.code}/setday`, { day, title: 'T', details: 'D', kind }, host(b));

test('board: scores rank by kind, scaled goes below, updates replace', async (t) => {
  const { call } = await setup(t);
  const b = await makeBoard(call), p = `/boards/${b.code}`, day = '2027-01-09';
  await setTime(call, b, day);
  const ana = (await call(`${p}/score`, { name: 'Ana', day, value: 300 })).made;
  await call(`${p}/score`, { name: 'Ben', day, value: 250 });
  await call(`${p}/score`, { name: 'Cat', day, value: 100, scaled: true });
  let v = (await call(p)).scores.map((s) => s.name);
  assert.deepEqual(v, ['Ben', 'Ana', 'Cat']);
  v = await call(`${p}/score`, { ...ana, day, value: 200 });
  assert.deepEqual(v.board.scores.map((s) => [s.name, s.value]), [['Ana', 200], ['Ben', 250], ['Cat', 100]]);
  assert.equal((await setTime(call, b, day, 'reps')).status, 409, 'cannot flip scoring once scores are in');
  await setTime(call, b, '2027-01-10', 'reps');
  for (const value of [0, 9, 1.5, 'x', 99_999]) assert.equal((await call(`${p}/score`, { ...ana, day, value })).status, 400);
});

test('board: days roll over in the gym’s time zone and yesterday stays open', async (t) => {
  const { time, call } = await setup(t, Date.UTC(2027, 0, 10, 4, 30)); // 11:30pm Saturday in New York
  const b = await makeBoard(call), p = `/boards/${b.code}`;
  await setTime(call, b, '2027-01-09');
  const planned = (await setTime(call, b, '2027-01-10', 'reps')).board.tomorrow;
  assert.equal(planned.title, 'T');
  const ana = (await call(`${p}/score`, { name: 'Ana', day: '2027-01-09', value: 60 })).made;
  time.now += 3_600_000;
  await call(`${p}/score`, { name: 'Ben', day: '2027-01-09', value: 50 });
  const v = (await call(`${p}/score`, { ...ana, day: '2027-01-10', value: 40 })).board;
  assert.equal(v.today.day, '2027-01-10');
  assert.equal(v.today.kind, 'reps');
  assert.equal(v.yesterday.name, 'Ben');
  assert.deepEqual(v.week.map((w) => [w.name, w.days]), [['Ana', 2], ['Ben', 1]], 'Sunday is still the same week');
  time.now += DAY;
  assert.deepEqual((await call(p)).week, [], 'Monday starts fresh');
  assert.equal((await call(`${p}/score`, { ...ana, day: '2027-01-09', value: 40 })).status, 409);
});

test('board: members cannot act as the coach or as each other', async (t) => {
  const { call } = await setup(t);
  const b = await makeBoard(call), p = `/boards/${b.code}`, day = '2027-01-09';
  await setTime(call, b, day);
  const ana = (await call(`${p}/score`, { name: 'Ana', day, value: 60 })).made;
  const ben = (await call(`${p}/score`, { name: 'Ben', day, value: 70 })).made;
  for (const a of ['setday', 'remove', 'unlink', 'delete']) assert.equal((await call(`${p}/${a}`, { id: ana.id, day })).status, 403, a);
  assert.equal((await call(`${p}/unscore`, { id: ana.id, key: ben.key, day })).status, 403);
  assert.equal((await call(`${p}/score`, { id: ana.id, key: ben.key, day, value: 11 })).status, 403);
  assert.equal((await call(`${p}/score`, { name: 'ana', day, value: 11 })).status, 409);
  assert.equal((await call(`${p}/score`, { name: 'Zed', forOther: true, day, value: 11 })).status, 403);
  const seen = await call(p);
  assert.ok(!('members' in seen) && !('tomorrow' in seen) && !/hash|key/.test(JSON.stringify(seen)));
  await call(`${p}/score`, { name: 'Zed', forOther: true, day, value: 11 }, host(b));
  await call(`${p}/unlink`, { id: ana.id }, host(b));
  assert.equal((await call(`${p}/score`, { ...ana, day, value: 12 })).status, 403, 'old phone is out');
  assert.equal((await call(`${p}/score`, { name: 'Ana', day, value: 12 })).made.id, ana.id, 'new phone keeps the history');
});

test('the built-in list gives a valid new challenge every day', async (t) => {
  for (const c of [...NONE, ...GYM]) assert.ok(c.title.length <= 60 && c.details.length <= 300 && ['time', 'reps', 'metres'].includes(c.kind), c.title);
  const { time, call } = await setup(t);
  for (const [kit, n] of [['none', 11], ['gym', 22]]) {
    const b = await makeBoard(call, { kit }), seen = new Set();
    for (let i = 0; i < n; i++) { seen.add((await call(`/boards/${b.code}`)).today.title); time.now += DAY; }
    assert.equal(seen.size, n);
  }
  assert.equal((await makeBoard(call, { tz: 'Mars/Base' })).status, 400);
  assert.equal((await makeBoard(call, { kit: 'constructor' })).status, 400);
});

test('stats count boards still busy in week two', async (t) => {
  const { time, call } = await setup(t);
  const a = await makeBoard(call); await makeBoard(call);
  time.now += 9 * DAY;
  for (const name of ['A', 'B', 'C']) await call(`/boards/${a.code}/score`, { name, day: '2027-01-18', value: 60 });
  time.now += 6 * DAY;
  const s = await call('/stats', null, { 'x-admin-key': 'k' });
  assert.deepEqual([s.boardsCreated, s.boardsTwoWeeksOld, s.boardsActiveInWeekTwo], [2, 2, 1]);
});

test('a database from the first version still opens', async (t) => {
  const file = join(mkdtempSync(join(tmpdir(), 'rematch-')), 'old.db'), db = new DatabaseSync(file);
  db.exec(`CREATE TABLE races (id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, host_hash TEXT NOT NULL, host_device TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, details TEXT NOT NULL, place TEXT NOT NULL, starts INTEGER, status TEXT NOT NULL DEFAULT 'open', start_at INTEGER, parent TEXT, next_code TEXT, created INTEGER NOT NULL);
    CREATE TABLE entries (id INTEGER PRIMARY KEY, race_id INTEGER NOT NULL, bib INTEGER NOT NULL, name TEXT NOT NULL, key_hash TEXT, device TEXT, finish_ms INTEGER, dnf INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    INSERT INTO races VALUES (1,'abcdefgh','${'0'.repeat(64)}','d','Old','run','','',NULL,'open',NULL,NULL,NULL,1);
    INSERT INTO entries VALUES (1,1,1,'Ana',NULL,NULL,NULL,0,1);`);
  db.close();
  const { call } = await setup(t, undefined, { file });
  const v = await call('/races/abcdefgh');
  assert.deepEqual([v.name, v.legs, v.entries[0].splits], ['Old', [], []]);
});

test('a friend can join late, or come back in another browser, without the host', async (t) => {
  const { time, call } = await setup(t);
  const r = await call('/races', { name: 'Run', type: 'run', hostName: 'Ana', device: 'a' }), p = `/races/${r.code}`;
  await call(`${p}/add`, { name: 'Cat' }, host(r));
  const cat = (await call(`${p}/join`, { name: 'cat', device: 'c' })).made;
  assert.ok(cat.key, 'a name the host typed can be picked up');
  const { startAt } = (await call(`${p}/start`, {}, host(r))).race;
  time.now = startAt + 60_000;
  assert.equal((await call(`${p}/join`, { name: 'Cat', device: 'x' })).status, 409);
  const again = (await call(`${p}/join`, { name: 'Cat', device: 'x', claim: true })).made;
  assert.equal(again.id, cat.id);
  const late = (await call(`${p}/join`, { name: 'Dee', device: 'd' })).made;
  const finish = (e) => call(`${p}/finish`, { ...e, startAt, at: time.now });
  assert.equal((await finish(cat)).race.entries[1].ms, 60_000, 'the first browser still works');
  assert.equal((await finish({ ...late, key: cat.key })).status, 403);
  await finish(late);
  assert.equal((await finish(r.entry)).race.status, 'done');
  assert.equal((await call(`${p}/join`, { name: 'Eve', device: 'e' })).status, 409);
});
