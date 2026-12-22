import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { setup } from './helpers.js';

const plan = { kind: 'run', name: 'Park 5K', hostName: 'Ana', starts: Date.UTC(2027, 0, 16, 10), tz: 'UTC', cover: 'run' };
const as = (m) => ({ 'x-person': `${m.id}.${m.key}` }), item = (kind, code, me, hostKey) => ({ kind, code, id: me?.id, key: me?.key, hostKey });
const person = async (call, name, extra) => (await call('/me/create', { name, email: `${name}@example.com`, tz: 'UTC', ...extra })).me;
const sha = (b) => createHash('sha256').update(b).digest();

// A phone's passkey, as the browser would answer.
function passkey(server, type = 'ec') {
  const { publicKey, privateKey } = type === 'ec' ? generateKeyPairSync('ec', { namedCurve: 'P-256' }) : generateKeyPairSync('rsa', { modulusLength: 2048 });
  const answer = (what, challenge, { origin = `http://localhost:${server.address().port}`, site = 'localhost', present = 1 } = {}) => {
    const client = Buffer.from(JSON.stringify({ type: what, challenge, origin })), auth = Buffer.concat([sha(site), Buffer.from([present, 0, 0, 0, 0])]);
    return { id: `cred-${type}`, client: client.toString('base64url'), auth: auth.toString('base64url'), publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64url'), signature: sign('sha256', Buffer.concat([auth, sha(client)]), privateKey).toString('base64url') };
  };
  return answer;
}

test('profile: history follows to a new phone, host powers too', async (t) => {
  const { call } = await setup(t), me = await person(call, 'Ana'), e = await call('/events', plan, as(me));
  const race = (await call(`/events/${e.code}/race`, { ...e.me, device: 'd' }, { ...as(me), 'x-host-key': e.hostKey })).made;
  const entry = (await call(`/events/${e.code}/bib`, { ...e.me, device: 'd' }, as(me))).made;
  const club = await call('/clubs', { name: 'RC', hostName: 'Ana', weekday: 6, time: '08:00', place: 'Cafe', groups: [], tz: 'UTC' }, as(me));
  let s = await call('/me/sync', { items: [item('event', e.code, e.me, e.hostKey), item('race', race.code, entry, race.hostKey), item('club', club.code, club.me, club.hostKey), item('race', 'zzzzzzzz', entry), item('nope', e.code, e.me)] }, as(me));
  const { run } = await call(`/clubs/${club.code}`);
  assert.deepEqual([s.have.length, s.hosts.length, s.items.map((i) => i.code)], [3, 3, [run.code]], 'her club’s next run comes along by itself');
  const { token } = await call('/me/move', {}, as(me)), other = (await call('/me/arrive', { token })).me;
  assert.equal((await call('/me/arrive', { token })).status, 404, 'works once');
  s = await call('/me/sync', { items: [] }, as(other));
  assert.equal(s.items.length, 4);
  const got = Object.fromEntries(s.items.filter((i) => i.code !== run.code).map((i) => [i.kind, i]));
  const v = await call(`/events/${e.code}`, null, { 'x-member': `${got.event.id}.${got.event.key}`, 'x-host-key': got.event.hostKey });
  assert.deepEqual([v.host, v.me.name], [true, 'Ana']);
  assert.equal((await call(`/clubs/${club.code}`, null, { 'x-host-key': got.club.hostKey })).host, true);
  assert.equal((await call(`/events/${v.club?.code ?? e.code}`, null, { 'x-host-key': e.hostKey })).host, true, 'the first phone still works');
  assert.equal((await call(`/races/${race.code}/start`, {}, { 'x-host-key': got.race.hostKey })).status, 200);
});

test('profile: nobody can take a linked name or link one they can’t prove', async (t) => {
  const { call } = await setup(t), e = await call('/events', plan), url = `/events/${e.code}`;
  const me = await person(call, 'Ben'), ben = (await call(`${url}/rsvp`, { name: 'Ben', rsvp: 'yes' }, as(me))).made, bad = await person(call, 'Mal');
  assert.deepEqual((await call('/me/sync', { items: [item('event', e.code, { id: ben.id, key: 'guess' }, 'guess')] }, as(bad))).have, []);
  await call('/me/sync', { items: [item('event', e.code, ben)] }, as(me));
  const claim = await call(`${url}/rsvp`, { name: 'Ben', rsvp: 'no', claim: true }, as(bad));
  assert.deepEqual([claim.status, /has an account/.test(claim.error)], [409, true]);
  await call('/me/sync', { items: [item('event', e.code, ben)] }, as(bad));
  assert.equal((await call(url, null, { 'x-host-key': e.hostKey })).guests.find((g) => g.name === 'Ben').face.code, (await call('/me/view', {}, as(me))).code, 'first link stays');
  // The row goes, the link goes, and the next guest to get that row number is nobody's.
  await call(`${url}/remove`, ben);
  const cy = (await call(`${url}/rsvp`, { name: 'Cy', rsvp: 'yes' })).made;
  assert.equal(cy.id, ben.id);
  assert.equal((await call(url, null, { 'x-host-key': e.hostKey })).guests.find((g) => g.name === 'Cy').face?.code === (await call('/me/view', {}, as(me))).code, false);
  assert.deepEqual((await call('/me/sync', { items: [] }, as(me))).items, []);
  for (const v of ['view', 'edit', 'sync', 'passkey', 'move', 'signout', 'delete']) assert.equal((await call(`/me/${v}`, {}, { 'x-person': '' })).status, 401, v);
  assert.equal((await call('/me/view', {}, { 'x-person': `${me.id}.${bad.key}` })).status, 401);
});

test('profile: bests, wins, and what others can see', async (t) => {
  const { call, time } = await setup(t), me = await person(call, 'Ana');
  for (const [ms, other] of [[1500_000, 1400_000], [1450_000, 1600_000]]) {
    const r = await call('/races', { name: 'Saturday 5K', type: 'run', details: '5 km', device: 'd', hostName: 'Ana', racing: true }, as(me)), host = { 'x-host-key': r.hostKey };
    const ben = (await call(`/races/${r.code}/add`, { name: 'Ben' }, host)).made;
    await call(`/races/${r.code}/start`, {}, host);
    const startAt = (await call(`/races/${r.code}`)).startAt;
    time.now = startAt + 2_000_000;
    await call(`/races/${r.code}/finish`, { ...r.entry, at: startAt + ms, startAt });
    await call(`/races/${r.code}/finish`, { id: ben.id, at: startAt + other, startAt }, host);
    await call('/me/sync', { items: [item('race', r.code, r.entry, r.hostKey)] }, as(me));
  }
  const mine = await call('/me/view', {}, as(me));
  assert.deepEqual([mine.bests.map((b) => [b.label, b.ms]), mine.totals], [[['5K', 1450_000]], { races: 2, wins: 1, runs: 0 }]);
  let seen = await call(`/people/${mine.code}`);
  assert.deepEqual([seen.name, seen.bests, seen.totals], ['Ana', undefined, undefined], 'private until switched on');
  await call('/me/edit', { open: true }, as(me));
  seen = await call(`/people/${mine.code}`);
  assert.deepEqual([seen.bests[0].ms, seen.totals.wins, seen.races, seen.clubs, seen.bests[0].code], [1450_000, 1, undefined, undefined, undefined]);
});

test('profile: photo, signing out and deleting', async (t) => {
  const { call, server } = await setup(t), me = await person(call, 'Ana'), base = `http://localhost:${server.address().port}`;
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40_000, 7)]);
  assert.equal((await call('/me/edit', { photo: Buffer.from(`<svg>${'x'.repeat(200)}`).toString('base64') }, as(me))).status, 400);
  const v = await call('/me/edit', { photo: jpeg.toString('base64') }, as(me)), res = await fetch(`${base}/face/${v.code}.jpg`);
  assert.deepEqual([res.headers.get('content-type'), (await res.arrayBuffer()).byteLength], ['image/jpeg', jpeg.length]);
  const second = (await call('/me/arrive', { token: (await call('/me/move', {}, as(me))).token })).me;
  assert.equal((await call('/me/signout', { everywhere: true }, as(me))).phones, 1);
  assert.equal((await call('/me/view', {}, as(second))).status, 401);
  await call('/me/delete', {}, as(me));
  assert.equal((await call(`/people/${v.code}`)).status, 404);
  assert.equal((await fetch(`${base}/face/${v.code}.jpg`)).status, 404);
  assert.equal((await call('/me/view', {}, as(me))).status, 401);
});

