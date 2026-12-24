// Group streaks: the same short daily list for everyone, a streak each, and reminders that know when to stop.
import { DAY, Problem, code, hash, holds, addKey, isDay, local, text, token, zone } from './lib.js';
import { checkSubscription } from './push.js';
import * as words from './words.js';

const MAX_PEOPLE = 20, NOON = 720, LAST_CALL = 21 * 60 + 30, MORNING = 8 * 60 + 30, WINDOW = 120;
const shift = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const nice = (t) => `${(Number(t.slice(0, 2)) + 11) % 12 + 1}:${t.slice(3)} ${t < '12' ? 'AM' : 'PM'}`;

// Works out where someone stands from their finished days. Nothing here is stored, so it can't drift.
export function standing({ days, rule }, start, done, today, mins) {
  const out = { day: 0, streak: 0, best: 0, missed: 0, cells: [], finished: false, today: done.has(today), late: null };
  if (today < start) return out;
  const yesterday = shift(today, -1);
  let first = start;
  // Nobody loses on the day they joined.
  if (!done.has(start) && start < yesterday) first = shift(start, 1);
  if (!done.has(start) && start === yesterday && mins >= NOON) first = today;
  for (let d = first; d <= today; d = shift(d, 1)) {
    if (done.has(d)) { out.streak++; out.cells.push('did'); out.best = Math.max(out.best, out.streak); } else if (d === today) out.cells.push('now');
    else if (d === yesterday && mins < NOON) { out.late = d; out.cells.push('now'); } else {
      out.missed++;
      out.streak = 0;
      if (rule === 'restart') out.cells = []; else out.cells.push('miss');
    }
    out.day = out.cells.length;
    if (out.cells.length === days && d !== out.late && !(d === today && !out.today) && (rule === 'continue' ? !out.late : out.streak === days)) { out.finished = true; out.late = null; break; }
    if (out.cells.length > days) out.cells.length = days;
  }
  out.day = Math.min(Math.max(out.day, 1), days);
  return out;
}

