import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { createApp } from '../server.js';
import { encrypt } from '../push.js';
import { standing } from '../streaks.js';

const HOUR = 3_600_000, DAY = 24 * HOUR, raw = (s) => Buffer.from(s, 'base64url');

// A phone: it has its own keys, and can open what the server sends.
function phone(name) {
  const e = createECDH('prime256v1'), auth = randomBytes(16);
  e.generateKeys();
  const open = (b) => {
    const salt = b.subarray(0, 16), theirs = b.subarray(21, 86), kdf = (k, s, i, n) => Buffer.from(hkdfSync('sha256', k, s, i, n));
    const ikm = kdf(e.computeSecret(theirs), auth, Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), theirs]), 32);
    const d = createDecipheriv('aes-128-gcm', kdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), kdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
    d.setAuthTag(b.subarray(-16));
    return JSON.parse(Buffer.concat([d.update(b.subarray(86, -16)), d.final()]).toString().slice(0, -1));
  };
  return { open, sub: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } } };
}

async function setup(t, start = Date.UTC(2027, 0, 9, 9)) {
  const time = { now: start }, inbox = [], phones = {}, gone = new Set();
  const server = createApp({
    now: () => time.now, adminKey: 'k', contact: 'https://example.com',
    fetch: async (url, o) => {
      const name = url.split('/').at(-1);
      if (gone.has(name)) return new Response(null, { status: 410 });
      inbox.push({ to: name, headers: o.headers, ...phones[name].open(o.body) });
      return new Response(null, { status: 201 });
    },
  });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const call = async (path, body, headers = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers });
    await server.settled();
    return { status: res.status, ...(await res.json()) };
  };
  const at = async (ms) => { time.now = ms; server.sweep(); await server.settled(); return inbox.splice(0); };
  const add = (name) => { phones[name] = phone(name); return phones[name].sub; };
  return { time, call, inbox, at, add, gone, server };
}
const base = { name: 'Crew', hostName: 'Ana', days: 5, start: '2027-01-09', tasks: ['Move', ' Read ', ''], rule: 'restart', tz: 'UTC' };
const D = (d, h = 0, m = 0) => Date.UTC(2027, 0, d, h, m);

