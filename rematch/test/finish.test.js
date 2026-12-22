import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';
import { kmBetween, lookup, suggest } from '../cities.js';
import { addFix, verdict } from '../public/races.js';

const HOUR = 3_600_000, DAY = 24 * HOUR, mail = { mail: { key: 'secret', from: 'Rematch <hi@example.com>', address: '1 Main St, Austin TX', gap: 0 } };
const START = Date.UTC(2027, 0, 9, 9);
const person = async (call, name, email, tz = 'UTC') => { const { me } = await call('/me/create', { name, email, tz }, { 'x-person': '' }); return { 'x-person': `${me.id}.${me.key}` }; };
const codeIn = (l) => l.subject.match(/^\d{6}/)[0];
const RUN = { kind: 'run', name: 'Park 5K', hostName: 'Ann', starts: START + 30 * HOUR, tz: 'UTC', place: 'Park' };
const WORDS = 'I know running has risks, and I accept them for myself today.\n\nSecond part.';

test('email codes: confirm an address, limits, and the key never reaches a page', async (t) => {
  const { call, letters, time } = await setup(t, START, mail);
  letters.length = 0;
  const ann = await person(call, 'Ann', 'Ann@Example.com');
  assert.equal(letters.length, 1);
  assert.deepEqual(letters[0].to, ['ann@example.com']);
  assert.equal(letters[0].sentWith.authorization, 'Bearer secret');
  assert.equal((await call('/me/view', {}, ann)).confirmed, false);
  const good = codeIn(letters[0]), bad = good === '111111' ? '222222' : '111111';
  assert.equal((await call('/me/confirm', { code: bad }, ann)).status, 403);
  assert.equal((await call('/me/confirm', { code: good }, ann)).confirmed, true);
  // Changing the address starts over, and an old code is no use for the new one.
  const moved = await call('/me/edit', { email: 'new@example.com' }, ann);
  assert.equal(moved.confirmed, false);
  assert.equal((await call('/me/confirm', { code: good }, ann)).status, 403);
  time.now += 11 * 60_000;
  assert.match((await call('/me/confirm', { code: codeIn(letters.at(-1)) }, ann)).error, /expired/);
  // Five wrong guesses kill a code, even for the right answer.
  await call('/me/sendcode', {}, ann);
  const c = codeIn(letters.at(-1)), wrong = c === '333333' ? '444444' : '333333';
  for (let i = 0; i < 5; i++) await call('/me/confirm', { code: wrong }, ann);
  assert.equal((await call('/me/confirm', { code: c }, ann)).status, 403);
  // Nobody can fill an inbox.
  letters.length = 0;
  for (let i = 0; i < 9; i++) await call('/me/sendcode', {}, ann);
  assert.ok(letters.length <= 5);
});

test('getting back in by email: same answer for strangers, several accounts, one use', async (t) => {
  const { call, letters } = await setup(t, START, mail);
  await person(call, 'Ann', 'a@example.com'); await person(call, 'Annie', 'a@example.com');
  letters.length = 0;
  const known = await call('/me/recover', { email: 'a@example.com' }, { 'x-person': '' }), unknown = await call('/me/recover', { email: 'nobody@example.com' }, { 'x-person': '' });
  assert.deepEqual(known, unknown);
  assert.deepEqual(letters.map((l) => l.to[0]), ['a@example.com']);
  const code = codeIn(letters[0]), two = await call('/me/recovered', { email: 'a@example.com', code });
  assert.deepEqual(two.choices.map((c) => c.name).sort(), ['Ann', 'Annie']);
  assert.equal(two.me, undefined);
  const got = await call('/me/recovered', { email: 'a@example.com', code, pick: two.choices.find((c) => c.name === 'Ann').code });
  const back = await call('/me/view', {}, { 'x-person': `${got.me.id}.${got.me.key}` });
  assert.equal(back.name, 'Ann'); assert.equal(back.confirmed, true);
  assert.equal((await call('/me/recovered', { email: 'a@example.com', code, pick: two.choices[0].code })).status, 403);
  assert.equal((await call('/me/recovered', { email: 'nobody@example.com', code: '000000' })).status, 403);
});