export function makeStreaks({ db, q, limit, now, who, push }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS streaks (
      id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, host_hash TEXT NOT NULL, name TEXT NOT NULL,
      days INTEGER NOT NULL, start TEXT NOT NULL, tasks TEXT NOT NULL, rule TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS streakers (
      id INTEGER PRIMARY KEY, streak_id INTEGER NOT NULL REFERENCES streaks(id) ON DELETE CASCADE, name TEXT NOT NULL,
      keys TEXT NOT NULL, tz TEXT NOT NULL, start TEXT NOT NULL, remind TEXT, friends INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS ticks (
      member_id INTEGER NOT NULL REFERENCES streakers(id) ON DELETE CASCADE, day TEXT NOT NULL, task INTEGER NOT NULL,
      at INTEGER NOT NULL, PRIMARY KEY (member_id, day, task));
    CREATE TABLE IF NOT EXISTS subs (
      member_id INTEGER NOT NULL REFERENCES streakers(id) ON DELETE CASCADE, endpoint TEXT NOT NULL,
      p256dh TEXT NOT NULL, auth TEXT NOT NULL, PRIMARY KEY (member_id, endpoint));
    CREATE TABLE IF NOT EXISTS sent (
      member_id INTEGER NOT NULL REFERENCES streakers(id) ON DELETE CASCADE, day TEXT NOT NULL, kind TEXT NOT NULL,
      PRIMARY KEY (member_id, day, kind));
    CREATE INDEX IF NOT EXISTS streakers_streak ON streakers(streak_id);
  `);

  // byemail: they asked for reminders by email, because their phone can't show them.
  if (!q('PRAGMA table_info(streakers)').all().some((c) => c.name === 'byemail')) db.exec('ALTER TABLE streakers ADD COLUMN byemail INTEGER NOT NULL DEFAULT 0');
  const read = (row) => row && { ...row, tasks: JSON.parse(row.tasks) };
  const find = (c) => {
    const g = read(q('SELECT * FROM streaks WHERE code = ?').get(c));
    if (!g) throw new Problem(404, 'We can’t find that group. Check the link.');
    return g;
  };
  const isHost = (g, req) => holds(g.host_hash, req.headers['x-host-key']);
  const needHost = (g, req) => { if (!isHost(g, req)) throw new Problem(403, 'Only the person who set this up can do that.'); };
  const owns = (m, key) => holds(m.keys, key);
  const memberOf = (g, id) => {
    const m = q('SELECT * FROM streakers WHERE id = ? AND streak_id = ?').get(Number(id) || 0, g.id);
    if (!m) throw new Problem(404, 'That person is no longer in this group.');
    return m;
  };
  const mine = (g, b) => {
    const m = memberOf(g, b.id);
    if (!owns(m, b.key)) throw new Problem(403, 'This phone isn’t linked to that name. Tap your name to join again.');
    return m;
  };
  const people = (g) => q('SELECT * FROM streakers WHERE streak_id = ? ORDER BY id').all(g.id);
  const phoned = (m) => !!q('SELECT 1 FROM subs WHERE member_id = ?').get(m.id), reachable = (m) => phoned(m) || who.phones('streak', m.id).length > 0 || (!!m.byemail && who.emailable('streak', m.id));

  function where(g, m) {
    const { today, mins } = local(m.tz, now()), count = new Map(q('SELECT day, COUNT(*) n FROM ticks WHERE member_id = ? GROUP BY day').all(m.id).map((r) => [r.day, r.n]));
    const done = new Set([...count].filter(([, n]) => n >= g.tasks.length).map(([d]) => d));
    return { ...standing(g, m.start, done, today, mins), date: today, mins, done, left: g.tasks.length - (count.get(today) || 0), last: [...count.keys()].sort().at(-1) };
  }

  function view(g, req) {
    const [id, key] = String(req.headers['x-member'] || '').split('.');
    const list = people(g), meRow = list.find((m) => m.id === Number(id) && owns(m, key));
    const all = list.map((m) => {
      const w = where(g, m);
      return { id: m.id, name: m.name, day: w.day, streak: w.streak, best: w.best, missed: w.missed, finished: w.finished, done: w.today, left: w.left, reachable: reachable(m), begun: w.date >= m.start };
    });
    let me = null;
    if (meRow) {
      const w = where(g, meRow), ticks = (day) => q('SELECT task FROM ticks WHERE member_id = ? AND day = ?').all(meRow.id, day).map((t) => t.task);
      me = { id: meRow.id, name: meRow.name, start: meRow.start, today: w.date, cells: w.cells, ticks: ticks(w.date), late: w.late && { day: w.late, ticks: ticks(w.late) }, remind: meRow.remind, friends: !!meRow.friends, byEmail: !!meRow.byemail, emailable: who.emailable('streak', meRow.id),
        nudged: q("SELECT kind FROM sent WHERE member_id = ? AND day = ? AND kind LIKE 'nudge:%'").all(meRow.id, w.date).map((r) => Number(r.kind.slice(6))) };
    }
    return { host: isHost(g, req), code: g.code, name: g.name, days: g.days, start: g.start, tasks: g.tasks, rule: g.rule, members: all, me,
      locked: !!q('SELECT 1 FROM ticks t JOIN streakers m ON m.id = t.member_id WHERE m.streak_id = ?').get(g.id) };
  }

  // A line for the app's home screen: where one person stands in one group.
  function brief(c, id, host) {
    const g = read(q('SELECT * FROM streaks WHERE code = ?').get(c)), m = g && q('SELECT * FROM streakers WHERE id = ? AND streak_id = ?').get(id, g.id);
    if (!g || (!m && !host)) return null;
    const w = m && where(g, m);
    return { code: g.code, name: g.name, days: g.days, tasks: g.tasks.length, host, people: q('SELECT COUNT(*) n FROM streakers WHERE streak_id = ?').get(g.id).n,
      me: m ? { start: m.start, date: w.date, remind: m.remind, begun: w.date >= m.start, day: w.day, streak: w.streak, left: w.left, done: w.today, finished: w.finished } : null };
  }

  // ---------- Reminders ----------
  const pending = new Set();
  function tell(g, m, [title, body], tag) {
    // The app sets its own reminders, so it only needs what comes from other people.
    const apps = tag === 'nudge' ? who.phones('streak', m.id) : [];
    if (apps.length) {
      const job = push.toApps(apps, { title, body, code: g.code }).finally(() => pending.delete(job));
      pending.add(job);
    }
    if (m.byemail && !phoned(m)) return void (apps.length || who.alert('streak', m.id, { title, body, url: `/s/${g.code}`, open: 'Open my list' }));
    for (const sub of q('SELECT * FROM subs WHERE member_id = ?').all(m.id)) {
      const job = push.send(sub, { title, body, tag: `${g.code}:${tag}`, url: `/s/${g.code}` }).then((r) => {
        if (r === 'gone') q('DELETE FROM subs WHERE member_id = ? AND endpoint = ?').run(m.id, sub.endpoint);
      }).finally(() => pending.delete(job));
      pending.add(job);
    }
  }
  // True the first time only, so a restart never sends the same reminder twice.
  const once = (m, day, kind) => q('INSERT OR IGNORE INTO sent (member_id, day, kind) VALUES (?,?,?)').run(m.id, day, kind).changes > 0;
  const awake = (mins) => mins >= 420 && mins < 1320;

  // Runs every minute. At most three reminders a day, none once you're done, and it gives up after three silent days.
  function sweep() {
    const rows = q('SELECT * FROM streakers m WHERE m.remind IS NOT NULL AND (m.byemail = 1 OR EXISTS (SELECT 1 FROM subs s WHERE s.member_id = m.id))').all();
    const groups = new Map();
    for (const m of rows) {
      if (!groups.has(m.streak_id)) groups.set(m.streak_id, read(q('SELECT * FROM streaks WHERE id = ?').get(m.streak_id)));
      const g = groups.get(m.streak_id), w = where(g, m), due = (at) => w.mins >= at && w.mins < at + WINDOW;
      if (w.date < m.start || w.finished) continue;
      const since = w.last && w.last > m.start ? w.last : m.start;
      if (gap(since, w.date) > 3) {
        if (due(minutes(m.remind)) && once(m, since, 'bye')) tell(g, m, words.bye({ group: g.name }), 'reminder');
        continue;
      }
      const seed = gap('2026-01-01', w.date) + m.id;
      if (w.late && w.last && due(MORNING) && once(m, w.date, 'morning')) {
        tell(g, m, words.morning({ left: g.tasks.length - q('SELECT COUNT(*) n FROM ticks WHERE member_id = ? AND day = ?').get(m.id, w.late).n }), 'reminder');
      }
      if (w.today) continue;
      const facts = { name: m.name, group: g.name, day: w.day, left: w.left, total: g.tasks.length, streak: w.late ? 0 : w.streak, seed };
      if (due(minutes(m.remind)) && once(m, w.date, 'reminder')) {
        const friend = people(g).find((p) => p.id !== m.id && where(g, p).done.has(w.date))?.name;
        tell(g, m, words.reminder({ ...facts, friend }), 'reminder');
      } else if (due(LAST_CALL) && minutes(m.remind) <= LAST_CALL - 60 && once(m, w.date, 'last')) tell(g, m, words.lastCall(facts), 'reminder');
    }
  }

  function celebrate(g, m, day) {
    const others = people(g).filter((p) => p.id !== m.id).map((p) => ({ p, w: where(g, p) })).filter(({ p, w }) => !w.finished && p.start <= day);
    const full = others.length > 0 && others.every(({ w }) => w.done.has(day));
    for (const { p, w } of others) {
      if (!p.friends || !awake(w.mins) || w.date !== day) continue;
      if (full) { if (once(p, day, 'full')) tell(g, p, words.fullHouse({ group: g.name }), 'friends'); continue; }
      // Two friend updates a day is encouragement. Ten is spam.
      if (!w.today && (once(p, day, 'friend1') || once(p, day, 'friend2'))) tell(g, p, words.friendDone({ from: m.name, day: where(g, m).day, left: w.left }), 'friends');
    }
  }

  // ---------- Actions ----------
  const list = (v) => {
    const tasks = (Array.isArray(v) ? v : []).map((t) => text(t, 80, 'each task', false)).filter(Boolean);
    if (!tasks.length || tasks.length > 10) throw new Problem(400, 'List between 1 and 10 daily tasks, one per line.');
    return tasks;
  };
  function addPerson(g, name, tz) {
    if (q('SELECT COUNT(*) n FROM streakers WHERE streak_id = ?').get(g.id).n >= MAX_PEOPLE) throw new Problem(409, `This group is full (${MAX_PEOPLE} max).`);
    const key = token(), { today } = local(tz, now());
    const r = q("INSERT INTO streakers (streak_id, name, keys, tz, start, remind) VALUES (?,?,?,?,?,'18:00')").run(g.id, name, hash(key), tz, today > g.start ? today : g.start);
    return { id: Number(r.lastInsertRowid), key };
  }
  function create(b, req) {
    who.need(req);
    limit(req, 'create', 30, 3_600_000);
    const name = text(b.name, 60, 'a group name'), hostName = text(b.hostName, 30, 'your name'), tz = zone(b.tz), tasks = list(b.tasks), days = Number(b.days);
    if (!Number.isInteger(days) || days < 3 || days > 365) throw new Problem(400, 'Pick between 3 and 365 days.');
    if (!['restart', 'continue'].includes(b.rule)) throw new Problem(400, 'Pick what happens when someone misses a day.');
    const { today } = local(tz, now());
    if (!isDay(b.start) || gap(today, b.start) < 0 || gap(today, b.start) > 90) throw new Problem(400, 'Start today or in the next 90 days.');
    const c = code(), hostKey = token();
    db.exec('BEGIN');
    try {
      q('INSERT INTO streaks (code, host_hash, name, days, start, tasks, rule, created) VALUES (?,?,?,?,?,?,?,?)').run(c, hash(hostKey), name, days, b.start, JSON.stringify(tasks), b.rule, now());
      const member = addPerson(find(c), hostName, tz);
      who.link('streak', member.id, c, req);
      who.hosts('streak', c, req);
      db.exec('COMMIT');
      return { code: c, hostKey, member };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  const actions = {
    join(g, b, req) {
      limit(req, 'join', 400, 600_000);
      who.need(req);
      const name = text(b.name, 30, 'your name'), tz = zone(b.tz);
      const known = q('SELECT * FROM streakers WHERE streak_id = ? AND lower(name) = lower(?)').get(g.id, name);
      if (!known) { const made = addPerson(g, name, tz); who.link('streak', made.id, g.code, req); return made; }
      if (b.claim !== true) throw new Problem(409, 'That name is already in this group.');
      who.guard('streak', known.id, req);
      const key = token();
      q('UPDATE streakers SET keys = ? WHERE id = ?').run(addKey(known.keys, key), known.id);
      who.link('streak', known.id, g.code, req);
      return { id: known.id, key };
    },
    tick(g, b) {
      const m = mine(g, b), w = where(g, m), task = Number(b.task);
      if (w.date < m.start) throw new Problem(409, 'This hasn’t started yet.');
      if (b.day !== w.date && b.day !== w.late && !(b.day === shift(w.date, -1) && w.mins < NOON && b.day >= m.start)) throw new Problem(409, 'That day is closed now.');
      if (!Number.isInteger(task) || task < 0 || task >= g.tasks.length) throw new Problem(400, 'That task isn’t on the list.');
      if (w.finished && b.on !== false) return;
      if (b.on === false) q('DELETE FROM ticks WHERE member_id = ? AND day = ? AND task = ?').run(m.id, b.day, task);
      else {
        q('INSERT OR IGNORE INTO ticks (member_id, day, task, at) VALUES (?,?,?,?)').run(m.id, b.day, task, now());
        if (b.day === w.date && !w.today && where(g, m).today && once(m, b.day, 'told')) celebrate(g, m, b.day);
      }
    },
    nudge(g, b) {
      const m = mine(g, b), to = memberOf(g, b.to), w = where(g, to), line = Object.hasOwn(words.NUDGES, b.line) && words.NUDGES[b.line];
      if (!line || to.id === m.id) throw new Problem(400, 'Pick a nudge.');
      if (w.date < to.start || w.today || w.finished) throw new Problem(409, `${to.name} doesn’t need a nudge right now.`);
      if (!to.friends || !reachable(to)) return { sent: false };
      if (!awake(w.mins)) throw new Problem(409, `It’s late where ${to.name} is. Try in the morning.`);
      if (!once(m, where(g, m).date, `nudge:${to.id}`)) throw new Problem(409, `You already nudged ${to.name} today.`);
      if (!['nudged1', 'nudged2', 'nudged3'].some((k) => once(to, w.date, k))) throw new Problem(409, `${to.name} has had plenty of nudges today.`);
      tell(g, to, line.say(m.name, w.left), 'nudge');
      return { sent: true };
    },
    remind(g, b) {
      const m = mine(g, b);
      if (b.remind !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.remind)) throw new Problem(400, 'Pick a time.');
      q('UPDATE streakers SET remind = ?, friends = ? WHERE id = ?').run(b.remind, b.friends === false ? 0 : 1, m.id);
    },
    byemail(g, b) {
      const m = mine(g, b);
      if (b.on === true && !who.emailable('streak', m.id)) throw new Problem(409, 'Confirm your email under You first.');
      q('UPDATE streakers SET byemail = ? WHERE id = ?').run(b.on === true ? 1 : 0, m.id);
    },
    subscribe(g, b) {
      const m = mine(g, b), sub = checkSubscription(b.sub);
      const fresh = q('INSERT INTO subs (member_id, endpoint, p256dh, auth) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth WHERE p256dh <> excluded.p256dh').run(m.id, sub.endpoint, sub.p256dh, sub.auth).changes;
      q('DELETE FROM subs WHERE member_id = ? AND rowid NOT IN (SELECT rowid FROM subs WHERE member_id = ? ORDER BY rowid DESC LIMIT 5)').run(m.id, m.id);
      if (b.tz) q('UPDATE streakers SET tz = ? WHERE id = ?').run(zone(b.tz), m.id);
      if (fresh && b.hello === true) tell(g, m, words.welcome({ time: m.remind && nice(m.remind) }), 'hello');
    },
    unsubscribe(g, b) {
      q('DELETE FROM subs WHERE member_id = ? AND endpoint = ?').run(mine(g, b).id, String(b.endpoint));
    },
    tasks(g, b, req) {
      needHost(g, req);
      if (q('SELECT 1 FROM ticks t JOIN streakers m ON m.id = t.member_id WHERE m.streak_id = ?').get(g.id)) throw new Problem(409, 'Someone has already ticked something, so the list is locked.');
      q('UPDATE streaks SET tasks = ? WHERE id = ?').run(JSON.stringify(list(b.tasks)), g.id);
    },
    remove(g, b, req) {
      const m = memberOf(g, b.id);
      if (!owns(m, b.key)) needHost(g, req);
      q('DELETE FROM streakers WHERE id = ?').run(m.id);
    },
    delete(g, b, req) {
      needHost(g, req);
      q('DELETE FROM streaks WHERE id = ?').run(g.id);
    },
  };

  // Alive = two or more people ticked something 8 to 14 days after the group was made.
  function stats() {
    const old = q('SELECT id, created FROM streaks WHERE created <= ?').all(now() - 14 * DAY);
    return {
      streakGroups: q('SELECT COUNT(*) n FROM streaks').get().n, streakGroupsTwoWeeksOld: old.length,
      streakGroupsAlive: old.filter((g) => q('SELECT COUNT(DISTINCT t.member_id) n FROM ticks t JOIN streakers m ON m.id = t.member_id WHERE m.streak_id = ? AND t.at >= ? AND t.at < ?').get(g.id, g.created + 7 * DAY, g.created + 14 * DAY).n >= 2).length,
      streakPeople: q('SELECT COUNT(*) n FROM streakers').get().n, streakPeopleReminded: q('SELECT COUNT(DISTINCT member_id) n FROM subs').get().n,
    };
  }
  return { find, view, brief, create, actions, stats, sweep, settled: () => Promise.all(pending) };
}
