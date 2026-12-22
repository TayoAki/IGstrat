// Rematch: small private races with friends. No dependencies; needs Node 22.13+.
import { createServer as httpServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), 'public');
const COUNTDOWN_MS = 10_000;
const MAX_ENTRIES = 30;
const DAY = 86_400_000;
const TYPES = ['run', 'relay', 'fitness', 'custom'];
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes

const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
const token = () => randomBytes(18).toString('base64url');
const code = () => [...randomBytes(8)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function text(value, max, label, required = true) {
  const v = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!v && required) throw new Problem(400, `Add ${label}.`);
  if (v.length > max) throw new Problem(400, `Keep ${label} under ${max} characters.`);
  return v;
}

export function createApp({ file = ':memory:', adminKey = '', trustProxy = false, now = Date.now } = {}) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS races (
      id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, host_hash TEXT NOT NULL,
      host_device TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, details TEXT NOT NULL,
      place TEXT NOT NULL, starts INTEGER, status TEXT NOT NULL DEFAULT 'open',
      start_at INTEGER, parent TEXT, next_code TEXT, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY, race_id INTEGER NOT NULL REFERENCES races(id) ON DELETE CASCADE,
      bib INTEGER NOT NULL, name TEXT NOT NULL, key_hash TEXT, device TEXT,
      finish_ms INTEGER, dnf INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS entries_race ON entries(race_id);
    CREATE INDEX IF NOT EXISTS races_host ON races(host_device);
  `);
  const q = (sql) => db.prepare(sql);

  const hits = new Map();
  function limit(req, bucket, max, windowMs) {
    const ip = (trustProxy && req.headers['x-real-ip']) || req.socket.remoteAddress;
    const id = `${bucket}:${ip}`, t = now();
    const h = hits.get(id);
    if (!h || h.until < t) hits.set(id, { n: 1, until: t + windowMs });
    else if (++h.n > max) throw new Problem(429, 'Too many tries. Wait a minute and try again.');
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < t) hits.delete(k);
  }

  const find = (c) => {
    const race = q('SELECT * FROM races WHERE code = ?').get(c);
    if (!race) throw new Problem(404, "We can't find that race. Check the link.");
    return race;
  };
  const isHost = (race, req) => same(hash(req.headers['x-host-key'] || ''), race.host_hash);
  const needHost = (race, req) => {
    if (!isHost(race, req)) throw new Problem(403, 'Only the host can do that.');
  };
  const entryOf = (race, id) => {
    const e = q('SELECT * FROM entries WHERE id = ? AND race_id = ?').get(Number(id) || 0, race.id);
    if (!e) throw new Problem(404, 'That racer is no longer in the race.');
    return e;
  };

  function addEntry(race, name, device) {
    const { n, bib } = q('SELECT COUNT(*) n, COALESCE(MAX(bib), 0) bib FROM entries WHERE race_id = ?').get(race.id);
    if (n >= MAX_ENTRIES) throw new Problem(409, `This race is full (${MAX_ENTRIES} max).`);
    if (q('SELECT 1 FROM entries WHERE race_id = ? AND lower(name) = lower(?)').get(race.id, name)) {
      throw new Problem(409, 'That name is taken. Add an initial.');
    }
    const key = device ? token() : null;
    const r = q('INSERT INTO entries (race_id, bib, name, key_hash, device, created) VALUES (?,?,?,?,?,?)')
      .run(race.id, bib + 1, name, key && hash(key), device, now());
    return { id: Number(r.lastInsertRowid), key };
  }

  function view(race, req) {
    const entries = q('SELECT id, bib, name, finish_ms, dnf FROM entries WHERE race_id = ? ORDER BY bib').all(race.id);
    return {
      now: now(), host: isHost(race, req), code: race.code, name: race.name, type: race.type,
      details: race.details, place: race.place, starts: race.starts, status: race.status,
      startAt: race.start_at, next: race.next_code,
      entries: entries.map((e) => ({ id: e.id, bib: e.bib, name: e.name, ms: e.finish_ms, dnf: !!e.dnf })),
    };
  }

  function createRace(b, req) {
    limit(req, 'create', 30, 3_600_000);
    const name = text(b.name, 60, 'a race name');
    const details = text(b.details, 300, 'the details', false);
    const place = text(b.place, 100, 'the place', false);
    const hostName = text(b.hostName, 30, 'your name', b.racing !== false);
    const device = text(b.device, 40, 'a device id');
    if (!TYPES.includes(b.type)) throw new Problem(400, 'Pick a race type.');
    const starts = b.starts == null ? null : Number(b.starts);
    if (starts !== null && !(starts > now() - DAY && starts < now() + 730 * DAY)) {
      throw new Problem(400, 'Pick a date in the next two years.');
    }
    let parent = null;
    if (b.parent) {
      parent = find(b.parent);
      needHost(parent, req);
      if (parent.next_code) throw new Problem(409, 'You already set up a rematch for this race.');
    }
    const c = code(), hostKey = token();
    db.exec('BEGIN');
    try {
      q(`INSERT INTO races (code, host_hash, host_device, name, type, details, place, starts, parent, created)
         VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(c, hash(hostKey), device, name, b.type, details, place, starts, parent?.code ?? null, now());
      const entry = b.racing === false ? null : addEntry(find(c), hostName, device);
      if (parent) q('UPDATE races SET next_code = ? WHERE id = ?').run(c, parent.id);
      db.exec('COMMIT');
      return { code: c, hostKey, entry };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  const actions = {
    join(race, b, req) {
      limit(req, 'join', 60, 600_000);
      if (race.status !== 'open') throw new Problem(409, 'This race has already started. Ask the host to add you.');
      return addEntry(race, text(b.name, 30, 'your name'), text(b.device, 40, 'a device id'));
    },
    add(race, b, req) {
      needHost(race, req);
      if (race.status === 'done') throw new Problem(409, 'This race is over.');
      return addEntry(race, text(b.name, 30, 'a name'), null);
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
      q('UPDATE entries SET finish_ms = NULL, dnf = 0 WHERE race_id = ?').run(race.id);
    },
    finish(race, b, req) {
      const e = entryOf(race, b.id);
      const own = e.key_hash && same(hash(b.key || ''), e.key_hash);
      if (!own && !isHost(race, req)) throw new Problem(403, 'You can only finish yourself.');
      // A tap saved offline may arrive late, but it must belong to this start.
      if (race.status === 'open' || b.startAt !== race.start_at) throw new Problem(409, 'That race was restarted.');
      if (e.finish_ms !== null) return;
      if (e.dnf === 1 && !isHost(race, req)) throw new Problem(409, 'The host marked you as not finishing.');
      const at = Number(b.at);
      const tapped = Number.isFinite(at) && at <= now() ? at : now();
      if (tapped < race.start_at) throw new Problem(409, 'The race has not started yet.');
      q('UPDATE entries SET finish_ms = ?, dnf = 0 WHERE id = ?').run(Math.round(tapped - race.start_at), e.id);
    },
    undo(race, b, req) {
      needHost(race, req);
      q('UPDATE entries SET finish_ms = NULL, dnf = 0 WHERE id = ?').run(entryOf(race, b.id).id);
      q("UPDATE races SET status = 'running' WHERE id = ? AND status = 'done'").run(race.id);
    },
    dnf(race, b, req) {
      needHost(race, req);
      if (race.status !== 'running') throw new Problem(409, 'The race is not running.');
      q('UPDATE entries SET dnf = 1, finish_ms = NULL WHERE id = ?').run(entryOf(race, b.id).id);
    },
    remove(race, b, req) {
      const e = entryOf(race, b.id);
      const own = race.status === 'open' && e.key_hash && same(hash(b.key || ''), e.key_hash);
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
    };
  }

  const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  const files = new Map();
  for (const f of ['index.html', 'app.js', 'style.css', 'icon.svg', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2']) {
    files.set(`/${f}`, { body: readFileSync(join(PUBLIC, f)), type: TYPE[extname(f)] });
  }
  const html = files.get('/index.html').body.toString();
  const page = (title, description) => html.replaceAll('{{title}}', () => esc(title)).replaceAll('{{description}}', () => esc(description));

  async function body(req) {
    let s = '';
    for await (const chunk of req) {
      s += chunk;
      if (s.length > 8192) throw new Problem(413, 'That is too much text.');
    }
    try {
      const b = s ? JSON.parse(s) : {};
      if (b && typeof b === 'object' && !Array.isArray(b)) return b;
    } catch { /* fall through */ }
    throw new Problem(400, 'That request was not valid.');
  }

  async function handle(req, res) {
    const send = (status, content, type) => {
      res.writeHead(status, {
        'content-type': type, 'cache-control': type === 'font/woff2' ? 'public, max-age=604800' : 'no-store',
        'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
        'content-security-policy': "default-src 'self'; img-src 'self' blob: data:; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    };
    const json = (status, o) => send(status, JSON.stringify(o), 'application/json');
    try {
      const path = new URL(req.url, 'http://x').pathname;
      const get = req.method === 'GET' || req.method === 'HEAD';
      if (path === '/health') return json(200, { ok: true });
      if (path === '/api/stats' && get) {
        limit(req, 'stats', 30, 60_000);
        if (!adminKey || !same(hash(req.headers['x-admin-key'] || ''), hash(adminKey))) throw new Problem(403, 'Wrong key.');
        return json(200, stats());
      }
      if (path === '/api/races' && req.method === 'POST') return json(201, createRace(await body(req), req));
      const m = path.match(/^\/api\/races\/([a-z0-9]{8})(?:\/([a-z]+))?$/);
      if (m && !m[2] && get) return json(200, view(find(m[1]), req));
      if (m && m[2] && Object.hasOwn(actions, m[2]) && req.method === 'POST') {
        limit(req, 'write', 300, 60_000);
        const b = await body(req);
        const made = actions[m[2]](find(m[1]), b, req);
        return json(200, m[2] === 'delete' ? {} : { made, race: view(find(m[1]), req) });
      }
      if (path.startsWith('/api/')) throw new Problem(404, 'Not found.');
      if (!get) throw new Problem(405, 'Not allowed.');
      if (files.has(path) && path !== '/index.html') return send(200, files.get(path).body, files.get(path).type);
      const r = path.match(/^\/r\/([a-z0-9]{8})$/);
      const race = r && q('SELECT * FROM races WHERE code = ?').get(r[1]);
      if (race) return send(200, page(race.name, race.status === 'done' ? 'See the results.' : 'You’re invited. Tap to join the race.'), TYPE['.html']);
      const known = path === '/' || path === '/stats';
      return send(known ? 200 : 404, page('Rematch', 'Turn your friends into a race. No app, no accounts.'), TYPE['.html']);
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      if (!res.headersSent) json(e.status || 500, { error: e instanceof Problem ? e.message : 'Something broke on our side. Try again.' });
    }
  }
  const server = httpServer(handle);
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.DATA_DIR || join(dirname(PUBLIC), 'data');
  mkdirSync(dir, { recursive: true });
  const port = Number(process.env.PORT) || 3000;
  const server = createApp({
    file: join(dir, 'rematch.db'), adminKey: process.env.ADMIN_KEY, trustProxy: process.env.TRUST_PROXY === '1',
  }).listen(port, () => console.log(`Rematch is on http://localhost:${port}`));
  process.on('SIGTERM', () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
}