test('updates go by email only to confirmed people whose phone gets no messages', async (t) => {
  const { call, letters, inbox, at, add, server } = await setup(t, START, mail);
  const ann = await person(call, 'Ann', 'ann@example.com'), ben = await person(call, 'Ben', 'ben@example.com'), cat = await person(call, 'Cat', 'cat@example.com'), annCode = codeIn(letters.at(-3)), benCode = codeIn(letters.at(-2));
  await call('/me/confirm', { code: annCode }, ann); await call('/me/confirm', { code: benCode }, ben);
  const e = await call('/events', RUN, ann), host = { ...ann, 'x-host-key': e.hostKey };
  const b = (await call(`/events/${e.code}/rsvp`, { name: 'Ben', rsvp: 'yes' }, ben)).made;
  await call(`/events/${e.code}/rsvp`, { name: 'Cat', rsvp: 'yes' }, cat);
  assert.equal((await call(`/events/${e.code}`, null, { ...ben, 'x-member': `${b.id}.${b.key}` })).me.emailed, true);
  letters.length = 0;
  await call(`/events/${e.code}/update`, { body: 'Bring <b>water</b>' }, host);
  assert.deepEqual(letters.map((l) => l.to[0]).sort(), ['ann@example.com', 'ben@example.com']); // Cat never confirmed
  const l = letters.find((x) => x.to[0] === 'ben@example.com');
  assert.ok(!l.html.includes('<b>water')); assert.ok(l.text.includes(`https://example.com/e/${e.code}`));
  assert.equal(l.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  // A phone with messages on gets those instead.
  await call(`/events/${e.code}/subscribe`, { ...b, sub: add('ben') }, ben);
  letters.length = 0; inbox.length = 0;
  await call(`/events/${e.code}/update`, { body: 'New gate' }, host);
  assert.deepEqual(letters.map((x) => x.to[0]), ['ann@example.com']); assert.equal(inbox.length, 1);
  // Opening the link only asks. The button turns it off.
  const url = new URL(l.headers['List-Unsubscribe'].slice(1, -1)), base = `http://localhost:${server.address().port}`, path = base + url.pathname + url.search;
  assert.match(await (await fetch(path)).text(), /Turn off these emails/);
  assert.equal((await call('/me/view', {}, ben)).alerts, true);
  assert.equal((await fetch(path.replace(/k=./, 'k=_'), { method: 'POST' })).status, 400);
  assert.equal((await fetch(path, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).status, 200);
  assert.equal((await call('/me/view', {}, ben)).alerts, false);
  // The night before reaches Ann once.
  letters.length = 0;
  await at(START + 10 * HOUR); await at(START + 10 * HOUR + 60_000);
  assert.equal(letters.filter((x) => /tomorrow/.test(x.subject)).length, 1);
});

test('a busy email service: waits, retries, and drops only hopeless ones', async (t) => {
  const { call, letters, post, time, server } = await setup(t, START, mail);
  letters.length = 0; post.status = 429;
  await person(call, 'Ann', 'ann@example.com');
  assert.equal(letters.length, 0);
  post.status = 200; time.now += 3 * 60_000; server.sweep(); await server.settled();
  assert.equal(letters.length, 1);
  post.status = 422; await person(call, 'Ben', 'ben@example.com');
  post.status = 200; time.now += 5 * 60_000; server.sweep(); await server.settled();
  assert.equal(letters.length, 1);
});

test('without an email key nothing changes and nothing is sent', async (t) => {
  const { call, letters, server } = await setup(t);
  const ann = await person(call, 'Ann', 'ann@example.com');
  assert.equal((await call('/me/view', {}, ann)).mail, false);
  assert.equal((await call('/me/recovered', { email: 'ann@example.com', code: '123456' })).status, 403);
  assert.equal(letters.length, 0);
  assert.equal((await call('/admin/news', { subject: 'Hi', body: 'Hello' }, { 'x-admin-key': 'k' })).status, 409);
  assert.match(await (await fetch(`http://localhost:${server.address().port}/`)).text(), /name="mail" content="off"/);
});

test('news: only people who agreed and confirmed, with a way out and an address', async (t) => {
  const { call, letters } = await setup(t, START, mail), admin = { 'x-admin-key': 'k' };
  letters.length = 0;
  const yes = await person(call, 'Yes', 'yes@example.com', 'America/Chicago'), no = await person(call, 'No', 'no@example.com');
  await person(call, 'Later', 'later@example.com', 'America/Chicago');
  await call('/me/confirm', { code: codeIn(letters[0]) }, yes); await call('/me/confirm', { code: codeIn(letters[1]) }, no);
  assert.equal((await call('/admin/desk', null, admin)).readers, 1);
  assert.equal((await call('/admin/news', { subject: 'Hi', body: 'x' })).status, 403);
  letters.length = 0;
  await call('/admin/news', { subject: 'Spring races', body: 'One\n\nTwo', test: 'me@example.com' }, admin);
  assert.equal((await call('/admin/news', { subject: 'Spring races', body: 'One\n\nTwo' }, admin)).people, 1);
  assert.deepEqual(letters.map((l) => l.to[0]), ['me@example.com', 'yes@example.com']);
  assert.ok(letters[1].text.includes('1 Main St')); assert.ok(letters[1].headers['List-Unsubscribe'].includes('t=news'));
  assert.equal((await call('/admin/news', { subject: 'Spring races', body: 'One' }, admin)).status, 409);
});

test('waivers: sign, guests and children, new words, check-in, download', async (t) => {
  const { call, time } = await setup(t);
  const ann = await person(call, 'Ann', 'ann@example.com'), ben = await person(call, 'Ben', 'ben@example.com');
  const e = await call('/events', RUN, ann), host = { ...ann, 'x-host-key': e.hostKey }, p = `/events/${e.code}`;
  const b = (await call(`${p}/rsvp`, { name: 'Ben', rsvp: 'yes', plus: 1 }, ben)).made; // new names can bring people straight away
  await call(`${p}/rsvp`, { ...b, rsvp: 'yes', plus: 1 }, ben);
  assert.equal((await call(`${p}/waiver`, { body: WORDS }, ben)).status, 403);
  assert.equal((await call(`${p}/waiver`, { body: 'short' }, host)).status, 400);
  assert.equal((await call(`${p}/waiver`, { body: WORDS }, host)).status, 200);
  const mine = { ...ben, 'x-member': `${b.id}.${b.key}` }, see = async () => (await call(p, null, mine)).waiver;
  let w = await see();
  assert.equal(w.body, WORDS); assert.equal(w.left, 2);
  time.now = RUN.starts;
  assert.match((await call(`${p}/here`, b, ben)).error, /Sign the waiver/);
  const sign = (more) => call(`${p}/sign`, { ...b, kind: 'me', signer: 'Benjamin Lee', agree: true, adult: true, version: w.version, ...more }, ben);
  assert.equal((await sign({ agree: false })).status, 400);
  assert.equal((await sign({ adult: false })).status, 400);
  assert.equal((await sign({ version: 'old' })).status, 409);
  assert.equal((await sign()).status, 200);
  assert.equal((await sign()).status, 409);
  assert.match((await call(`${p}/here`, b, ben)).error, /Sign the waiver/);
  assert.equal((await sign({ kind: 'child', person: 'Kid Lee' })).status, 400); // not a guardian
  assert.equal((await sign({ kind: 'child', person: 'Kid Lee', guardian: true })).status, 200);
  assert.equal((await sign({ kind: 'adult', signer: 'One Too Many' })).status, 409);
  assert.equal((await call(`${p}/here`, b, ben)).status, 200);
  const list = (await call(`${p}/signatures`, {}, host)).made;
  assert.deepEqual(list.map((s) => [s.kind, s.person, s.signer, s.email]), [['me', 'Benjamin Lee', 'Benjamin Lee', 'ben@example.com'], ['child', 'Kid Lee', 'Benjamin Lee', 'ben@example.com']]);
  assert.equal(list[0].body, WORDS);
  assert.equal((await call(`${p}/signatures`, {}, mine)).status, 403);
  assert.equal(JSON.stringify(await call(p, null, {})).includes('Benjamin Lee'), false);
  // New words need new signatures. The old ones are kept.
  await call(`${p}/waiver`, { body: `${WORDS} More.` }, host);
  w = await see(); assert.equal(w.left, 2);
  assert.equal((await call(`${p}/signatures`, {}, host)).made.length, 2);
  // Someone who leaves takes their row number with them, but not their signature, and the next person starts unsigned.
  await call(`${p}/waiver`, { body: WORDS }, host);
  await call(`${p}/remove`, b, ben);
  const c = (await call(`${p}/rsvp`, { name: 'Cat', rsvp: 'yes' }, ben)).made;
  assert.equal((await call(p, null, { ...ben, 'x-member': `${c.id}.${c.key}` })).waiver.left, 1);
  assert.equal((await call(`${p}/signatures`, {}, host)).made.length, 2);
  assert.equal((await call(`${p}/waiver`, { body: 'x'.repeat(8001) }, host)).status, 400);
});

test('a club waiver covers every run, once per member', async (t) => {
  const { call, at, time } = await setup(t);
  const ann = await person(call, 'Ann', 'ann@example.com'), c = await call('/clubs', { name: 'Runners', place: 'Cafe', weekday: 0, time: '08:00', groups: [], hostName: 'Ann', tz: 'UTC' }, ann);
  const p = `/clubs/${c.code}`, host = { ...ann, 'x-host-key': c.hostKey, 'x-member': `${c.me.id}.${c.me.key}` };
  await call(`${p}/waiver`, { body: WORDS }, host);
  let club = await call(p, null, host);
  assert.equal(club.me.unsigned, 1);
  const run = `/events/${club.run.code}`, g = { id: club.me.guest, key: c.me.key }, w = (await call(run, null, { ...ann, 'x-member': `${g.id}.${g.key}` })).waiver;
  assert.equal((await call(`${run}/waiver`, { body: null }, host)).status, 409);
  assert.equal((await call(`${run}/sign`, { ...g, kind: 'me', signer: 'Ann Lee', agree: true, adult: true, version: w.version }, ann)).status, 200);
  await at(time.now + 3 * DAY);
  club = await call(p, null, host);
  assert.notEqual(`/events/${club.run.code}`, run);
  await call(`${p}/rsvp`, { ...c.me, rsvp: 'yes' }, host);
  assert.equal((await call(p, null, host)).me.unsigned, 0);
  assert.equal((await call(`/events/${club.run.code}/signatures`, {}, host)).made.length, 1);
});

test('finding by distance', async (t) => {
  assert.equal(lookup('Austin, TX').label, 'Austin, TX'); assert.equal(lookup('austin texas').label, 'Austin, TX'); assert.equal(lookup('Portland, Maine').label, 'Portland, ME');
  assert.equal(lookup('Paris').label, 'Paris, France'); assert.equal(lookup('paris, tx').label, 'Paris, TX'); assert.equal(lookup('São Paulo').label, lookup('sao paulo').label); assert.equal(lookup('Nowhereville'), null);
  assert.equal(lookup('London, UK').label.startsWith('London'), true); assert.equal(lookup('St. Louis').label, lookup('saint louis').label);
  assert.ok(suggest('aust').includes('Austin, TX')); assert.deepEqual(suggest('a'), []);
  assert.ok(Math.abs(kmBetween(lookup('Austin, TX'), lookup('Dallas, TX')) - 293) < 15);
  const { call } = await setup(t), card = { address: 'Main gate', lead: 'Ann', phone: '555 0100' };
  const list = async (name, city) => { const e = await call('/events', { ...RUN, name }), h = { 'x-host-key': e.hostKey }; await call(`/events/${e.code}/safety`, card, h); return (await call(`/events/${e.code}/publish`, { on: true, allowed: true, city }, h)).made; };
  assert.equal((await list('Rock run', 'Round Rock, TX')).mapped, true); await list('Dallas dash', 'Dallas, TX'); assert.equal((await list('Odd one', 'Nowhereville')).mapped, false);
  const names = async (qs) => (await call(`/find?${qs}`)).races.map((r) => r.name);
  assert.deepEqual(await names('q=Austin, TX'), ['Rock run']);
  assert.deepEqual(await names('lat=30.27&lon=-97.74&within=80'), ['Rock run']);
  assert.deepEqual(await names('lat=30.27&lon=-97.74&within=400'), ['Rock run', 'Dallas dash']);
  assert.deepEqual(await names('q=odd'), ['Odd one']);
  assert.equal((await names('')).length, 3);
  const r = (await call('/find?lat=30.27&lon=-97.74')).races[0];
  assert.ok(r.km > 10 && r.km < 40); assert.equal(r.lat, undefined);
});

test('GPS distance goes with your own finish', async (t) => {
  const { call, time } = await setup(t), r = await call('/races', { name: '5K', type: 'run', details: '5 km', hostName: 'Ann', device: 'd1' }), h = { 'x-host-key': r.hostKey }, p = `/races/${r.code}`;
  const ben = (await call(`${p}/join`, { name: 'Ben', device: 'd2' })).made;
  await call(`${p}/start`, {}, h); time.now += HOUR;
  const startAt = (await call(p)).startAt;
  await call(`${p}/finish`, { ...r.entry, startAt, gps: 5012.4 });
  await call(`${p}/finish`, { id: ben.id, startAt, gps: 9999 }, h); // the host can't vouch for it
  let done = await call(p);
  assert.deepEqual(done.entries.map((e) => e.gps), [5012, null]);
  await call(`${p}/finish`, { ...ben, startAt, gps: 3100 });
  done = await call(p); assert.equal(done.entries[1].gps, 3100);
  await call(`${p}/undo`, { id: ben.id }, h);
  assert.equal((await call(p)).entries[1].gps, null);
  assert.equal(verdict(5012, 5).ok, true); assert.equal(verdict(3100, 5).ok, false); assert.equal(verdict(null, 5), null); assert.equal(verdict(900, null).ok, null);
});

test('GPS readings: counts running, ignores wobble, vague fixes and jumps', () => {
  const at = (m, s, accuracy = 8) => ({ lat: 30 + m / 111_195, lon: -97, accuracy, at: s * 1000 }), go = (fixes) => fixes.reduce(addFix, { m: 0, last: null });
  const run = go(Array.from({ length: 1001 }, (_, i) => at(i * 3, i)));
  assert.ok(Math.abs(run.m - 3000) < 30, String(run.m));
  assert.equal(go(Array.from({ length: 200 }, (_, i) => at((i % 2) * 4, i))).m, 0);
  assert.equal(go([at(0, 0), at(500, 1), at(3, 2)]).m, 0);
  assert.equal(go([at(0, 0), at(300, 60, 200)]).m, 0);
  assert.ok(go([at(9000, 0), ...Array.from({ length: 101 }, (_, i) => at(i * 3, i + 1))]).m > 250); // a bad first point doesn't stick
});

test('contact form reaches the owner', async (t) => {
  const { call } = await setup(t), admin = { 'x-admin-key': 'k' };
  assert.equal((await call('/contact', { email: 'nope', body: 'Hi' })).status, 400);
  assert.equal((await call('/contact', { email: 'q@example.com', body: 'Hi\nthere' })).status, 200);
  assert.equal((await call('/admin/desk')).status, 403);
  const { messages } = await call('/admin/desk', null, admin);
  assert.equal(messages[0].body, 'Hi\nthere');
  assert.equal((await call('/admin/done', { id: messages[0].id }, admin)).messages.length, 0);
});

test('test message and reminders by email', async (t) => {
  const { call, letters, inbox, add, gone, at } = await setup(t, START, mail);
  const ann = await person(call, 'Ann', 'ann@example.com'), sub = add('ann');
  assert.equal((await call('/me/test', { sub }, ann)).status, 200); assert.equal(inbox[0].title, 'It works!');
  gone.add('ann'); assert.equal((await call('/me/test', { sub }, ann)).status, 502);
  assert.equal((await call('/me/test', { sub: { endpoint: 'https://evil.example/x', keys: sub.keys } }, ann)).status, 400);
  const s = await call('/streaks', { name: 'Us', days: 30, tasks: ['Walk', 'Read'], rule: 'continue', hostName: 'Ann', tz: 'UTC', start: '2027-01-09' }, ann), me = s.member || s.me, p = `/streaks/${s.code}`;
  assert.equal((await call(`${p}/byemail`, { ...me, on: true }, ann)).status, 409);
  await call('/me/confirm', { code: codeIn(letters.findLast((l) => l.to[0] === 'ann@example.com')) }, ann);
  letters.length = 0;
  await at(Date.UTC(2027, 0, 9, 18, 5)); assert.equal(letters.length, 0); // never unasked
  assert.equal((await call(`${p}/byemail`, { ...me, on: true }, ann)).status, 200);
  await at(Date.UTC(2027, 0, 9, 18, 10)); await at(Date.UTC(2027, 0, 9, 18, 11)); assert.equal(letters.length, 1);
});