test('encryption matches the example in RFC 8291', () => {
  const out = encrypt('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    raw('DGv6ra1nlYgDCS1FRnbzlw'), raw('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'));
  assert.equal(out.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('streak rules: grace until noon, restart, continue, finishing', () => {
  const s = (rule, days, done, today, mins = 900) => {
    const x = standing({ days, rule }, '2027-01-01', new Set(done.map((d) => `2027-01-0${d}`)), `2027-01-0${today}`, mins);
    return [x.day, x.streak, x.missed, x.finished, x.late];
  };
  assert.deepEqual(s('restart', 5, [1, 2, 3], 4), [4, 3, 0, false, null]);
  assert.deepEqual(s('restart', 5, [1, 2], 4, 700), [4, 2, 0, false, '2027-01-03']);
  assert.deepEqual(s('restart', 5, [1, 2], 4, 720), [1, 0, 1, false, null]);
  assert.deepEqual(s('restart', 3, [1, 2, 3], 9), [3, 3, 0, true, null], 'a finished run stays finished');
  assert.deepEqual(s('restart', 3, [1, 3], 3, 700), [3, 2, 0, false, '2027-01-02'], 'a gap still open is not a finish');
  assert.deepEqual(s('continue', 3, [1, 3], 9), [3, 1, 1, true, null]);
  assert.deepEqual(s('continue', 5, [2], 2), [1, 1, 0, false, null], 'the day you join is free');
  assert.deepEqual(s('restart', 5, [], 1), [1, 0, 0, false, null]);
});

test('groups: create, join, claim, tick, lock, remove', async (t) => {
  const { time, call } = await setup(t);
  for (const bad of [{ days: 2 }, { rule: 'x' }, { tz: 'Mars/Base' }, { start: '2027-01-08' }, { start: '2027-02-31' }, { tasks: [] }, { tasks: Array(11).fill('x') }]) assert.equal((await call('/streaks', { ...base, ...bad })).status, 400, JSON.stringify(bad));
  const g = await call('/streaks', base), p = `/streaks/${g.code}`, host = { 'x-host-key': g.hostKey }, ana = g.member;
  assert.equal((await call(`${p}/tasks`, { tasks: ['Move', 'Read'] })).status, 403);
  assert.deepEqual((await call(`${p}/tasks`, { tasks: ['Move', 'Read'] }, host)).streak.tasks, ['Move', 'Read']);
  const ben = (await call(`${p}/join`, { name: 'Ben', tz: 'UTC' })).made;
  assert.equal((await call(`${p}/join`, { name: 'ben', tz: 'UTC' })).status, 409);
  const again = (await call(`${p}/join`, { name: 'ben', tz: 'UTC', claim: true })).made;
  assert.equal(again.id, ben.id);
  const day = '2027-01-09';
  assert.equal((await call(`${p}/tick`, { ...ben, key: 'no', day, task: 0 })).status, 403);
  assert.equal((await call(`${p}/tick`, { ...ben, day, task: 2 })).status, 400);
  assert.equal((await call(`${p}/tick`, { ...ben, day: '2027-01-10', task: 0 })).status, 409);
  await call(`${p}/tick`, { ...ben, day, task: 0 });
  await call(`${p}/tick`, { ...again, day, task: 0 });
  let v = await call(p, null, { 'x-member': `${ben.id}.${ben.key}` });
  assert.deepEqual([v.me.ticks, v.members[1].left, v.members[1].done], [[0], 1, false]);
  assert.equal((await call(p, null, { 'x-member': `${ben.id}.bad` })).me, null, 'someone else’s ticks stay private');
  v = (await call(`${p}/tick`, { ...ben, day, task: 1 }, { 'x-member': `${ben.id}.${ben.key}` })).streak;
  assert.deepEqual([v.members[1].streak, v.me.cells], [1, ['did']]);
  assert.equal((await call(`${p}/tasks`, { tasks: ['Easier'] }, host)).status, 409, 'locked after a tick');
  time.now = D(10, 11);
  assert.equal((await call(`${p}/tick`, { ...ana, day, task: 0 })).status, 200, 'yesterday is open until noon');
  time.now = D(10, 12);
  assert.equal((await call(`${p}/tick`, { ...ana, day, task: 1 })).status, 409);
  assert.equal((await call(`${p}/remove`, { id: ana.id }, { 'x-host-key': 'x' })).status, 403);
  assert.equal((await call(`${p}/remove`, { ...ben })).streak.members.length, 1);
  assert.equal((await call(`${p}/delete`, {}, host)).status, 200);
  assert.equal((await call(p)).status, 404);
});

test('time zones: each person has their own day', async (t) => {
  const { time, call } = await setup(t, D(9, 9));
  const g = await call('/streaks', base), p = `/streaks/${g.code}`;
  const kim = (await call(`${p}/join`, { name: 'Kim', tz: 'Asia/Tokyo' })).made;
  time.now = D(9, 16); // 1 AM on the 10th in Tokyo
  assert.equal((await call(`${p}/tick`, { ...kim, day: '2027-01-10', task: 0 })).status, 200);
  assert.equal((await call(`${p}/tick`, { ...g.member, day: '2027-01-10', task: 0 })).status, 409);
});

test('reminders: right time, once, not when done, and they give up', async (t) => {
  const { call, inbox, at, add, server, time } = await setup(t);
  const g = await call('/streaks', base), p = `/streaks/${g.code}`, ana = g.member, day = '2027-01-09';
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.com/x', 'https://fcm.googleapis.com:8443/x']) {
    assert.equal((await call(`${p}/subscribe`, { ...ana, sub: { ...add('ana'), endpoint } })).status, 400, endpoint);
  }
  const sub = add('ana');
  await call(`${p}/subscribe`, { ...ana, sub, hello: true });
  const [hi] = inbox.splice(0);
  assert.equal(hi.title, 'Coach Rewind here!');
  assert.equal(hi.url, `/s/${g.code}`);
  // The signature is what the push services check.
  const [, jwt, k] = hi.headers.authorization.match(/^vapid t=(.+), k=(.+)$/), [a, b, sig] = jwt.split('.'), pt = raw(k);
  const pub = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pt.subarray(1, 33).toString('base64url'), y: pt.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(`${a}.${b}`), { key: pub, dsaEncoding: 'ieee-p1363' }, raw(sig)));
  assert.equal(JSON.parse(raw(b)).aud, 'https://fcm.googleapis.com');
  await call(`${p}/subscribe`, { ...ana, sub, hello: true });
  assert.equal(inbox.length, 0, 'no second hello');

  assert.equal((await at(D(9, 17, 59))).length, 0);
  assert.equal((await at(D(9, 18))).length, 1);
  assert.equal((await at(D(9, 18, 1))).length, 0, 'only once');
  assert.match((await at(D(9, 21, 30)))[0].title, /Day 1/);
  assert.match((await at(D(10, 8, 30)))[0]?.title ?? 'none', /none/, 'no morning message before a first tick');
  time.now = D(10, 9);
  for (const task of [0, 1]) await call(`${p}/tick`, { ...ana, day: '2027-01-10', task });
  assert.equal((await at(D(10, 18))).length + (await at(D(10, 21, 30))).length, 0, 'quiet when done');
  assert.equal((await at(D(11, 18))).length, 1);
  assert.match(JSON.stringify(await at(D(11, 21, 30))), /1.day|midnight/i);
  assert.match((await at(D(12, 8, 30)))[0].title, /Rewind/);
  assert.equal((await at(D(12, 18))).length, 1);
  assert.equal((await at(D(13, 18))).length, 1);
  assert.equal((await at(D(14, 18)))[0].title, 'I’m pressing pause');
  for (let d = 15; d < 20; d++) for (const h of [8.5, 18, 21.5]) assert.equal((await at(D(d) + h * HOUR)).length, 0, 'silence means silence');
  time.now = D(20, 9);
  await call(`${p}/tick`, { ...ana, day: '2027-01-20', task: 0 });
  assert.equal((await at(D(20, 18))).length, 1, 'comes back when they do');
  await call(`${p}/remind`, { ...ana, remind: null });
  assert.equal((await at(D(21, 18))).length, 0);
  assert.equal(typeof server.sweep, 'function');
  assert.equal(day.length, 10);
});

test('friends: finishes, full house, nudges, limits and a phone that switched off', async (t) => {
  const { call, inbox, at, add, gone, time } = await setup(t);
  const g = await call('/streaks', { ...base, tasks: ['Move'] }), p = `/streaks/${g.code}`, day = '2027-01-09', who = { ana: g.member };
  for (const n of ['ben', 'cat', 'dee', 'eli']) who[n] = (await call(`${p}/join`, { name: n, tz: 'UTC' })).made;
  const nudge = (from, to, line = 'wave') => call(`${p}/nudge`, { ...who[from], to: who[to].id, line });
  assert.equal((await nudge('ana', 'ben')).made.sent, false, 'no reminders on yet');
  for (const n of ['ana', 'ben', 'cat']) await call(`${p}/subscribe`, { ...who[n], sub: add(n) });
  assert.equal((await nudge('ana', 'ben')).made.sent, true);
  assert.deepEqual([inbox[0].to, inbox.splice(0)[0].title], ['ben', 'Ana is waving at you']);
  assert.equal((await nudge('ana', 'ben')).status, 409, 'one a day each');
  assert.equal((await nudge('ana', 'ana')).status, 400);
  assert.equal((await nudge('ana', 'ben', 'rude')).status, 400);
  await nudge('cat', 'ben'); await nudge('dee', 'ben');
  assert.equal((await nudge('eli', 'ben')).status, 409, 'three a day in total');
  inbox.length = 0;
  const tick = (n, on) => call(`${p}/tick`, { ...who[n], day, task: 0, on });
  await tick('eli');
  assert.deepEqual(inbox.splice(0).map((m) => [m.to, m.title]), [['ana', 'eli finished day 1'], ['ben', 'eli finished day 1'], ['cat', 'eli finished day 1']]);
  await tick('eli', false); await tick('eli');
  assert.equal(inbox.length, 0, 'no repeat after an untick');
  assert.equal((await nudge('ana', 'eli')).status, 409, 'already done');
  await tick('dee'); await tick('cat');
  inbox.length = 0;
  await call(`${p}/remind`, { ...who.ana, remind: '18:00', friends: false });
  await tick('ben');
  assert.equal(inbox.length, 0, 'ana has friend updates off, and has had her two');
  await call(`${p}/remind`, { ...who.ben, remind: '18:00', friends: true });
  await tick('ana');
  assert.deepEqual(inbox.splice(0).map((m) => [m.to, m.title]), [['ben', 'Full house!'], ['cat', 'Full house!']]);
  time.now = D(10, 23);
  assert.equal((await nudge('ana', 'cat')).status, 409, 'nobody gets nudged at night');
  gone.add('cat');
  await at(D(11, 18));
  gone.clear();
  assert.ok(!(await call(p)).members[2].reachable, 'a dead address is dropped');
});

test('week-two numbers and page extras', async (t) => {
  const { time, call, server } = await setup(t);
  const g = await call('/streaks', { ...base, days: 30, rule: 'continue', name: '<Crew>' }), p = `/streaks/${g.code}`;
  const ben = (await call(`${p}/join`, { name: 'Ben', tz: 'UTC' })).made;
  time.now += 8 * DAY;
  for (const m of [g.member, ben]) await call(`${p}/tick`, { ...m, day: '2027-01-17', task: 0 });
  time.now += 8 * DAY;
  const s = await call('/stats', null, { 'x-admin-key': 'k' });
  assert.deepEqual([s.streakGroups, s.streakGroupsTwoWeeksOld, s.streakGroupsAlive, s.streakPeople], [1, 1, 1, 2]);
  const url = `http://localhost:${server.address().port}/s/${g.code}`, html = await (await fetch(url)).text();
  assert.ok(html.includes(`/s/${g.code}/app.webmanifest`) && !html.includes('<Crew>'));
  const m = await (await fetch(`${url}/app.webmanifest`)).json();
  assert.deepEqual([m.start_url, m.display, m.name], [`/s/${g.code}`, 'standalone', '<Crew>']);
});
