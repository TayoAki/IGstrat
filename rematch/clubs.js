// Run clubs: one permanent page. Each week's run is made for you as an invite, and turning up is counted.
import { DAY, Problem, code, hash, holds, addKey, local, text, token, zone } from './lib.js';
import { LEADER, when } from './events.js';
import { lookup } from './cities.js';

const HOUR = 3_600_000;
// Everything is free in beta. A paid plan for bigger clubs would lower this and check the plan in add().
const MAX_MEMBERS = 500;
const BADGES = [1, 5, 10, 25, 50, 100, 200];
export const EMBLEMS = ['medal', 'star', 'flame', 'trophy', 'heart', 'zap'];

// The next time it is this weekday and time in this zone, after a moment.
export function nextSlot(tz, weekday, time, after) {
  const [h, m] = time.split(':').map(Number), from = Date.parse(local(tz, after).today);
  for (let i = 0; i < 9; i++) {
    const day = from + i * DAY;
    if (new Date(day).getUTCDay() !== weekday) continue;
    const wanted = day + h * HOUR + m * 60_000;
    let at = wanted;
    // Twice, so a clock change between the guess and the answer is caught.
    for (let k = 0; k < 2; k++) { const l = local(tz, at); at += wanted - (Date.parse(l.today) + l.mins * 60_000); }
    if (at > after) return at;
  }
  throw new Error('no slot');
}

