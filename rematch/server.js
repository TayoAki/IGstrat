// Rematch: small private races, daily challenge boards and group streaks. No dependencies; needs Node 22.13+.
import { createServer as httpServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { DAY, Problem, code, esc, hash, holds, addKey, same, text, token, squadsOf } from './lib.js';
import { makeBoards } from './boards.js';
import { makeClubs } from './clubs.js';
import { RACES } from './public/races.js';
import { COVERS, makeEvents, when } from './events.js';
import { makeMail } from './mail.js';
import { makeDesk } from './desk.js';
import { suggest } from './cities.js';
import { makePeople } from './people.js';
import { makePages } from './blog.js';
import { makeDirectory } from './directory.js';
import { makePush } from './push.js';
import { makeStreaks } from './streaks.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), 'public');
const COUNTDOWN_MS = 10_000;
export const MAX_ENTRIES = 200;
const MAX_LEGS = 24;
const TYPES = [...Object.keys(RACES), 'custom'];

export function createApp({ file = ':memory:', adminKey = '', trustProxy = false, now = Date.now, contact = 'https://localhost', email = '', mail: post = {}, fetch = globalThis.fetch } = {}) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS races (
      id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, host_hash TEXT NOT NULL,
      host_device TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, details TEXT NOT NULL,
      place TEXT NOT NULL, starts INTEGER, legs TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'open',
      start_at INTEGER, parent TEXT, next_code TEXT, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY, race_id INTEGER NOT NULL REFERENCES races(id) ON DELETE CASCADE,
      bib INTEGER NOT NULL, name TEXT NOT NULL, key_hash TEXT, device TEXT,
      finish_ms INTEGER, splits TEXT NOT NULL DEFAULT '[]',
      dnf INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS entries_race ON entries(race_id);
    CREATE INDEX IF NOT EXISTS races_host ON races(host_device);
  `);
  const q = (sql) => db.prepare(sql);
  // Databases made before station races and team scores existed.
  for (const [table, column, type] of [['races', 'legs', "TEXT NOT NULL DEFAULT '[]'"], ['entries', 'splits', "TEXT NOT NULL DEFAULT '[]'"], ['races', 'squads', "TEXT NOT NULL DEFAULT '[]'"], ['races', 'score', 'INTEGER NOT NULL DEFAULT 5'], ['entries', 'squad', 'TEXT'], ['entries', 'gps', 'INTEGER']]) {
    if (!q(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }

  const hits = new Map();
  function limit(req, bucket, max, windowMs) {
    const ip = (trustProxy && req.headers['x-real-ip']) || req.socket.remoteAddress;
    const id = `${bucket}:${ip}`, t = now();
    const h = hits.get(id);
    if (!h || h.until < t) hits.set(id, { n: 1, until: t + windowMs });
    else if (++h.n > max) throw new Problem(429, 'Too many tries. Wait a minute and try again.');
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < t) hits.delete(k);
  }

  const mail = makeMail({ db, q, now, site: contact, fetch, ...post });
  // Profiles need every table to exist first, so the others reach them through this.
  let people;
  const who = { ...Object.fromEntries(['guard', 'faces', 'need', 'link', 'hosts', 'follow', 'emailable', 'alert', 'phones'].map((f) => [f, (...a) => people[f](...a)])), unlink: (kind, ref) => q('DELETE FROM links WHERE kind = ? AND ref = ?').run(kind, ref) };
  const boards = makeBoards({ db, q, limit, now, who });
  const push = makePush({ db, q, now, contact, fetch });
  const streaks = makeStreaks({ db, q, limit, now, who, push });

  const find = (c) => {
    const race = q('SELECT * FROM races WHERE code = ?').get(c);
    if (!race) throw new Problem(404, "We can't find that race. Check the link.");
    return race;
  };
  const isHost = (race, req) => holds(race.host_hash, req.headers['x-host-key']);
  const needHost = (race, req) => {
    if (!isHost(race, req)) throw new Problem(403, 'Only the host can do that.');
  };
  const entryOf = (race, id) => {
    const e = q('SELECT * FROM entries WHERE id = ? AND race_id = ?').get(Number(id) || 0, race.id);
    if (!e) throw new Problem(404, 'That racer is no longer in the race.');
    return e;
  };

  // One racer can use a few browsers (a chat app's, then their own), so an entry can hold several keys.
  const owns = (e, key) => holds(e.key_hash, key);
  const settle = (race) => {
    if (!q('SELECT 1 FROM entries WHERE race_id = ? AND finish_ms IS NULL AND dnf = 0').get(race.id)) {
      q("UPDATE races SET status = 'done' WHERE id = ? AND status = 'running'").run(race.id);
    }
  };

  // With a request, this is someone adding themselves, so the racer goes on their account.
  function addEntry(race, name, device, req, claim = false, trusted = false) {
    if (req) who.need(req);
    const known = device && q('SELECT * FROM entries WHERE race_id = ? AND lower(name) = lower(?)').get(race.id, name);
    // Names the host typed in are free to pick up. Anyone else's needs a "yes, that's me".
    if (known && (claim || !known.key_hash)) {
      if (!trusted) who.guard('race', known.id, req);
      const key = token();
      q('UPDATE entries SET key_hash = ?, device = COALESCE(device, ?) WHERE id = ?').run(addKey(known.key_hash, key), device, known.id);
      if (req) who.link('race', known.id, race.code, req);
      return { id: known.id, key };
    }
    const { n, bib } = q('SELECT COUNT(*) n, COALESCE(MAX(bib), 0) bib FROM entries WHERE race_id = ?').get(race.id);
    if (n >= MAX_ENTRIES) throw new Problem(409, `This race is full (${MAX_ENTRIES} max).`);
    if (q('SELECT 1 FROM entries WHERE race_id = ? AND lower(name) = lower(?)').get(race.id, name)) {
      throw new Problem(409, 'That name is already on the start list.');
    }
    const key = device ? token() : null;
    const r = q('INSERT INTO entries (race_id, bib, name, key_hash, device, created) VALUES (?,?,?,?,?,?)')
      .run(race.id, bib + 1, name, key && hash(key), device, now());
    if (req) who.link('race', Number(r.lastInsertRowid), race.code, req);
    return { id: Number(r.lastInsertRowid), key };
  }

  // Puts a new racer on a team, if the race has that team.
  const onSquad = (race, made, squad) => { if (squad && JSON.parse(race.squads).includes(squad)) q('UPDATE entries SET squad = ? WHERE id = ?').run(squad, made.id); return made; };

  function view(race, req) {
    const entries = q('SELECT id, bib, name, squad, finish_ms, splits, dnf, gps FROM entries WHERE race_id = ? ORDER BY bib').all(race.id);
    return {
      now: now(), host: isHost(race, req), code: race.code, name: race.name, type: race.type,
      legs: JSON.parse(race.legs), squads: JSON.parse(race.squads), score: race.score, details: race.details, place: race.place, starts: race.starts, status: race.status,
      startAt: race.start_at, next: race.next_code, invite: q('SELECT code FROM events WHERE race_code = ?').get(race.code)?.code ?? null,
      entries: entries.map((e) => ({ id: e.id, bib: e.bib, name: e.name, squad: e.squad, ms: e.finish_ms, splits: JSON.parse(e.splits), dnf: !!e.dnf, gps: e.finish_ms == null ? null : e.gps })),
    };
  }

  function createRace(b, req) {
    who.need(req);
    limit(req, 'create', 30, 3_600_000);
    const name = text(b.name, 60, 'a race name');
    const details = text(b.details, 300, 'the details', false);
    const place = text(b.place, 100, 'the place', false);
    const hostName = text(b.hostName, 30, 'your name', b.racing !== false);
    const device = text(b.device, 40, 'a device id');
    if (!TYPES.includes(b.type)) throw new Problem(400, 'Pick a race type.');
    const legs = (Array.isArray(b.legs) ? b.legs : []).map((l) => text(l, 60, 'each part', false)).filter(Boolean);
    if (legs.length === 1 || legs.length > MAX_LEGS) throw new Problem(400, `List between 2 and ${MAX_LEGS} parts, one per line.`);
    const starts = b.starts == null ? null : Number(b.starts);
    if (starts !== null && !(starts > now() - DAY && starts < now() + 730 * DAY)) {
      throw new Problem(400, 'Pick a date in the next two years.');
    }
    const { squads, score } = squadsOf(b.type === 'xc' ? b : {});
    let parent = null;
    if (b.parent) {
      parent = find(b.parent);
      needHost(parent, req);
      if (parent.next_code) throw new Problem(409, 'You already set up a rematch for this race.');
    }
    const c = code(), hostKey = token();
    db.exec('BEGIN');
    try {
      q(`INSERT INTO races (code, host_hash, host_device, name, type, details, place, starts, legs, squads, score, parent, created)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(c, hash(hostKey), device, name, b.type, details, place, starts, JSON.stringify(legs), JSON.stringify(squads), score, parent?.code ?? null, now());
      const entry = b.racing === false ? null : onSquad(find(c), addEntry(find(c), hostName, device, req), b.squad);
      who.hosts('race', c, req);
      if (parent) q('UPDATE races SET next_code = ? WHERE id = ?').run(c, parent.id);
      db.exec('COMMIT');
      return { code: c, hostKey, entry };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  function tap(race, b, req) {
    const e = entryOf(race, b.id), host = isHost(race, req);
    const own = owns(e, b.key);
    if (!own && !host) throw new Problem(403, 'You can only time yourself.');
    // A tap saved offline may arrive late, but it must belong to this start.
    if (race.status === 'open' || b.startAt !== race.start_at) throw new Problem(409, 'That race was restarted.');
    if (e.dnf === 1 && !host) throw new Problem(409, 'The host marked you as not finishing.');
    const at = Number(b.at);
    const tapped = Number.isFinite(at) && at <= now() ? at : now();
    if (tapped < race.start_at) throw new Problem(409, 'The race has not started yet.');
    return { e, ms: Math.round(tapped - race.start_at) };
  }

  const actions = {
    join(race, b, req) {
      limit(req, 'join', 400, 600_000);
      if (race.status === 'done') throw new Problem(409, 'This race is over.');
      return onSquad(race, addEntry(race, text(b.name, 30, 'your name'), text(b.device, 40, 'a device id'), req, b.claim === true), b.squad);
    },
    add(race, b, req) {
      needHost(race, req);
      if (race.status === 'done') throw new Problem(409, 'This race is over.');
      return onSquad(race, addEntry(race, text(b.name, 30, 'a name'), null), b.squad);
    },
    squad(race, b, req) {
      const e = entryOf(race, b.id);
      if (!owns(e, b.key) || race.status === 'done') needHost(race, req);
      if (b.squad !== null && !JSON.parse(race.squads).includes(b.squad)) throw new Problem(400, 'Pick a team from the list.');
      q('UPDATE entries SET squad = ? WHERE id = ?').run(b.squad, e.id);
    },
    start(race, b, req) {
      needHost(race, req);
      if (race.status !== 'open') throw new Problem(409, 'This race has already started.');
      if (!q('SELECT 1 FROM entries WHERE race_id = ?').get(race.id)) throw new Problem(409, 'Add at least one racer first.');
      q("UPDATE races SET status = 'running', start_at = ? WHERE id = ?").run(now() + COUNTDOWN_MS, race.id);
    },
    reset(race, b, req) {
      needHost(race, req);
      if (race.status !== 'running') throw new Problem(409, 'There is no running race to restart.');
      q("UPDATE races SET status = 'open', start_at = NULL WHERE id = ?").run(race.id);
      q("UPDATE entries SET finish_ms = NULL, splits = '[]', dnf = 0, gps = NULL WHERE race_id = ?").run(race.id);
    },
    finish(race, b, req) {
      const { e, ms } = tap(race, b, req);
      // Meters their own phone measured. Someone tapping for them has nothing to add.
      const gps = owns(e, b.key) && Number.isFinite(b.gps) && b.gps >= 0 && b.gps < 1e6 ? Math.round(b.gps) : null;
      if (e.finish_ms === null) q('UPDATE entries SET finish_ms = ?, dnf = 0, gps = ? WHERE id = ?').run(ms, gps, e.id);
      else if (gps !== null && e.gps === null) q('UPDATE entries SET gps = ? WHERE id = ?').run(gps, e.id); // the host tapped first
      settle(race);
    },
    split(race, b, req) {
      const { e, ms } = tap(race, b, req);
      const splits = JSON.parse(e.splits);
      // A repeat of a tap we already have, or one made after the finish.
      if (b.leg !== splits.length || (e.finish_ms !== null && ms > e.finish_ms)) return;
      if (splits.length >= JSON.parse(race.legs).length - 1) throw new Problem(409, 'That was the last part. Tap finish.');
      splits.push(Math.max(ms, splits.at(-1) ?? 0));
      q('UPDATE entries SET splits = ? WHERE id = ?').run(JSON.stringify(splits), e.id);
    },
    unsplit(race, b, req) {
      const { e } = tap(race, b, req);
      const splits = JSON.parse(e.splits);
      if (e.finish_ms !== null || b.leg !== splits.length - 1) return;
      q('UPDATE entries SET splits = ? WHERE id = ?').run(JSON.stringify(splits.slice(0, -1)), e.id);
    },
    undo(race, b, req) {
      needHost(race, req);
      q('UPDATE entries SET finish_ms = NULL, dnf = 0, gps = NULL WHERE id = ?').run(entryOf(race, b.id).id);
      q("UPDATE races SET status = 'running' WHERE id = ? AND status = 'done'").run(race.id);
    },
    dnf(race, b, req) {
      needHost(race, req);
      if (race.status !== 'running') throw new Problem(409, 'The race is not running.');
      q('UPDATE entries SET dnf = 1, finish_ms = NULL WHERE id = ?').run(entryOf(race, b.id).id);
      settle(race);
    },
    remove(race, b, req) {
      const e = entryOf(race, b.id);
      const own = race.status === 'open' && owns(e, b.key);
      if (!own) needHost(race, req);
      q('DELETE FROM entries WHERE id = ?').run(e.id);
    },
    end(race, b, req) {
      needHost(race, req);
      if (race.status !== 'running' || now() < race.start_at) throw new Problem(409, 'The race is not running.');
      // 2 = still out when the race ended, so a finish saved offline can still replace it.
      q('UPDATE entries SET dnf = 2 WHERE race_id = ? AND finish_ms IS NULL AND dnf = 0').run(race.id);
      q("UPDATE races SET status = 'done' WHERE id = ?").run(race.id);
    },
    delete(race, b, req) {
      needHost(race, req);
      q('UPDATE races SET next_code = NULL WHERE next_code = ?').run(race.code);
      q('DELETE FROM races WHERE id = ?').run(race.id);
    },
  };

  // A race counts once two people have a finish time. "Device" stands in for a person.
  function stats() {
    const real = q(`SELECT r.host_device d, r.start_at t FROM races r
      WHERE (SELECT COUNT(*) FROM entries e WHERE e.race_id = r.id AND e.finish_ms IS NOT NULL) >= 2
      ORDER BY r.start_at`).all();
    const groups = new Map();
    for (const { d, t } of real) groups.set(d, [...(groups.get(d) || []), t]);
    const repeat = [...groups.values()].filter((t) => t.length > 1 && t[1] - t[0] <= 30 * DAY).length;
    const guests = q(`SELECT e.device d, MIN(e.created) t FROM entries e JOIN races r ON r.id = e.race_id
      WHERE e.device IS NOT NULL AND e.device <> r.host_device GROUP BY e.device`).all();
    const became = guests.filter(({ d, t }) => q('SELECT 1 FROM races WHERE host_device = ? AND created > ?').get(d, t)).length;
    return {
      racesCreated: q('SELECT COUNT(*) n FROM races').get().n, racesRun: real.length,
      groups: groups.size, groupsRepeatedIn30Days: repeat, guests: guests.length, guestsWhoHosted: became,
      ...boards.stats(), ...streaks.stats(), ...events.stats(), ...clubs.stats(), ...people.stats(), ...directory.stats(),
    };
  }

  // An invite turns into a race on the day, with everyone who is going already on the start list.
  const races = {
    open(b, names, req) {
      const made = createRace(b, req), race = find(made.code);
      for (const { name, squad } of names) onSquad(race, addEntry(race, name, null), squad);
      return made;
    },
    // Late answers still reach the start list, until the race starts. Names someone already picked up stay.
    sync(c, before, after) {
      const race = q("SELECT * FROM races WHERE code = ? AND status = 'open'").get(c), same = (a, b) => a.name.toLowerCase() === b.name.toLowerCase();
      if (!race) return;
      for (const g of before) if (!after.some((x) => same(x, g))) q('DELETE FROM entries WHERE race_id = ? AND lower(name) = lower(?) AND key_hash IS NULL').run(race.id, g.name);
      for (const g of after) {
        const was = before.find((x) => same(x, g)), known = q('SELECT id FROM entries WHERE race_id = ? AND lower(name) = lower(?)').get(race.id, g.name);
        if (!was && !known) onSquad(race, addEntry(race, g.name, null), g.squad);
        else if (known && was && was.squad !== g.squad) q('UPDATE entries SET squad = ? WHERE id = ?').run(JSON.parse(race.squads).includes(g.squad) ? g.squad : null, known.id);
      }
    },
    // Hands a guest their own racer, so their phone can time them.
    claim(c, name, device, req) {
      const race = find(c), known = q('SELECT * FROM entries WHERE race_id = ? AND lower(name) = lower(?)').get(race.id, name);
      return known && (!known.key_hash || known.device === device) ? addEntry(race, name, device, req, true, true) : null;
    },
  };
  const events = makeEvents({ db, q, limit, now, who, push, races, maxRacers: MAX_ENTRIES, site: contact }), clubs = makeClubs({ db, q, limit, now, who, events });
  people = makePeople({ db, q, limit, now, mail, push, brief: { streak: streaks.brief } });
  const directory = makeDirectory({ q, db, limit, now, who }), desk = makeDesk({ q, db, limit, now, mail, people, email });

  const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const files = new Map();
  for (const f of ['index.html', 'app.js', 'ui.js', 'board.js', 'streak.js', 'plans.js', 'courses.js', 'races.js', 'consent.js', 'find.js', 'checklist.js', 'gps.js', 'waiver.js', 'desk.js', 'event.js', 'club.js', 'live.js', 'profile.js', 'remind.js', 'sw.js', 'qrcode.js', 'icons.js', 'style.css', ...[...COVERS, 'ski', 'row', 'pull', 'burpee', 'carry', 'lunge', 'coach-happy', 'coach-watch', 'coach-asleep', 'coach-win'].flatMap((n) => (n.startsWith('coach') ? [`img/${n}.webp`] : [`img/${n}.webp`, `img/${n}-s.webp`])), ...COVERS.map((n) => `img/og-${n}.jpg`), 'icon.svg', 'icon-180.png', 'icon-512.png', 'coach-192.png', 'badge-96.png', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2']) {
    files.set(`/${f}`, { body: readFileSync(join(PUBLIC, f)), type: TYPE[extname(f)] });
  }
  // Code lives under an address that changes with every release, so phones can keep it for a year and never run a stale mix.
  const source = [...files].filter(([f]) => /\.(js|css)$/.test(f)), build = `/v/${hash(source.map(([, x]) => x.body).join('')).slice(0, 10)}`;
  for (const [, x] of source) x.br = brotliCompressSync(x.body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
  const html = files.get('/index.html').body.toString().replaceAll('{{build}}', build).replace('{{mail}}', mail.on ? 'on' : 'off')
    .replace('{{modules}}', source.filter(([f]) => /\.js$/.test(f) && !/^\/(sw|app)\.js$/.test(f)).map(([f]) => `<link rel="modulepreload" href="${build}${f}">`).join('\n'));
  const manifest = (name, start) => JSON.stringify({
    name, short_name: name.slice(0, 20), id: start, start_url: start, scope: '/', display: 'standalone', background_color: '#0c0e0d', theme_color: '#0c0e0d',
    icons: [{ src: '/icon-180.png', sizes: '180x180', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  });
  const first = '<link rel="preload" as="image" fetchpriority="high" imagesizes="100vw" imagesrcset="/img/run-s.webp?v=3 520w, /img/run.webp?v=3 800w">';
  const page = (title, description, image = 'crew', app = '', hero = '') => html.replace('{{first}}', hero).replaceAll('{{title}}', () => esc(title)).replaceAll('{{description}}', () => esc(description))
    .replaceAll('{{image}}', `${contact}/img/og-${image}.jpg?v=2`).replace('/app.webmanifest', `${app}/app.webmanifest`);

  const pages = makePages({ site: contact, contact: email, css: `${build}/style.css`, mailer: post.mailgun ? 'Mailgun' : 'Resend' });
  // Only pages meant for everyone may show up in search.
  const listed = (...a) => page(...a).replace('<meta name="robots" content="noindex">', '');

  async function body(req, max = 8192) {
    let s = '';
    for await (const chunk of req) {
      s += chunk;
      if (s.length > max) throw new Problem(413, 'That is too much text.');
    }
    try {
      const b = s ? JSON.parse(s) : {};
      if (b && typeof b === 'object' && !Array.isArray(b)) return b;
    } catch { /* fall through */ }
    throw new Problem(400, 'That request was not valid.');
  }

  async function handle(req, res) {
    const send = (status, content, type, { br, keep } = {}) => {
      const takes = req.headers['accept-encoding'] || '', words = /^(text|application)\//.test(type);
      const packed = !words ? null : br && /\bbr\b/.test(takes) ? 'br' : /\bgzip\b/.test(takes) && content.length > 1000 ? 'gzip' : null;
      if (packed) content = packed === 'br' ? br : gzipSync(content);
      res.writeHead(status, {
        'content-type': type, 'cache-control': keep ? 'public, max-age=31536000, immutable' : /^(font|image\/(webp|jpeg))/.test(type) ? 'public, max-age=604800' : type === TYPE['.html'] ? 'no-cache' : 'no-store',
        ...(words && { vary: 'accept-encoding' }), ...(packed && { 'content-encoding': packed }),
        'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
        'content-security-policy': "default-src 'self'; img-src 'self' blob: data:; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    };
    const json = (status, o) => send(status, JSON.stringify(o), 'application/json');
    try {
      const { pathname: path, searchParams } = new URL(req.url, 'http://x');
      const get = req.method === 'GET' || req.method === 'HEAD';
      if (path === '/health') return json(200, { ok: true });
      if (path === '/api/app' && get) return json(200, { mail: mail.on });
      if (path === '/api/stats' && get) {
        limit(req, 'stats', 30, 60_000);
        if (!adminKey || !same(hash(req.headers['x-admin-key'] || ''), hash(adminKey))) throw new Problem(403, 'Wrong key.');
        return json(200, stats());
      }
      if (path === '/api/races' && req.method === 'POST') return json(201, createRace(await body(req), req));
      if (path === '/api/boards' && req.method === 'POST') return json(201, boards.create(await body(req), req));
      const bm = path.match(/^\/api\/boards\/([a-z0-9]{8})(?:\/([a-z]+))?$/);
      if (bm && !bm[2] && get) return json(200, boards.view(boards.find(bm[1]), req));
      if (bm && bm[2] && Object.hasOwn(boards.actions, bm[2]) && req.method === 'POST') {
        limit(req, 'write', 300, 60_000);
        const b = await body(req);
        const made = boards.actions[bm[2]](boards.find(bm[1]), b, req);
        return json(200, bm[2] === 'delete' ? {} : { made, board: boards.view(boards.find(bm[1]), req) });
      }
      if (path === '/api/push' && get) return json(200, { key: push.publicKey });
      if (path === '/api/streaks' && req.method === 'POST') return json(201, streaks.create(await body(req), req));
      const sm = path.match(/^\/api\/streaks\/([a-z0-9]{8})(?:\/([a-z]+))?$/);
      if (sm && !sm[2] && get) return json(200, streaks.view(streaks.find(sm[1]), req));
      if (sm && sm[2] && Object.hasOwn(streaks.actions, sm[2]) && req.method === 'POST') {
        limit(req, 'write', 300, 60_000);
        const b = await body(req), made = streaks.actions[sm[2]](streaks.find(sm[1]), b, req);
        return json(200, sm[2] === 'delete' ? {} : { made, streak: streaks.view(streaks.find(sm[1]), req) });
      }
      if (path === '/api/find' && get) { limit(req, 'find', 120, 60_000); return json(200, directory.list(searchParams)); }
      if (path === '/api/report' && req.method === 'POST') return json(200, directory.report(await body(req), req));
      if (path === '/api/cities' && get) { limit(req, 'find', 120, 60_000); return json(200, { cities: suggest(text(searchParams.get('q') || '', 60, 'the city', false)) }); }
      if (path === '/api/contact' && req.method === 'POST') return json(200, desk.write(await body(req), req));
      const am = path.match(/^\/api\/admin\/(list|emails|block|desk|done|news)$/);
      if (am && (['block', 'done', 'news'].includes(am[1]) ? req.method === 'POST' : get)) {
        limit(req, 'stats', 30, 60_000);
        if (!adminKey || !same(hash(req.headers['x-admin-key'] || ''), hash(adminKey))) throw new Problem(403, 'Wrong key.');
        if (am[1] === 'emails') return send(200, directory.admin.emails(), 'text/csv; charset=utf-8');
        if (am[1] === 'desk') return json(200, desk.view());
        if (am[1] === 'done') return json(200, desk.done(await body(req)));
        if (am[1] === 'news') return json(200, desk.news(await body(req, 16_384)));
        if (am[1] === 'block') directory.admin.block(await body(req));
        return json(200, { listings: directory.admin.list() });
      }
      const pm = path.match(/^\/api\/me\/([a-z]+)$/);
      if (pm && Object.hasOwn(people.actions, pm[1]) && req.method === 'POST') {
        limit(req, 'write', 300, 60_000);
        return json(200, await people.actions[pm[1]](await body(req, pm[1] === 'edit' ? 90_000 : 16_384), req));
      }
      const pv = path.match(/^\/api\/people\/([a-z0-9]{8})$/);
      if (pv && get) return json(200, people.view(pv[1]));
      const xm = path.match(/^\/api\/(events|clubs)(?:\/([a-z0-9]{8})(?:\/([a-z]+))?)?$/);
      if (xm) {
        const [, kind, c, verb] = xm, it = kind === 'events' ? events : clubs;
        if (!c && req.method === 'POST') return json(201, it.create(await body(req), req));
        if (c && !verb && get) return json(200, it.view(it.find(c), req));
        if (verb && Object.hasOwn(it.actions, verb) && req.method === 'POST') {
          limit(req, 'write', 300, 60_000);
          const b = await body(req, verb === 'waiver' ? 40_000 : 8192), made = it.actions[verb](it.find(c), b, req);
          return json(200, verb === 'delete' ? {} : { made, view: it.view(it.find(c), req) });
        }
      }
      const m = path.match(/^\/api\/races\/([a-z0-9]{8})(?:\/([a-z]+))?$/);
      if (m && !m[2] && get) return json(200, view(find(m[1]), req));
      if (m && m[2] && Object.hasOwn(actions, m[2]) && req.method === 'POST') {
        limit(req, 'write', 300, 60_000);
        const b = await body(req);
        const made = actions[m[2]](find(m[1]), b, req);
        return json(200, m[2] === 'delete' ? {} : { made, race: view(find(m[1]), req) });
      }
      if (path.startsWith('/api/')) throw new Problem(404, 'Not found.');
      // Turning emails off. Opening the link only asks, because mail programs open links by themselves. The button, or the mail program's own, does it.
      if (path === '/email-off' && (get || req.method === 'POST')) {
        limit(req, 'write', 300, 60_000);
        const [p, t, k] = ['p', 't', 'k'].map((x) => searchParams.get(x) || ''), ok = mail.mayStop(p, t, k);
        if (ok && !get) people.stop(p, t);
        return send(ok ? 200 : 400, pages.emailOff(ok ? (get ? 'ask' : 'done') : 'bad', t), TYPE['.html']);
      }
      if (!get) throw new Problem(405, 'Not allowed.');
      // An open tab may still ask for the release before this one. It gets today's file, but isn't told to keep it.
      const vm = path.match(/^(\/v\/[0-9a-f]{10})(\/[a-z0-9-]+\.(?:js|css))$/), file = files.get(vm ? vm[2] : path);
      if (file && path !== '/index.html') return send(200, file.body, file.type, { br: file.br, keep: vm ? vm[1] === build : searchParams.has('v') || /^\/fonts\//.test(path) });
      const face = path.match(/^\/face\/([a-z0-9]{8})\.jpg$/), img = face && people.photo(face[1]);
      if (img) return send(200, img, 'image/jpeg');
      const r = path.match(/^\/r\/([a-z0-9]{8})$/);
      const race = r && q('SELECT * FROM races WHERE code = ?').get(r[1]);
      if (race) return send(200, page(race.name, race.status === 'done' ? 'See the results.' : 'You’re invited. Tap to join the race.'), TYPE['.html']);
      const bp = path.match(/^\/b\/([a-z0-9]{8})(?:\/tv)?$/);
      const board = bp && q('SELECT name FROM boards WHERE code = ?').get(bp[1]);
      if (board) return send(200, page(board.name, 'See today’s challenge and post your score.'), TYPE['.html']);
      if (path === '/app.webmanifest') return send(200, manifest('Rematch', '/'), 'application/manifest+json');
      const sp = path.match(/^\/s\/([a-z0-9]{8})(\/app\.webmanifest)?$/);
      const streak = sp && q('SELECT name FROM streaks WHERE code = ?').get(sp[1]);
      // Each group installs as its own icon that opens straight on the group.
      if (streak && sp[2]) return send(200, manifest(streak.name, `/s/${sp[1]}`), 'application/manifest+json');
      if (streak) return send(200, page(streak.name, 'Do the list every day. Keep each other honest.', 'crew', `/s/${sp[1]}`), TYPE['.html']);
      const ep = path.match(/^\/([ec])\/([a-z0-9]{8})(\/app\.webmanifest|\/event\.ics)?$/);
      const row = ep && q(`SELECT * FROM ${ep[1] === 'e' ? 'events' : 'clubs'} WHERE code = ?`).get(ep[2]);
      if (row && ep[3] === '/app.webmanifest') return send(200, manifest(row.name, `/${ep[1]}/${ep[2]}`), 'application/manifest+json');
      if (row && ep[1] === 'e' && ep[3]) return send(200, events.ics(events.read(row)), 'text/calendar; charset=utf-8');
      if (row && !ep[3]) {
        return send(200, ep[1] === 'e' ? page(row.name, row.status === 'cancelled' ? 'This one is cancelled.' : `You’re invited. ${when(row.starts, row.tz)}. Tap to RSVP.`, row.cover, `/e/${ep[2]}`)
          : page(row.name, 'Join the run club. Every pace is welcome.', 'run', `/c/${ep[2]}`), TYPE['.html']);
      }
      if (pages.get(path)) return send(200, pages.get(path), TYPE['.html']);
      if (path === '/robots.txt') return send(200, pages.robots(), 'text/plain; charset=utf-8');
      if (path === '/sitemap.xml') return send(200, pages.sitemap(), 'application/xml');
      if (path === '/find') return send(200, listed('Find a race or run club', 'Public races, field days and run clubs, open to anyone.', 'xc'), TYPE['.html']);
      if (path === '/plan') return send(200, page('Plan something', 'Send an invite, see who’s in, and race on the day.', 'field'), TYPE['.html']);
      if (path === '/club') return send(200, page('Start a run club', 'One link. A run every week, set up for you.', 'run'), TYPE['.html']);
      if (path === '/streak') return send(200, page('Group streak', 'A daily list, a streak each, and friends who notice.'), TYPE['.html']);
      if (path === '/challenge') return send(200, page('Daily challenge board', 'A new challenge for your gym every day. No app to install.'), TYPE['.html']);
      if (path === '/contact') return send(200, page('Contact us', 'Ask a question or report a problem.'), TYPE['.html']);
      const known = ['/', '/new', '/stats', '/me'].includes(path);
      return send(known ? 200 : 404, (path === '/' ? listed : page)('Rematch', 'Plan a 5K, a cross country meet, a field day or a run club. One link, no app to install.', 'crew', '', path === '/' ? first : ''), TYPE['.html']);
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      if (!res.headersSent) json(e.status || 500, { error: e instanceof Problem ? e.message : 'Something broke on our side. Try again.' });
    }
  }
  const server = httpServer(handle);
  server.on('close', () => db.close());
  server.sweep = () => { streaks.sweep(); events.sweep(); clubs.sweep(); push.sweep(); mail.kick(); };
  server.mail = mail;
  server.settled = async () => { await streaks.settled(); await events.settled(); await mail.settled(); await push.settled(); };
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.DATA_DIR || join(dirname(PUBLIC), 'data');
  mkdirSync(dir, { recursive: true });
  const port = Number(process.env.PORT) || 3000;
  const site = process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`) || undefined;
  const server = createApp({
    contact: site, email: process.env.CONTACT_EMAIL, mail: { key: process.env.RESEND_API_KEY?.trim(), mailgun: process.env.MAILGUN_API_KEY?.trim(), from: process.env.EMAIL_FROM, address: process.env.POSTAL_ADDRESS },
    file: join(dir, 'rematch.db'), adminKey: process.env.ADMIN_KEY, trustProxy: process.env.TRUST_PROXY === '1',
  }).listen(port, () => console.log(`Rematch is on http://localhost:${port}`));
  const clock = setInterval(() => { try { server.sweep(); } catch (e) { console.error(e); } }, 60_000);
  process.on('SIGTERM', () => {
    clearInterval(clock); server.close(() => process.exit(0)); server.closeAllConnections(); });
}
