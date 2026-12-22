// Invites: one link with the plan, RSVPs, a guest list and updates. Field days add teams, games and points.
import { DAY, Problem, code, hash, holds, addKey, local, text, token, zone, squadsOf, phoneNumber } from './lib.js';
import { RACES, isRace, isRun } from './public/races.js';
import { SIZES, itemsFor } from './public/checklist.js';
import { checkSubscription } from './push.js';
import { lookup } from './cities.js';
import { makeWaivers } from './waivers.js';

// Stands in for the host key when a club has already checked that this person leads it.
export const LEADER = Symbol('leader');
const HOUR = 3_600_000, MAX_GUESTS = 400, MAX_POSTS = 300;
export const COVERS = ['field', 'tug', 'picnic', 'run', 'fitness', 'relay', 'park', 'gym', 'finish', 'crew', 'win', 'xc', 'trail', 'track', 'walk', 'mud', 'tri'];
const TONES = ['bib', 'coral', 'mint', 'sky', 'pink'], KINDS = ['field', ...Object.keys(RACES), 'other'];
export const TEAMS = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Orange'];
// So walkers know they won't be alone.
const RUN_GROUPS = ['Walk', 'Run/walk', 'Easy run', 'Racing it', 'Wheelchair'];
const awake = (mins) => mins >= 420 && mins < 1320;
const points = (teams) => (teams > 2 ? [3, 2, 1] : [3, 1]);
const lines = (v, max, label, n) => {
  const list = (Array.isArray(v) ? v : []).map((x) => text(x, max, label, false)).filter(Boolean);
  if (list.length > n) throw new Problem(400, `Keep it to ${n} lines or fewer.`);
  return list;
};
export const when = (ms, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(ms);

export function makeEvents({ db, q, limit, now, who, push, races, maxRacers, site }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, host_hash TEXT NOT NULL, club_id INTEGER, kind TEXT NOT NULL, name TEXT NOT NULL,
      cover TEXT NOT NULL, tone TEXT NOT NULL, starts INTEGER NOT NULL, tz TEXT NOT NULL, place TEXT NOT NULL, hide INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL, cap INTEGER, legs TEXT NOT NULL DEFAULT '[]', groups TEXT NOT NULL DEFAULT '[]', games TEXT NOT NULL DEFAULT '[]',
      teams INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'plan', race_code TEXT, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS guests (
      id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, member_id INTEGER, name TEXT NOT NULL, keys TEXT NOT NULL,
      rsvp TEXT NOT NULL, plus INTEGER NOT NULL DEFAULT 0, pace TEXT, team INTEGER, here INTEGER NOT NULL DEFAULT 0, host INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, guest_id INTEGER REFERENCES guests(id) ON DELETE CASCADE,
      body TEXT NOT NULL, loud INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS psubs (who TEXT NOT NULL, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, PRIMARY KEY (who, endpoint));
    CREATE TABLE IF NOT EXISTS psent (key TEXT PRIMARY KEY, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS guests_event ON guests(event_id);
    CREATE INDEX IF NOT EXISTS posts_event ON posts(event_id);
    CREATE INDEX IF NOT EXISTS events_club ON events(club_id, starts);
  `);
  // Databases made before checklists, safety cards and named plus-ones.
  for (const [table, column, type] of [['events', 'size', 'TEXT'], ['events', 'todo', "TEXT NOT NULL DEFAULT '[]'"], ['events', 'safety', 'TEXT'], ['events', 'score', 'INTEGER NOT NULL DEFAULT 5'], ['events', 'public', 'INTEGER NOT NULL DEFAULT 0'], ['events', 'blocked', 'INTEGER NOT NULL DEFAULT 0'], ['events', 'city', "TEXT NOT NULL DEFAULT ''"], ['events', 'waiver', 'TEXT'], ['events', 'lat', 'REAL'], ['events', 'lon', 'REAL'], ['guests', 'sos', 'TEXT'], ['guests', 'names', "TEXT NOT NULL DEFAULT '[]'"]]) {
    if (!q(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
  const waivers = makeWaivers({ db, q, now });
  const read = (r) => r && { ...r, todo: JSON.parse(r.todo), safety: r.safety && JSON.parse(r.safety), legs: JSON.parse(r.legs), groups: JSON.parse(r.groups), games: JSON.parse(r.games) };
  const find = (c) => {
    const e = read(q('SELECT * FROM events WHERE code = ?').get(c));
    if (!e) throw new Problem(404, 'We can’t find that invite. Check the link.');
    return e;
  };
  const isHost = (e, req) => req === LEADER || holds(e.host_hash, req.headers['x-host-key']);
  const needHost = (e, req) => { if (!isHost(e, req)) throw new Problem(403, 'Only the host can do that.'); };
  const owns = (g, key) => holds(g.keys, key);
  const guestOf = (e, id) => {
    const g = q('SELECT * FROM guests WHERE id = ? AND event_id = ?').get(Number(id) || 0, e.id);
    if (!g) throw new Problem(404, 'That guest is no longer on the list.');
    return g;
  };
  const mine = (e, b) => {
    const g = guestOf(e, b.id);
    if (!owns(g, b.key)) throw new Problem(403, 'This phone isn’t linked to that name. RSVP again.');
    return g;
  };
  const guests = (e) => q('SELECT * FROM guests WHERE event_id = ? ORDER BY host DESC, at, id').all(e.id);
  // Everyone who is going, as start-list names. A plus-one without a name is "Ben’s guest", and repeats get a number.
  function lineup(e) {
    const used = new Set(), out = [];
    const add = (name, squad, extra = '') => {
      let label = name;
      for (let n = 2; used.has(label.toLowerCase()); n++) { const end = extra && n === 2 ? ` (${extra})` : ` ${n}`; label = `${[...name].slice(0, 30 - end.length).join('')}${end}`; }
      used.add(label.toLowerCase());
      out.push({ name: label, squad });
    };
    const yes = guests(e).filter((g) => g.rsvp === 'yes');
    const team = (g) => (e.kind === 'xc' ? g.pace : null);
    for (const g of yes) add(g.name, team(g)); // first, so nobody loses their own name to a plus-one
    for (const g of yes) {
      const names = JSON.parse(g.names), who = [...g.name].slice(0, 12).join('');
      for (let i = 0; i < g.plus; i++) if (names[i]) add(names[i], team(g), who); else add(`${[...g.name].slice(0, 20).join('')}’s guest`, team(g));
    }
    return out;
  }
  // Runs a change, then carries it over to a race that is already open.
  function synced(e, change) {
    if (!e.race_code || e.kind === 'relay') return change();
    const before = lineup(e), made = change();
    races.sync(e.race_code, before, lineup(e));
    return made;
  }
  const heads = (e, except = 0) => q("SELECT COALESCE(SUM(1 + plus), 0) n FROM guests WHERE event_id = ? AND rsvp = 'yes' AND id <> ?").get(e.id, except).n;

  // ---------- Push, shared with clubs. "who" is g<id> for a guest or m<id> for a club member. ----------
  // Someone whose phone gets no messages hears by email instead, unless it's small talk.
  const pending = new Set(), kindOf = (to) => (to[0] === 'm' ? 'club' : 'event');
  const emailable = (to) => who.emailable(kindOf(to), Number(to.slice(1)));
  function tell(to, title, body, url, tag, small = false) {
    const phones = q('SELECT * FROM psubs WHERE who = ?').all(to), email = () => { if (!small) who.alert(kindOf(to), Number(to.slice(1)), { title, body, url }); };
    if (!phones.length) return email();
    for (const s of phones) {
      const job = push.send(s, { title, body, url, tag }).then((r) => {
        if (r !== 'gone') return;
        q('DELETE FROM psubs WHERE who = ? AND endpoint = ?').run(to, s.endpoint);
        if (!q('SELECT 1 FROM psubs WHERE who = ?').get(to)) email();
      }).finally(() => pending.delete(job));
      pending.add(job);
    }
  }
  const once = (key) => q('INSERT OR IGNORE INTO psent (key, at) VALUES (?,?)').run(key, now()).changes > 0;
  function subscribe(who, sub, hello) {
    const s = checkSubscription(sub);
    const fresh = q('INSERT INTO psubs (who, endpoint, p256dh, auth) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth WHERE p256dh <> excluded.p256dh').run(who, s.endpoint, s.p256dh, s.auth).changes;
    q('DELETE FROM psubs WHERE who = ? AND rowid NOT IN (SELECT rowid FROM psubs WHERE who = ? ORDER BY rowid DESC LIMIT 5)').run(who, who);
    if (fresh && hello) tell(who, ...hello);
  }
  const link = (e) => `/e/${e.code}`;
  // One phone can follow a run as a club member and as a guest, so members are reached through one of them only.
  const phoned = (to) => !!q('SELECT 1 FROM psubs WHERE who = ?').get(to), reach = (g) => (g.member_id && !phoned(`g${g.id}`) && (phoned(`m${g.member_id}`) || (!emailable(`g${g.id}`) && emailable(`m${g.member_id}`))) ? `m${g.member_id}` : `g${g.id}`);
  const coming = (e) => guests(e).filter((g) => g.rsvp !== 'no');
  const blast = (e, title, body, except) => { for (const g of coming(e)) if (g.id !== except) tell(reach(g), title, body, link(e), `${e.code}:update`); };

  const isDone = (e, id) => e.todo.includes(id) || (id === 'card' && !!e.safety) || (id === 'waiver' && !!e.waiver);
  function sweep() {
    // Emergency contacts have done their job a month after the event.
    q('UPDATE guests SET sos = NULL WHERE sos IS NOT NULL AND event_id IN (SELECT id FROM events WHERE starts < ?)').run(now() - 30 * 86_400_000);
    for (const row of q("SELECT * FROM events WHERE status <> 'cancelled' AND starts BETWEEN ? AND ?").all(now() - HOUR, now() + 2 * DAY)) {
      const e = read(row), t = local(e.tz, now()), day = local(e.tz, e.starts).today, left = e.starts - now();
      const eve = t.today < day && Date.parse(day) - Date.parse(t.today) === DAY && t.mins >= 1080 && t.mins < 1200, soon = left > 0 && left <= HOUR;
      if (!eve && !soon) continue;
      for (const g of coming(e)) {
        if (!once(`${e.id}:${reach(g)}:${eve ? 'eve' : 'soon'}`)) continue;
        if (eve) tell(reach(g), `${e.name} is tomorrow`, `${when(e.starts, e.tz)}${e.place ? ` at ${e.place}` : ''}. ${g.rsvp === 'maybe' ? 'Still a maybe? Time to pick.' : 'Lay your kit out tonight.'}`, link(e), `${e.code}:soon`);
        else tell(reach(g), `${e.name} starts soon`, e.place ? `See you at ${e.place}.` : 'See you there.', link(e), `${e.code}:soon`, true);
      }
    }
    // Tell the host, once a morning at most, when something on the checklist is due.
    for (const row of q("SELECT * FROM events WHERE status = 'plan' AND size IS NOT NULL AND starts > ?").all(now())) {
      const e = read(row), t = local(e.tz, now());
      if (t.mins < 600 || t.mins >= 660) continue;
      const left = Math.round((Date.parse(local(e.tz, e.starts).today) - Date.parse(t.today)) / DAY), due = itemsFor(e.kind, e.size).filter((x) => x.days === left && !isDone(e, x.id));
      const host = due.length && guests(e).find((g) => g.host);
      if (host && once(`${e.id}:todo:${t.today}`)) tell(`g${host.id}`, due.length === 1 ? due[0].title : `${due.length} things to do for ${e.name}`, due.length === 1 ? due[0].why : due.map((x) => x.title).join('. '), link(e), `${e.code}:todo`);
    }
    q("DELETE FROM psent WHERE at < ?").run(now() - 60 * DAY);
    q("DELETE FROM psubs WHERE who LIKE 'g%' AND CAST(substr(who, 2) AS INTEGER) NOT IN (SELECT id FROM guests)").run();
  }

  // ---------- View ----------
  function view(e, req) {
    const [id, key] = String(req.headers['x-member'] || '').split('.'), list = guests(e), host = isHost(e, req);
    const me = list.find((g) => g.id === Number(id) && owns(g, key)), seesPlace = !e.hide || host || (me && me.rsvp !== 'no');
    const award = points(e.teams), race = e.race_code && q('SELECT status FROM races WHERE code = ?').get(e.race_code);
    const club = e.club_id && q('SELECT code, name FROM clubs WHERE id = ?').get(e.club_id);
    // Until you answer, you see how many are going, not who. The guest list, the chat and the race open up once you're going or a maybe.
    const inside = host || (me && me.rsvp !== 'no'), shown = inside ? list : list.filter((g) => g.host || g === me), faces = who.faces('event', shown.map((g) => g.id));
    return {
      host, code: e.code, kind: e.kind, name: e.name, cover: e.cover, tone: e.tone, starts: e.starts, tz: e.tz, place: seesPlace ? e.place : '', hidden: !!e.hide, details: e.details, cap: e.cap,
      groups: e.groups, score: e.score, legs: e.legs, status: e.status, going: heads(e), club: club ? { code: club.code, name: club.name } : null, race: race && inside ? { code: e.race_code, status: race.status } : null,
      by: list.find((g) => g.host)?.name ?? null,
      public: !!e.public, blocked: host && !!e.blocked, city: e.city, inside: !!inside, guests: shown.map((g) => ({ ...(host && g.sos && { sos: JSON.parse(g.sos) }), ...(host && e.waiver && g.rsvp === 'yes' && { unsigned: waivers.left(e, g) }), id: g.id, name: g.name, face: faces.get(g.id), rsvp: g.rsvp, plus: g.plus, names: JSON.parse(g.names), pace: g.pace, team: g.team, here: !!g.here, host: !!g.host })),
      // The safety card has a phone number on it, so only people who are coming see it.
      safety: host || (me && me.rsvp !== 'no') ? e.safety : null,
      ...(host && { size: e.size, room: maxRacers, todo: itemsFor(e.kind, e.size).map((x) => ({ ...x, done: isDone(e, x.id) })) }),
      waiver: e.waiver ? { body: e.waiver, version: waivers.version(e.waiver), mine: me ? waivers.signed(e, me) : [], left: me ? waivers.left(e, me) : 0 } : null, ...(host && { signedBefore: waivers.any(e) }),
      games: e.games, teams: Array.from({ length: e.teams }, (_, i) => ({ name: TEAMS[i], points: e.games.reduce((n, g) => n + (g.order ? award[g.order.indexOf(i)] ?? 0 : 0), 0) })),
      posts: q('SELECT p.id, p.body, p.loud, p.at, p.guest_id guest, g.name FROM posts p LEFT JOIN guests g ON g.id = p.guest_id WHERE p.event_id = ? ORDER BY p.id DESC LIMIT 60').all(inside ? e.id : 0).map((p) => ({ ...p, loud: !!p.loud })),
      me: me ? { id: me.id, name: me.name, rsvp: me.rsvp, plus: me.plus, names: JSON.parse(me.names), pace: me.pace, team: me.team, here: !!me.here, sos: !!me.sos, emailed: emailable(reach(me)) } : null,
    };
  }

  // ---------- Making and changing ----------
  function plan(b, old) {
    const pick = (v, list, fallback) => (list.includes(v) ? v : fallback), starts = Number(b.starts);
    if (!(starts > now() - DAY && starts < now() + 730 * DAY)) throw new Problem(400, 'Pick a date in the next two years.');
    const cap = b.cap == null || b.cap === '' ? null : Number(b.cap);
    if (cap !== null && (!Number.isInteger(cap) || cap < 2 || cap > maxRacers)) throw new Problem(400, `Set the limit between 2 and ${maxRacers} people.`);
    return { name: text(b.name, 60, 'a name'), starts, cap, place: text(b.place, 120, 'the place', false), details: text(b.details, 600, 'the details', false), hide: b.hide === true ? 1 : 0,
      cover: pick(b.cover, COVERS, old?.cover || 'picnic'), tone: pick(b.tone, TONES, old?.tone || 'bib') };
  }
  const gameList = (v) => {
    const games = (Array.isArray(v) ? v : []).map((g) => ({ name: text(g?.name, 60, 'each game', false), how: text(g?.how, 200, 'how to play', false), order: null })).filter((g) => g.name);
    if (!games.length || games.length > 20) throw new Problem(400, 'Pick between 1 and 20 games.');
    return games;
  };
  // Also used by clubs, which make one of these each week.
  function insert(o) {
    const c = code();
    q(`INSERT INTO events (code, host_hash, club_id, kind, name, cover, tone, starts, tz, place, hide, details, cap, legs, groups, games, teams, safety, waiver, score, created)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(c, o.host_hash, o.club_id ?? null, o.kind, o.name, o.cover, o.tone, o.starts, o.tz, o.place, o.hide, o.details, o.cap,
      JSON.stringify(o.legs || []), JSON.stringify(o.groups || []), JSON.stringify(o.games || []), o.teams || 0, o.safety ? JSON.stringify(o.safety) : null, o.waiver ?? null, o.score ?? 5, now());
    return find(c);
  }
  function addGuest(e, { name, keys, rsvp, plus = 0, names = '[]', sos = null, pace = null, host = 0, member = null }) {
    if (q('SELECT COUNT(*) n FROM guests WHERE event_id = ?').get(e.id).n >= MAX_GUESTS) throw new Problem(409, `This guest list is full (${MAX_GUESTS} max).`);
    return Number(q('INSERT INTO guests (event_id, member_id, name, keys, rsvp, plus, names, sos, pace, host, at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(e.id, member, name, keys, rsvp, plus, names, sos, pace, host, now()).lastInsertRowid);
  }
  function create(b, req) {
    who.need(req);
    limit(req, 'create', 30, 3_600_000);
    if (!KINDS.includes(b.kind)) throw new Problem(400, 'Pick what you’re planning.');
    const o = plan(b), hostName = text(b.hostName, 30, 'your name'), tz = zone(b.tz), teams = b.kind === 'field' ? Number(b.teams) : 0;
    if (b.kind === 'field' && !(Number.isInteger(teams) && teams >= 2 && teams <= TEAMS.length)) throw new Problem(400, `Pick between 2 and ${TEAMS.length} teams.`);
    const legs = b.kind === 'fitness' ? lines(b.legs, 60, 'each part', 24) : [];
    if (legs.length === 1) throw new Problem(400, 'List at least 2 parts, one per line.');
    const hostKey = token(), key = token();
    db.exec('BEGIN');
    try {
      const e = insert({ ...o, host_hash: hash(hostKey), kind: b.kind, tz, teams, legs, groups: b.kind === 'xc' ? squadsOf(b).squads : isRun(b.kind) ? RUN_GROUPS : [], score: squadsOf(b).score, games: b.kind === 'field' ? gameList(b.games) : [] });
      const id = addGuest(e, { name: hostName, keys: hash(key), rsvp: 'yes', host: 1 });
      who.link('event', id, e.code, req);
      who.hosts('event', e.code, req);
      db.exec('COMMIT');
      return { code: e.code, hostKey, me: { id, key } };
    } catch (err) { db.exec('ROLLBACK'); throw err; }
  }

  const sizes = (e) => {
    const n = Array(e.teams).fill(0);
    for (const g of guests(e)) if (g.team != null && g.rsvp === 'yes') n[g.team] += 1 + g.plus;
    return n;
  };
  const smallest = (n) => n.indexOf(Math.min(...n));
  function answer(e, g, b) {
    if (e.status === 'cancelled') throw new Problem(409, 'This one was cancelled.');
    if (!['yes', 'maybe', 'no'].includes(b.rsvp)) throw new Problem(400, 'Pick going, maybe or can’t go.');
    const plus = b.rsvp === 'yes' ? Number(b.plus) || 0 : 0;
    if (!Number.isInteger(plus) || plus < 0 || plus > 5) throw new Problem(400, 'You can bring up to 5 people.');
    const max = e.cap || maxRacers;
    if (b.rsvp === 'yes' && heads(e, g?.id) + 1 + plus > max) throw new Problem(409, heads(e, g?.id) >= max ? 'It’s full. Pick “Maybe” and the host will see you’re keen.' : 'There isn’t room for that many.');
    // Left out means unchanged, so tapping "Going" again doesn't wipe the names.
    const names = (Array.isArray(b.names) ? b.names.map((n) => text(n, 30, 'a name', false)) : JSON.parse(g?.names ?? '[]')).slice(0, plus);
    // Strangers' races need more care: a yes comes with someone to call and an "I know the risks".
    let sos = g?.sos ?? null;
    if (e.public && b.rsvp === 'yes' && !sos && !g?.host) {
      if (b.risk !== true) throw new Problem(400, 'Tick the box about the risks to join.');
      sos = JSON.stringify({ name: text(b.sosName, 40, 'an emergency contact'), phone: phoneNumber(b.sosPhone, 'their phone number', true), at: now() });
    }
    return { rsvp: b.rsvp, plus, sos, names: JSON.stringify(names), pace: e.groups.includes(b.pace) ? b.pace : null };
  }
  function settle(e, id, before) {
    const g = guestOf(e, id);
    if (g.rsvp !== 'yes') q('UPDATE guests SET team = NULL, here = 0 WHERE id = ?').run(id);
    else if (g.team == null && guests(e).some((x) => x.team != null)) q('UPDATE guests SET team = ? WHERE id = ?').run(smallest(sizes(e)), id);
    const host = guests(e).find((x) => x.host);
    if (host && host.id !== id && g.rsvp === 'yes' && before !== 'yes' && awake(local(e.tz, now()).mins) && once(`${e.id}:rsvp:${id}`)) {
      tell(`g${host.id}`, `${g.name} is coming`, `${heads(e)} going to ${e.name}.`, link(e), `${e.code}:rsvp`, true);
    }
  }
  // Someone RSVPs from their club page: same key, no second sign-up.
  const memberRsvp = (e, member, b, req) => synced(e, () => memberAnswer(e, member, b, req));
  function memberAnswer(e, member, b, req) {
    let g = q('SELECT * FROM guests WHERE event_id = ? AND (member_id = ? OR (member_id IS NULL AND lower(name) = lower(?)))').get(e.id, member.id, member.name);
    if (g && g.member_id !== member.id) who.guard('event', g.id, req);
    const a = answer(e, g, b), before = g?.rsvp;
    if (g) q('UPDATE guests SET member_id = ?, keys = ?, rsvp = ?, plus = ?, names = ?, pace = ? WHERE id = ?').run(member.id, [...new Set([...g.keys.split(','), ...member.keys.split(',')])].slice(-12).join(','), a.rsvp, a.plus, a.names, a.pace, g.id);
    else g = { id: addGuest(e, { ...a, name: member.name, keys: member.keys, member: member.id }) };
    who.follow('club', member.id, 'event', g.id, e.code);
    settle(e, g.id, before);
    return g.id;
  }

  function reply(e, b, req) {
    let g = b.id ? mine(e, b) : null, key;
    if (!g) {
      who.need(req);
      const name = text(b.name, 30, 'your name'), known = q('SELECT * FROM guests WHERE event_id = ? AND lower(name) = lower(?)').get(e.id, name);
      if (known && b.claim !== true) throw new Problem(409, 'That name is already on the list.');
      if (known) who.guard('event', known.id, req);
      const a = answer(e, known, b);
      key = token();
      if (known) {
        q('UPDATE guests SET keys = ? WHERE id = ?').run(addKey(known.keys, key), known.id);
        g = known;
        who.link('event', known.id, e.code, req);
      } else {
        const id = addGuest(e, { ...a, name, keys: hash(key) });
        who.link('event', id, e.code, req);
        settle(e, id);
        return { id, key };
      }
    }
    const a = answer(e, g, b);
    q('UPDATE guests SET rsvp = ?, plus = ?, names = ?, sos = ?, pace = ? WHERE id = ?').run(a.rsvp, a.plus, a.names, a.sos, a.pace, g.id);
    settle(e, g.id, g.rsvp);
    return { id: g.id, key };
  }

  const actions = {
    rsvp(e, b, req) {
      limit(req, 'join', 400, 600_000);
      return synced(e, () => reply(e, b, req));
    },
    comment(e, b, req) {
      limit(req, 'comment', 30, 600_000);
      const g = mine(e, b), body = text(b.body, 280, 'a message');
      if (q('SELECT COUNT(*) n FROM posts WHERE event_id = ?').get(e.id).n >= MAX_POSTS) throw new Problem(409, 'This chat is full.');
      q('INSERT INTO posts (event_id, guest_id, body, at) VALUES (?,?,?,?)').run(e.id, g.id, body, now());
    },
    update(e, b, req) {
      needHost(e, req);
      limit(req, 'update', 20, 3_600_000);
      const body = text(b.body, 280, 'an update');
      q('INSERT INTO posts (event_id, body, loud, at) VALUES (?,?,1,?)').run(e.id, body, now());
      blast(e, e.name, body);
    },
    unpost(e, b, req) {
      const p = q('SELECT * FROM posts WHERE id = ? AND event_id = ?').get(Number(b.post) || 0, e.id);
      if (!p) return;
      if (!isHost(e, req) && !(p.guest_id && p.guest_id === mine(e, b).id)) throw new Problem(403, 'You can only delete your own.');
      q('DELETE FROM posts WHERE id = ?').run(p.id);
    },
    edit(e, b, req) {
      needHost(e, req);
      const o = plan(b, e), said = [];
      if (o.starts !== e.starts) said.push(`New time: ${when(o.starts, e.tz)}`);
      // Never give away a hidden address in a post everyone can read.
      if (o.place !== e.place && o.place) said.push(o.hide ? 'The place changed. Open the invite to see it' : `New place: ${o.place}`);
      q('UPDATE events SET name = ?, starts = ?, cap = ?, place = ?, details = ?, hide = ?, cover = ?, tone = ? WHERE id = ?').run(o.name, o.starts, o.cap, o.place, o.details, o.hide, o.cover, o.tone, e.id);
      if (e.kind === 'xc' && !e.race_code && b.squads) {
        const { squads, score } = squadsOf(b);
        q('UPDATE events SET groups = ?, score = ? WHERE id = ?').run(JSON.stringify(squads), score, e.id);
        for (const g of guests(e)) if (g.pace && !squads.includes(g.pace)) q('UPDATE guests SET pace = NULL WHERE id = ?').run(g.id);
      }
      if (said.length) {
        const body = `${said.join('. ')}.`;
        q('INSERT INTO posts (event_id, body, loud, at) VALUES (?,?,1,?)').run(e.id, body, now());
        q("DELETE FROM psent WHERE key LIKE ? OR key LIKE ?").run(`${e.id}:%:eve`, `${e.id}:%:soon`);
        blast(e, `${o.name} changed`, body);
      }
    },
    cancel(e, b, req) {
      needHost(e, req);
      if (e.status === 'cancelled') return;
      q("UPDATE events SET status = 'cancelled' WHERE id = ?").run(e.id);
      blast(e, `${e.name} is cancelled`, when(e.starts, e.tz));
    },
    here(e, b) {
      const g = mine(e, b);
      if (g.rsvp !== 'yes') throw new Problem(409, 'RSVP first.');
      if (now() < e.starts - 2 * HOUR || now() > e.starts + 12 * HOUR) throw new Problem(409, 'You can check in on the day, from two hours before.');
      if (b.on !== false && waivers.left(e, g)) throw new Problem(409, 'Sign the waiver first.');
      q('UPDATE guests SET here = ? WHERE id = ?').run(b.on === false ? 0 : 1, g.id);
    },
    teams(e, b, req) {
      needHost(e, req);
      if (e.kind !== 'field') throw new Problem(409, 'This event has no teams.');
      q('UPDATE guests SET team = NULL WHERE event_id = ?').run(e.id);
      const n = Array(e.teams).fill(0);
      for (const g of guests(e).filter((x) => x.rsvp === 'yes').map((g) => [Math.random(), g]).sort((a, c) => c[1].plus - a[1].plus || a[0] - c[0]).map((x) => x[1])) {
        const team = smallest(n);
        n[team] += 1 + g.plus;
        q('UPDATE guests SET team = ? WHERE id = ?').run(team, g.id);
      }
    },
    move(e, b, req) {
      needHost(e, req);
      const g = guestOf(e, b.guest), team = Number(b.team);
      if (g.rsvp !== 'yes' || !Number.isInteger(team) || team < 0 || team >= e.teams) throw new Problem(400, 'Pick a team.');
      q('UPDATE guests SET team = ? WHERE id = ?').run(team, g.id);
    },
    games(e, b, req) {
      needHost(e, req);
      if (e.kind !== 'field' || e.games.some((g) => g.order)) throw new Problem(409, 'Results are in, so the games are locked.');
      q('UPDATE events SET games = ? WHERE id = ?').run(JSON.stringify(gameList(b.games)), e.id);
    },
    result(e, b, req) {
      needHost(e, req);
      const game = Number.isInteger(b.game) && e.games[b.game];
      if (e.kind !== 'field' || !game || e.status === 'cancelled') throw new Problem(400, 'Pick a game.');
      if (b.order !== null && !(Array.isArray(b.order) && b.order.length === e.teams && [...b.order].sort().every((t, i) => t === i))) throw new Problem(400, 'Put every team in order.');
      game.order = b.order;
      q('UPDATE events SET games = ?, status = ? WHERE id = ?').run(JSON.stringify(e.games), e.games.every((g) => g.order) ? 'done' : e.games.some((g) => g.order) ? 'running' : 'plan', e.id);
    },
    // Everyone who is going lands on the start list, ready to pick up their own name.
    race(e, b, req) {
      needHost(e, req);
      if (!isRace(e.kind) || e.status === 'cancelled') throw new Problem(409, 'This event has no race.');
      if (e.race_code && q('SELECT 1 FROM races WHERE code = ?').get(e.race_code)) return { code: e.race_code };
      const r = races.open({ name: e.name, type: e.kind, details: e.details.slice(0, 300), place: e.hide ? '' : e.place.slice(0, 100), legs: e.legs, ...(e.kind === 'xc' && { squads: e.groups, score: e.score }), starts: e.starts > now() - DAY ? e.starts : null, racing: false, device: b.device }, e.kind === 'relay' ? [] : lineup(e), req);
      q('UPDATE events SET race_code = ? WHERE id = ?').run(r.code, e.id);
      blast(e, 'The start line is open', `Open ${e.name} and head to the start.`, b.id);
      return { code: r.code, hostKey: r.hostKey };
    },
    // Links this phone to its racer on the way to the start line, so nobody types their name twice.
    bib(e, b, req) {
      const g = mine(e, b);
      if (!e.race_code || e.kind === 'relay' || g.rsvp !== 'yes') return null;
      return races.claim(e.race_code, g.name, text(b.device, 40, 'a device id'), req);
    },
    // Puts it in the directory, where strangers can join. That takes a safety card, a city and the host's word that it's allowed.
    publish(e, b, req) {
      needHost(e, req);
      if (b.on !== true) return void q('UPDATE events SET public = 0 WHERE id = ?').run(e.id);
      who.need(req);
      if (e.club_id) throw new Problem(409, 'List the club instead. Its runs come with it.');
      if (e.status === 'cancelled' || e.starts < now()) throw new Problem(409, 'Only an upcoming event can be public.');
      if (!e.safety) throw new Problem(409, 'Fill in the safety card first.');
      if (b.allowed !== true) throw new Problem(400, 'Confirm that you’re allowed to hold it there.');
      const city = text(b.city, 60, 'the city'), at = lookup(city);
      q("UPDATE events SET public = 1, city = ?, lat = ?, lon = ?, size = COALESCE(size, 'public') WHERE id = ?").run(city, at?.lat ?? null, at?.lon ?? null, e.id);
      return { mapped: !!at };
    },
    size(e, b, req) {
      needHost(e, req);
      if (!Object.hasOwn(SIZES, b.size)) throw new Problem(400, 'Pick a size.');
      q('UPDATE events SET size = ? WHERE id = ?').run(b.size, e.id);
    },
    todo(e, b, req) {
      needHost(e, req);
      if (!itemsFor(e.kind, 'public').some((x) => x.id === b.item)) throw new Problem(400, 'That isn’t on the list.');
      q('UPDATE events SET todo = ? WHERE id = ?').run(JSON.stringify(b.on ? [...new Set([...e.todo, b.item])] : e.todo.filter((x) => x !== b.item)), e.id);
    },
    safety(e, b, req) {
      needHost(e, req);
      const card = { address: text(b.address, 160, 'the exact address'), lead: text(b.lead, 40, 'who’s in charge'), phone: phoneNumber(b.phone, 'their phone number', true), aed: text(b.aed, 160, 'the nearest AED', false), shelter: text(b.shelter, 160, 'the shelter', false), number: phoneNumber(b.number || '911', 'the emergency number', true) };
      q('UPDATE events SET safety = ? WHERE id = ?').run(JSON.stringify(card), e.id);
    },
    // The host's own waiver, or none. New words need new signatures, so everyone coming is told.
    waiver(e, b, req) {
      needHost(e, req);
      if (e.club_id && req !== LEADER) throw new Problem(409, 'Set the waiver on the club page. It covers every run.');
      const body = b.body === null ? null : waivers.words(b.body), before = waivers.any(e);
      if (body === e.waiver) return;
      q('UPDATE events SET waiver = ? WHERE id = ?').run(body, e.id);
      if (!body || e.status === 'cancelled') return;
      const said = before ? 'The waiver changed. Please read and sign it again.' : 'There’s a waiver to sign before you check in.';
      q('INSERT INTO posts (event_id, body, loud, at) VALUES (?,?,1,?)').run(e.id, said, now());
      blast(e, e.name, said, guests(e).find((g) => g.host)?.id);
    },
    sign(e, b, req) {
      limit(req, 'join', 400, 600_000);
      const p = who.need(req), g = mine(e, b);
      if (g.rsvp !== 'yes') throw new Problem(409, 'RSVP first.');
      waivers.sign(e, g, b, p.email);
    },
    signatures(e, b, req) { needHost(e, req); return waivers.all(e); },
    subscribe(e, b) {
      const g = mine(e, b);
      subscribe(`g${g.id}`, b.sub, b.hello === true && ['Coach Rewind here!', `I’ll tell you if ${e.name} changes, and remind you the night before.`, link(e), `${e.code}:hello`]);
    },
    unsubscribe(e, b) { q('DELETE FROM psubs WHERE who = ? AND endpoint = ?').run(`g${mine(e, b).id}`, String(b.endpoint)); },
    remove(e, b, req) {
      const g = guestOf(e, b.guest ?? b.id);
      if (!owns(g, b.key)) needHost(e, req);
      if (g.host) throw new Problem(409, 'The host can’t leave their own event. Cancel it instead.');
      synced(e, () => q('DELETE FROM guests WHERE id = ?').run(g.id));
    },
    delete(e, b, req) { needHost(e, req); q('DELETE FROM events WHERE id = ?').run(e.id); },
  };

  // A calendar file, so the date lands in the calendar people already use.
  function ics(e) {
    const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''), safe = (s) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
    const url = `${site}${link(e)}`, fold = (l) => { let out = '', n = 0; for (const c of l) { const b = Buffer.byteLength(c); if (n + b > 73) { out += '\r\n '; n = 1; } out += c; n += b; } return out; };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rematch//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${e.code}@rematch`, `DTSTAMP:${stamp(now())}`, `DTSTART:${stamp(e.starts)}`, `DTEND:${stamp(e.starts + 2 * HOUR)}`,
      `SUMMARY:${safe(e.name)}`, !e.hide && e.place && `LOCATION:${safe(e.place)}`, `DESCRIPTION:${safe(`${e.details ? `${e.details}\n` : ''}${e.hide ? 'The address is on the invite: ' : ''}${url}`)}`, `URL:${url}`, e.status === 'cancelled' && 'STATUS:CANCELLED',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].filter((l) => l !== false).map(fold).join('\r\n');
  }
  const stats = () => ({
    eventsCreated: q('SELECT COUNT(*) n FROM events WHERE club_id IS NULL').get().n,
    eventsWithFiveGoing: q("SELECT COUNT(*) n FROM events e WHERE club_id IS NULL AND (SELECT COUNT(*) FROM guests g WHERE g.event_id = e.id AND g.rsvp = 'yes') >= 5").get().n,
  });
  for (const e of q("SELECT id, city FROM events WHERE public = 1 AND lat IS NULL AND city <> ''").all()) { const at = lookup(e.city); if (at) q('UPDATE events SET lat = ?, lon = ? WHERE id = ?').run(at.lat, at.lon, e.id); }
  return { find, view, create, insert, actions, sweep, ics, stats, memberRsvp, subscribe, tell, emailable, waivers, once, read, settled: () => Promise.all(pending) };
}
