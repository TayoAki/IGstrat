import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const plan = { kind: 'run', name: 'Park 5K', hostName: 'Ana', starts: Date.UTC(2027, 0, 16, 10), tz: 'UTC', cover: 'run' }, none = { 'x-person': '' }, admin = { 'x-admin-key': 'k' };
const club = { name: 'RC', hostName: 'Ana', weekday: 6, time: '08:00', place: 'Cafe', groups: [], tz: 'UTC' };
const safety = { address: '1 Elm St', lead: 'Ana', phone: '555 010 0100' };
const person = async (call, name, extra) => { const { me } = await call('/me/create', { name, email: `${name}@example.com`, tz: 'UTC', ...extra }); return { 'x-person': `${me.id}.${me.key}` }; };

test('accounts: a name and an email are needed to make or join anything', async (t) => {
  const { call } = await setup(t), e = await call('/events', plan), c = await call('/clubs', club), race = await call('/races', { name: 'R', type: 'run', hostName: 'Ana', device: 'd' });
  const streak = { name: 'S', hostName: 'Ana', days: 7, start: '2027-01-09', tasks: ['Move'], rule: 'restart', tz: 'UTC' }, s = await call('/streaks', streak), b = await call('/boards', { name: 'Gym', kit: 'none', device: 'd', tz: 'UTC' });
  for (const [path, body] of [['/events', plan], ['/clubs', club], ['/races', { name: 'R', type: 'run', hostName: 'Bo', device: 'x' }], ['/streaks', streak], ['/boards', { name: 'Gym', kit: 'none', device: 'x', tz: 'UTC' }],
    [`/events/${e.code}/rsvp`, { name: 'Bo', rsvp: 'yes' }], [`/clubs/${c.code}/join`, { name: 'Bo' }], [`/races/${race.code}/join`, { name: 'Bo', device: 'x' }], [`/streaks/${s.code}/join`, { name: 'Bo', tz: 'UTC' }], [`/boards/${b.code}/score`, { name: 'Bo', value: 100, day: '2027-01-09' }]]) assert.equal((await call(path, body, none)).status, 401, path);
  for (const extra of [{ email: '' }, { email: 'nope' }, { email: 'a@b' }, { email: 'a@b.co, c@d.co' }, { phone: 'call me' }, { name: '' }]) assert.equal((await call('/me/create', { name: 'Bo', email: 'bo@example.com', tz: 'UTC', ...extra }, none)).status, 400, JSON.stringify(extra));
  // The host can still add someone who has no phone with them.
  assert.equal((await call(`/races/${race.code}/add`, { name: 'Grandpa' }, { ...none, 'x-host-key': race.hostKey })).status, 200);
});

test('accounts: emails need a yes, and it is on record', async (t) => {
  const { call, server } = await setup(t), view = async (p) => call('/me/view', {}, p);
  const us = await person(call, 'Una', { tz: 'America/New_York' }), uk = await person(call, 'Kit', { tz: 'Europe/London' }), yes = await person(call, 'Yas', { tz: 'America/Toronto', news: true, name: '=Yas' });
  assert.deepEqual([(await view(us)).news, (await view(uk)).news, (await view(yes)).news], [true, false, true]);
  const url = `http://localhost:${server.address().port}/api/admin/emails`, list = async () => (await fetch(url, { headers: admin })).text();
  assert.equal((await fetch(url)).status, 403);
  let csv = await list();
  assert.deepEqual([/una@/.test(csv), /kit@/.test(csv), /"'=Yas"/.test(csv), csv.split('\n').length], [true, false, true, 3]);
  await call('/me/edit', { news: false }, us);
  csv = await list();
  assert.equal(/una@/.test(csv), false);
  const seen = JSON.stringify(await call(`/people/${(await view(yes)).code}`));
  assert.equal(/example\.com|phone/.test(seen), false, 'nobody else sees an email');
});