test('passkey: signs in once per challenge, and only for this site', async (t) => {
  const { call, server, time } = await setup(t), me = await person(call, 'Ana'), fresh = async () => (await call('/me/challenge', {})).challenge;
  for (const type of ['ec', 'rsa']) {
    time.now += 11 * 60_000;
    const phone = passkey(server, type);
    assert.equal((await call('/me/passkey', phone('webauthn.create', await fresh()), as(me))).status, 200);
    const c = await fresh(), good = phone('webauthn.get', c), inn = await call('/me/signin', good);
    assert.equal((await call('/me/view', {}, as(inn.me))).name, 'Ana');
    assert.equal((await call('/me/signin', good)).status, 400, 'a challenge works once');
    for (const o of [{ origin: 'https://evil.example' }, { site: 'evil.example' }, { present: 0 }]) assert.equal((await call('/me/signin', phone('webauthn.get', await fresh(), o))).status, 400);
    assert.equal((await call('/me/signin', phone('webauthn.create', await fresh()))).status, 400);
    assert.equal((await call('/me/signin', { ...phone('webauthn.get', await fresh()), signature: good.signature })).status, 403);
    assert.equal((await call('/me/signin', { ...phone('webauthn.get', await fresh()), id: 'nope' })).status, 404);
    const late = phone('webauthn.get', await fresh());
    time.now += 6 * 60_000;
    assert.equal((await call('/me/signin', late)).status, 400);
  }
});