export function makeClubs({ db, q, limit, now, who, events }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clubs (
      id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, host_hash TEXT NOT NULL, name TEXT NOT NULL, about TEXT NOT NULL, place TEXT NOT NULL,
      weekday INTEGER NOT NULL, time TEXT NOT NULL, tz TEXT NOT NULL, distance TEXT NOT NULL, groups TEXT NOT NULL, tone TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS clubbers (
      id INTEGER PRIMARY KEY, club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE, name TEXT NOT NULL, keys TEXT NOT NULL, pace TEXT, host INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS clubposts (id INTEGER PRIMARY KEY, club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE, body TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS awards (
      id INTEGER PRIMARY KEY, club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE, member_id INTEGER NOT NULL REFERENCES clubbers(id) ON DELETE CASCADE,
      title TEXT NOT NULL, emblem TEXT NOT NULL, note TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS awards_club ON awards(club_id);
    CREATE INDEX IF NOT EXISTS clubbers_club ON clubbers(club_id);
  `);
  for (const [column, type] of [['public', 'INTEGER NOT NULL DEFAULT 0'], ['blocked', 'INTEGER NOT NULL DEFAULT 0'], ['city', "TEXT NOT NULL DEFAULT ''"], ['lat', 'REAL'], ['lon', 'REAL'], ['waiver', 'TEXT']]) if (!q('PRAGMA table_info(clubs)').all().some((c) => c.name === column)) db.exec(`ALTER TABLE clubs ADD COLUMN ${column} ${type}`);
  events.waivers.membersReady();
  for (const c of q("SELECT id, city FROM clubs WHERE public = 1 AND lat IS NULL AND city <> ''").all()) { const at = lookup(c.city); if (at) q('UPDATE clubs SET lat = ?, lon = ? WHERE id = ?').run(at.lat, at.lon, c.id); }
  const read = (c) => ({ ...c, groups: JSON.parse(c.groups) });
  const find = (c) => {
    const club = q('SELECT * FROM clubs WHERE code = ?').get(c);
    if (!club) throw new Problem(404, 'We can’t find that club. Check the link.');
    return read(club);
  };
  const needHost = (c, req) => { if (!isHost(c, req)) throw new Problem(403, 'Only the club leader can do that.'); };
  const owns = (m, key) => holds(m.keys, key);
  // host: 1 = started the club, 2 = co-leader. Co-leaders use their own member key.
  function isHost(c, req) {
    if (holds(c.host_hash, req.headers['x-host-key'])) return true;
    const [id, key] = String(req.headers['x-member'] || '').split('.'), m = q('SELECT * FROM clubbers WHERE id = ? AND club_id = ?').get(Number(id) || 0, c.id);
    return !!m && m.host > 0 && owns(m, key);
  }
  const memberOf = (c, id) => {
    const m = q('SELECT * FROM clubbers WHERE id = ? AND club_id = ?').get(Number(id) || 0, c.id);
    if (!m) throw new Problem(404, 'That person is no longer in this club.');
    return m;
  };
  const mine = (c, b) => {
    const m = memberOf(c, b.id);
    if (!owns(m, b.key)) throw new Problem(403, 'This phone isn’t linked to that name. Join again.');
    return m;
  };

  // This week's run, made on first look. A cancelled week is skipped, not replaced.
  function next(c) {
    const live = q("SELECT code FROM events WHERE club_id = ? AND status <> 'cancelled' AND starts > ? ORDER BY starts LIMIT 1").get(c.id, now() - 6 * HOUR);
    if (live) return events.find(live.code);
    const last = q('SELECT MAX(starts) t FROM events WHERE club_id = ?').get(c.id).t ?? 0;
    const before = q('SELECT safety FROM events WHERE club_id = ? AND place = ? ORDER BY starts DESC LIMIT 1').get(c.id, c.place)?.safety; // same place, same card
    return events.insert({ safety: before && JSON.parse(before), waiver: c.waiver, host_hash: c.host_hash, club_id: c.id, kind: 'run', name: c.name, cover: 'run', tone: c.tone, starts: nextSlot(c.tz, c.weekday, c.time, Math.max(last, now())), tz: c.tz, place: c.place, hide: 0,
      details: [c.distance, c.about].filter(Boolean).join('. '), cap: null, groups: c.groups });
  }

  const attendance = (c) => new Map(q(`SELECT g.member_id id, COUNT(*) n, MAX(e.starts) last FROM guests g JOIN events e ON e.id = g.event_id
    WHERE e.club_id = ? AND g.here = 1 AND g.member_id IS NOT NULL GROUP BY g.member_id`).all(c.id).map((r) => [r.id, r]));

  // Who a blast goes to.
  const GROUPS = {
    all: () => true,
    going: (m, x) => x.rsvp.get(m.id) === 'yes',
    quiet: (m, x) => !x.rsvp.has(m.id),
    away: (m, x) => m.at < now() - 21 * DAY && (x.runs.get(m.id)?.last ?? 0) < now() - 21 * DAY,
  };
  function audience(c, group) {
    if (!Object.hasOwn(GROUPS, group)) throw new Problem(400, 'Pick who to send it to.');
    const x = { runs: attendance(c), rsvp: new Map(q('SELECT member_id, rsvp FROM guests WHERE event_id = ? AND member_id IS NOT NULL').all(next(c).id).map((g) => [g.member_id, g.rsvp])) };
    return everyone(c).filter((m) => GROUPS[group](m, x));
  }

  function view(c, req) {
    const [id, key] = String(req.headers['x-member'] || '').split('.'), e = next(c);
    const members = q('SELECT * FROM clubbers WHERE club_id = ? ORDER BY id').all(c.id), me = members.find((m) => m.id === Number(id) && owns(m, key));
    const runs = attendance(c), awards = q('SELECT id, member_id member, title, emblem, note, at FROM awards WHERE club_id = ? ORDER BY id DESC').all(c.id), host = isHost(c, req);
    const phones = host && new Set([...q("SELECT DISTINCT who FROM psubs WHERE who IN (SELECT 'm' || id FROM clubbers WHERE club_id = ?)").all(c.id).map((s) => s.who), ...members.map((m) => `m${m.id}`).filter(events.emailable)]);
    const going = q("SELECT id, member_id, name, plus, pace, rsvp, here FROM guests WHERE event_id = ? AND rsvp <> 'no' ORDER BY rsvp DESC, at").all(e.id), my = me && q('SELECT * FROM guests WHERE event_id = ? AND member_id = ?').get(e.id, me.id);
    // People who found it in the directory see how many are in, not who.
    const inside = !c.public || host || !!me;
    const faces = who.faces('club', members.map((m) => m.id));
    return {
      host, public: !!c.public, blocked: host && !!c.blocked, city: c.city, count: members.length, code: c.code, name: c.name, about: c.about, place: c.place, weekday: c.weekday, time: c.time, distance: c.distance, groups: c.groups, tone: c.tone,
      run: { code: e.code, starts: e.starts, place: e.place, count: going.filter((g) => g.rsvp === 'yes').reduce((n, g) => n + 1 + g.plus, 0), going: (inside ? going : []).map((g) => ({ name: g.name, pace: g.pace, rsvp: g.rsvp, plus: g.plus, here: !!g.here })) },
      past: q("SELECT e.code, e.starts, (SELECT COUNT(*) FROM guests g WHERE g.event_id = e.id AND g.here = 1) here FROM events e WHERE e.club_id = ? AND e.status <> 'cancelled' AND e.id <> ? AND e.starts < ? ORDER BY e.starts DESC LIMIT 8").all(c.id, e.id, now()),
      off: q("SELECT starts FROM events WHERE club_id = ? AND status = 'cancelled' AND starts > ? AND starts < ? ORDER BY starts").all(c.id, now(), e.starts).map((x) => x.starts),
      posts: q('SELECT id, body, at FROM clubposts WHERE club_id = ? ORDER BY id DESC LIMIT 10').all(inside ? c.id : 0), awards: inside ? awards : [],
      members: (inside ? members : []).map((m) => ({ id: m.id, name: m.name, face: faces.get(m.id), pace: m.pace, runs: runs.get(m.id)?.n || 0, host: m.host, badges: BADGES.filter((n) => n <= (runs.get(m.id)?.n || 0)), ...(host && { last: runs.get(m.id)?.last ?? null, joined: m.at, phone: phones.has(`m${m.id}`) }) })),
      ...(host && { waiver: c.waiver, limit: MAX_MEMBERS, groupsOf: Object.fromEntries(Object.keys(GROUPS).map((g) => { const list = audience(c, g); return [g, { people: list.length, phones: list.filter((m) => phones.has(`m${m.id}`)).length }]; })) }),
      me: me ? { id: me.id, name: me.name, pace: me.pace, rsvp: my?.rsvp ?? null, plus: my?.plus ?? 0, guest: my?.id ?? null, here: !!my?.here, emailed: events.emailable(`m${me.id}`), unsigned: my ? events.waivers.left(e, my) : 0, runs: runs.get(me.id)?.n || 0, next: BADGES.find((n) => n > (runs.get(me.id)?.n || 0)) ?? null } : null,
    };
  }

  function details(b) {
    const weekday = Number(b.weekday), groups = (Array.isArray(b.groups) ? b.groups : []).map((g) => text(g, 40, 'each pace group', false)).filter(Boolean);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new Problem(400, 'Pick a day of the week.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) throw new Problem(400, 'Pick a time.');
    if (groups.length > 8) throw new Problem(400, 'Keep it to 8 pace groups or fewer.');
    return { name: text(b.name, 50, 'a club name'), place: text(b.place, 120, 'where you meet'), distance: text(b.distance, 40, 'the distance', false), about: text(b.about, 300, 'the description', false), weekday, time: b.time, groups: [...new Set(groups)],
      tone: ['bib', 'coral', 'mint', 'sky', 'pink'].includes(b.tone) ? b.tone : 'bib' };
  }
  function add(c, name, pace, host = 0) {
    if (q('SELECT COUNT(*) n FROM clubbers WHERE club_id = ?').get(c.id).n >= MAX_MEMBERS) throw new Problem(409, `This club is full (${MAX_MEMBERS} max).`);
    const key = token();
    return { id: Number(q('INSERT INTO clubbers (club_id, name, keys, pace, host, at) VALUES (?,?,?,?,?,?)').run(c.id, name, hash(key), c.groups.includes(pace) ? pace : null, host, now()).lastInsertRowid), key };
  }
  function create(b, req) {
    limit(req, 'create', 30, 3_600_000);
    who.need(req);
    const o = details(b), hostName = text(b.hostName, 30, 'your name'), tz = zone(b.tz), c = code(), hostKey = token();
    db.exec('BEGIN');
    try {
      q('INSERT INTO clubs (code, host_hash, name, about, place, weekday, time, tz, distance, groups, tone, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(c, hash(hostKey), o.name, o.about, o.place, o.weekday, o.time, tz, o.distance, JSON.stringify(o.groups), o.tone, now());
      const club = find(c), me = add(club, hostName, null, 1);
      who.link('club', me.id, c, req);
      who.hosts('club', c, req);
      events.memberRsvp(next(club), memberOf(club, me.id), { rsvp: 'yes' }, req);
      db.exec('COMMIT');
      return { code: c, hostKey, me };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  const everyone = (c) => q('SELECT * FROM clubbers WHERE club_id = ?').all(c.id);
  const actions = {
    join(c, b, req) {
      limit(req, 'join', 400, 600_000);
      who.need(req);
      const name = text(b.name, 30, 'your name'), known = q('SELECT * FROM clubbers WHERE club_id = ? AND lower(name) = lower(?)').get(c.id, name);
      if (!known) { const made = add(c, name, b.pace); who.link('club', made.id, c.code, req); return made; }
      if (b.claim !== true) throw new Problem(409, 'That name is already in this club.');
      who.guard('club', known.id, req);
      const key = token();
      q('UPDATE clubbers SET keys = ? WHERE id = ?').run(addKey(known.keys, key), known.id);
      who.link('club', known.id, c.code, req);
      return { id: known.id, key };
    },
    rsvp(c, b, req) {
      const m = mine(c, b), e = next(c);
      if (c.groups.includes(b.pace)) q('UPDATE clubbers SET pace = ? WHERE id = ?').run(b.pace, m.id);
      return { guest: events.memberRsvp(e, m, b, req), event: e.code };
    },
    edit(c, b, req) {
      needHost(c, req);
      const o = details(b), moved = o.weekday !== c.weekday || o.time !== c.time, e = next(c);
      q('UPDATE clubs SET name = ?, about = ?, place = ?, weekday = ?, time = ?, distance = ?, groups = ?, tone = ? WHERE id = ?').run(o.name, o.about, o.place, o.weekday, o.time, o.distance, JSON.stringify(o.groups), o.tone, c.id);
      if (e.starts < now()) return;
      // The upcoming run follows the new plan, and anyone going is told.
      q('UPDATE events SET groups = ? WHERE id = ?').run(JSON.stringify(o.groups), e.id);
      events.actions.edit(events.find(e.code), { name: o.name, place: o.place, details: [o.distance, o.about].filter(Boolean).join('. '), tone: o.tone, cover: e.cover, cap: e.cap, starts: moved ? nextSlot(c.tz, o.weekday, o.time, now()) : e.starts }, LEADER);
    },
    // Lists the club in the directory.
    publish(c, b, req) {
      needHost(c, req);
      if (b.on !== true) return void q('UPDATE clubs SET public = 0 WHERE id = ?').run(c.id);
      const city = text(b.city, 60, 'the city'), at = lookup(city);
      q('UPDATE clubs SET public = 1, city = ?, lat = ?, lon = ? WHERE id = ?').run(city, at?.lat ?? null, at?.lon ?? null, c.id);
      return { mapped: !!at };
    },
    // One waiver for every run. Members sign it once a year, or when the words change.
    waiver(c, b, req) {
      needHost(c, req);
      const body = b.body === null ? null : events.waivers.words(b.body);
      q('UPDATE clubs SET waiver = ? WHERE id = ?').run(body, c.id);
      for (const e of q("SELECT code FROM events WHERE club_id = ? AND starts > ? AND status <> 'cancelled'").all(c.id, now() - 6 * HOUR)) events.actions.waiver(events.find(e.code), { body }, LEADER);
    },
    // Skip a week: the run is cancelled and the page moves on to the one after.
    skip(c, b, req) { needHost(c, req); events.actions.cancel(next(c), {}, LEADER); },
    update(c, b, req) {
      needHost(c, req);
      limit(req, 'update', 20, 3_600_000);
      const body = text(b.body, 280, 'a message'), to = audience(c, b.group || 'all');
      // Only messages for everyone go on the club page.
      if ((b.group || 'all') === 'all') q('INSERT INTO clubposts (club_id, body, at) VALUES (?,?,?)').run(c.id, body, now());
      const phones = to.filter((m) => q('SELECT 1 FROM psubs WHERE who = ?').get(`m${m.id}`) || events.emailable(`m${m.id}`));
      for (const m of phones) events.tell(`m${m.id}`, c.name, body, `/c/${c.code}`, `${c.code}:update`);
      return { people: to.length, phones: phones.length };
    },
    unpost(c, b, req) { needHost(c, req); q('DELETE FROM clubposts WHERE id = ? AND club_id = ?').run(Number(b.post) || 0, c.id); },
    award(c, b, req) {
      needHost(c, req);
      const m = memberOf(c, b.member), title = text(b.title, 40, 'the award’s name'), note = text(b.note, 140, 'the note', false);
      if (!EMBLEMS.includes(b.emblem)) throw new Problem(400, 'Pick a badge.');
      if (q('SELECT COUNT(*) n FROM awards WHERE member_id = ?').get(m.id).n >= 50) throw new Problem(409, `${m.name} has 50 awards already.`);
      q('INSERT INTO awards (club_id, member_id, title, emblem, note, at) VALUES (?,?,?,?,?,?)').run(c.id, m.id, title, b.emblem, note, now());
      events.tell(`m${m.id}`, `You won: ${title}`, note || `From everyone at ${c.name}.`, `/c/${c.code}`, `${c.code}:award`);
    },
    unaward(c, b, req) { needHost(c, req); q('DELETE FROM awards WHERE id = ? AND club_id = ?').run(Number(b.award) || 0, c.id); },
    lead(c, b, req) {
      needHost(c, req);
      const m = memberOf(c, b.member);
      if (m.host === 1) throw new Problem(409, 'They already lead the club.');
      q('UPDATE clubbers SET host = ? WHERE id = ?').run(b.on === false ? 0 : 2, m.id);
    },
    subscribe(c, b) {
      const m = mine(c, b);
      events.subscribe(`m${m.id}`, b.sub, b.hello === true && ['Coach Rewind here!', `I’ll check if you’re in the night before each ${c.name} run.`, `/c/${c.code}`, `${c.code}:hello`]);
    },
    unsubscribe(c, b) { q('DELETE FROM psubs WHERE who = ? AND endpoint = ?').run(`m${mine(c, b).id}`, String(b.endpoint)); },
    remove(c, b, req) {
      const m = memberOf(c, b.member ?? b.id);
      if (!owns(m, b.key)) needHost(c, req);
      if (m.host === 1) throw new Problem(409, 'The club leader can’t leave. Delete the club instead.');
      q("DELETE FROM guests WHERE member_id = ? AND event_id IN (SELECT id FROM events WHERE starts > ?)").run(m.id, now());
      q('DELETE FROM psubs WHERE who = ?').run(`m${m.id}`);
      q('DELETE FROM clubbers WHERE id = ?').run(m.id);
    },
    delete(c, b, req) {
      if (!holds(c.host_hash, req.headers['x-host-key'])) throw new Problem(403, 'Only the person who started the club can delete it.');
      q("DELETE FROM psubs WHERE who IN (SELECT 'm' || id FROM clubbers WHERE club_id = ?)").run(c.id);
      q('DELETE FROM events WHERE club_id = ?').run(c.id);
      q('DELETE FROM clubs WHERE id = ?').run(c.id);
    },
  };

  // The night before, ask members who haven't answered. People who are going get the event's own reminder.
  function sweep() {
    for (const row of q('SELECT * FROM clubs').all()) {
      const c = read(row), t = local(c.tz, now());
      if (t.mins < 1080 || t.mins >= 1200) continue;
      const e = next(c), day = local(c.tz, e.starts).today;
      if (Date.parse(day) - Date.parse(t.today) !== DAY) continue;
      const count = q("SELECT COUNT(*) n FROM guests WHERE event_id = ? AND rsvp = 'yes'").get(e.id).n;
      const seen = attendance(c);
      for (const m of everyone(c)) {
        // By email, only people who've been around lately. A quiet club shouldn't write to anyone every week.
        if (!q('SELECT 1 FROM psubs WHERE who = ?').get(`m${m.id}`) && (!events.emailable(`m${m.id}`) || Math.max(m.at, seen.get(m.id)?.last ?? 0) < now() - 28 * DAY)) continue;
        if (q('SELECT 1 FROM guests WHERE event_id = ? AND member_id = ?').get(e.id, m.id) || !once(`${e.id}:ask:${m.id}`)) continue;
        events.tell(`m${m.id}`, `${c.name} tomorrow. You in?`, `${when(e.starts, c.tz)} at ${e.place}. ${count} going so far.`, `/c/${c.code}`, `${c.code}:ask`);
      }
    }
  }
  const once = events.once;
  // Alive = 3 or more people checked in to a run in the club's second to fourth week.
  const stats = () => {
    const old = q('SELECT id, created FROM clubs WHERE created <= ?').all(now() - 28 * DAY);
    return { clubsCreated: q('SELECT COUNT(*) n FROM clubs').get().n, clubsMonthOld: old.length, clubsAlive: old.filter((c) => q('SELECT 1 FROM events e JOIN guests g ON g.event_id = e.id WHERE e.club_id = ? AND g.here = 1 AND e.starts BETWEEN ? AND ? GROUP BY e.id HAVING COUNT(*) >= 3').get(c.id, c.created + 7 * DAY, c.created + 28 * DAY)).length };
  };
  return { find, view, create, actions, sweep, stats };
}