test('directory: listing an event, joining it safely, and who sees what', async (t) => {
  const { call, at } = await setup(t), e = await call('/events', plan), p = `/events/${e.code}`, host = { 'x-host-key': e.hostKey }, bo = await person(call, 'Bo');
  const on = { on: true, city: 'Austin, TX', allowed: true };
  assert.equal((await call(`${p}/publish`, on, host)).status, 409, 'safety card first');
  assert.equal((await call(`${p}/safety`, safety, host)).status, 200);
  assert.equal((await call(`${p}/publish`, { ...on, allowed: false }, host)).status, 400);
  assert.equal((await call(`${p}/publish`, on)).status, 403);
  assert.equal((await call('/find')).races.length, 0);
  assert.equal((await call(`${p}/publish`, on, host)).status, 200);
  assert.deepEqual((await call('/find?q=austin')).races.map((r) => [r.name, r.going, r.by]), [['Park 5K', 1, 'Ana']]);
  assert.deepEqual([(await call('/find?q=%25')).races.length, (await call('/find?q=boston')).races.length, (await call('/find?type=clubs')).races.length], [0, 0, 0]);
  const yes = { name: 'Bo', rsvp: 'yes' }, sos = { sosName: 'Mum', sosPhone: '555 0101', risk: true };
  assert.equal((await call(`${p}/rsvp`, yes, bo)).status, 400);
  assert.equal((await call(`${p}/rsvp`, { ...yes, ...sos, sosPhone: '' }, bo)).status, 400);
  const me = (await call(`${p}/rsvp`, { ...yes, ...sos }, bo)).made;
  const out = await call(p, null, none), inside = await call(p, null, { 'x-member': `${me.id}.${me.key}` }), boss = await call(p, null, host);
  assert.deepEqual([out.guests.map((g) => g.name), out.going, out.inside], [['Ana'], 2, false]);
  assert.deepEqual([inside.guests.length, JSON.stringify(inside).includes('Mum'), boss.guests.find((g) => g.name === 'Bo').sos.name], [2, false, 'Mum']);
  assert.equal((await call(`${p}/rsvp`, { ...me, rsvp: 'maybe' }, bo)).status, 200);
  assert.equal((await call(`${p}/rsvp`, { ...me, rsvp: 'yes' }, bo)).status, 200, 'only asked once');
  await at(plan.starts + 31 * 86_400_000);
  assert.equal((await call(p, null, host)).guests.find((g) => g.name === 'Bo').sos, undefined, 'erased a month later');
  assert.equal((await call('/find')).races.length, 0, 'past events drop off');
});

test('directory: clubs, reports and the owner’s controls', async (t) => {
  const { call } = await setup(t), c = await call('/clubs', club), p = `/clubs/${c.code}`, host = { 'x-host-key': c.hostKey };
  assert.equal((await call(`${p}/publish`, { on: true, city: 'Austin' }, host)).status, 200);
  assert.deepEqual((await call('/find')).clubs.map((x) => [x.name, x.members]), [['RC', 1]]);
  const out = await call(p, null, none);
  assert.deepEqual([out.members.length, out.count, out.run.going.length], [0, 1, 0]);
  assert.equal((await call(`/events/${out.run.code}`, null, none)).guests.every((g) => g.host), true, 'the run keeps names back too');
  const report = async (who) => (await call('/report', { kind: 'club', code: c.code, reason: 'Fake' }, who)).status;
  assert.equal(await report(none), 401);
  const people = await Promise.all(['A', 'B', 'C'].map((n) => person(call, n)));
  await report(people[0]); await report(people[0]); await report(people[1]);
  assert.equal((await call('/find')).clubs.length, 1, 'one person counts once');
  await report(people[2]);
  assert.equal((await call('/find')).clubs.length, 0);
  assert.equal((await call('/admin/list')).status, 403);
  assert.deepEqual((await call('/admin/list', null, admin)).listings.map((l) => [l.blocked, l.reports.length]), [[true, 3]]);
  await call(`${p}/publish`, { on: false }, host); await call(`${p}/publish`, { on: true, city: 'Austin' }, host);
  assert.equal((await call('/find')).clubs.length, 0, 'relisting doesn’t get round it');
  await call('/admin/block', { kind: 'club', code: c.code, on: false }, admin);
  assert.equal((await call('/find')).clubs.length, 1);
});

test('blog, policies and what search engines may keep', async (t) => {
  const { server, call } = await setup(t), get = async (p) => { const r = await fetch(`http://localhost:${server.address().port}${p}`); return [r.status, await r.text()]; };
  const map = (await get('/sitemap.xml'))[1], links = [...map.matchAll(/<loc>https:\/\/example\.com([^<]*)/g)].map((m) => m[1]);
  assert.ok(links.length >= 9);
  for (const l of links) { const [status, html] = await get(l); assert.equal(status, 200, l); assert.ok(!html.includes('noindex'), l); }
  const e = await call('/events', plan);
  for (const l of [`/e/${e.code}`, '/me', '/plan']) assert.ok((await get(l))[1].includes('noindex'), l);
});
