// Accounts. Everyone who enters their own details gives a name and an email, and gets one. It gathers the names one person used in races, invites, clubs, streaks and boards.
// There is no password: a phone holds a key, a passkey signs in on another phone, and a one-time code moves it across.
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import { Problem, addKey, code, emailAddress, hash, holds, phoneNumber, text, token, zone } from './lib.js';
import { checkSubscription } from './push.js';
import { distance } from './public/races.js';
import { WORDS, optsInBySigningUp } from './public/consent.js';

const BADGES = [1, 5, 10, 25, 50, 100, 200], CLASSIC = [[1.609, '1 mile'], [3, '3K'], [5, '5K'], [8, '8K'], [10, '10K'], [21.1, 'Half marathon'], [42.2, 'Marathon']];
// Where each kind of name lives: its table, its key column, the table it belongs to and the column that points there.
const KINDS = {
  race: { table: 'entries', keys: 'key_hash', home: 'races', by: 'race_id' }, event: { table: 'guests', keys: 'keys', home: 'events', by: 'event_id' }, club: { table: 'clubbers', keys: 'keys', home: 'clubs', by: 'club_id' },
  streak: { table: 'streakers', keys: 'keys', home: 'streaks', by: 'streak_id' }, board: { table: 'members', keys: 'key_hash', home: 'boards', by: 'board_id' },
};
const bytes = (s, max = 4096) => { if (typeof s !== 'string' || s.length > max) throw new Problem(400, 'That sign-in was not valid.'); return Buffer.from(s, 'base64url'); };

export function makePeople({ db, q, limit, now, mail, push, brief }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, photo BLOB, pic INTEGER, open INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL,
      email TEXT NOT NULL, phone TEXT NOT NULL, news INTEGER NOT NULL, agreed INTEGER, how TEXT);
    -- news: 1 means they agreed to emails. agreed and how record when, and the words they saw.
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, spki BLOB NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS moves (hash TEXT PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS links (kind TEXT NOT NULL, ref INTEGER NOT NULL, person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, code TEXT NOT NULL, PRIMARY KEY (kind, ref));
    CREATE TABLE IF NOT EXISTS hosting (kind TEXT NOT NULL, code TEXT NOT NULL, person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, PRIMARY KEY (kind, code, person_id));
    CREATE INDEX IF NOT EXISTS links_person ON links(person_id);
  `);
  // confirmed: when they proved the inbox is theirs. alerts: emails about things they joined.
  for (const [column, type] of [['confirmed', 'INTEGER'], ['alerts', 'INTEGER NOT NULL DEFAULT 1']]) if (!q('PRAGMA table_info(people)').all().some((c) => c.name === column)) db.exec(`ALTER TABLE people ADD COLUMN ${column} ${type}`);
  // Row numbers get used again after a delete, so a link must go with its row or it would point at a stranger.
  for (const [kind, k] of Object.entries(KINDS)) {
    db.exec(`CREATE TRIGGER IF NOT EXISTS unlink_${kind} AFTER DELETE ON ${k.table} BEGIN DELETE FROM links WHERE kind = '${kind}' AND ref = OLD.id; END;
      CREATE TRIGGER IF NOT EXISTS unhost_${kind} AFTER DELETE ON ${k.home} BEGIN DELETE FROM hosting WHERE kind = '${kind}' AND code = OLD.code; END;`);
  }

  const personOf = (req) => {
    const [id, key] = String(req.headers['x-person'] || '').split('.');
    const s = key && q('SELECT person_id FROM sessions WHERE hash = ?').get(hash(key));
    return s && s.person_id === Number(id) ? q('SELECT * FROM people WHERE id = ?').get(s.person_id) : null;
  };
  const need = (req) => { const p = personOf(req); if (!p) throw new Problem(401, 'Add your name and email first.'); return p; };
  const session = (p) => { const key = token(); q('INSERT INTO sessions (hash, person_id, at) VALUES (?,?,?)').run(hash(key), p, now()); return { id: p, key }; };

  // Who is behind these rows? Used to show photos on lists.
  const faces = (kind, ids) => {
    const out = new Map();
    if (ids.length) for (const r of q(`SELECT l.ref, p.code, p.pic FROM links l JOIN people p ON p.id = l.person_id WHERE l.kind = ? AND l.ref IN (${ids.map(() => '?').join(',')})`).all(kind, ...ids)) out.set(r.ref, { code: r.code, pic: r.pic });
    return out;
  };
  // A name on a profile can't be picked up by typing it, except by the same person on another phone.
  const guard = (kind, ref, req) => { const l = q('SELECT person_id FROM links WHERE kind = ? AND ref = ?').get(kind, ref); if (l && l.person_id !== personOf(req)?.id) throw new Problem(409, 'That name has an account. Sign in on the You tab to use it, or pick another name.'); };

  const link = (kind, ref, c, req) => { const p = need(req), k = KINDS[kind];
    // One person can add friends from the same phone. Only the first name in a place is theirs.
    if (!q(`SELECT 1 FROM links l JOIN ${k.table} t ON t.id = l.ref JOIN ${k.home} o ON o.id = t.${k.by} WHERE l.kind = ? AND l.person_id = ? AND o.code = ?`).get(kind, p.id, c)) q('INSERT OR IGNORE INTO links (kind, ref, person_id, code) VALUES (?,?,?,?)').run(kind, ref, p.id, c); };
  const hosts = (kind, c, req) => { q('INSERT OR IGNORE INTO hosting (kind, code, person_id) VALUES (?,?,?)').run(kind, c, need(req).id); };
  // A club member's answer for a run belongs to the same person.
  const follow = (from, ref, kind, other, c) => { q(`INSERT OR IGNORE INTO links (kind, ref, person_id, code) SELECT ?, ?, person_id, ? FROM links WHERE kind = ? AND ref = ?`).run(kind, other, c, from, ref); };

  // Reaches the person behind a name by email, when their phone can't get messages.
  const behind = (kind, ref) => (mail.on ? q('SELECT p.* FROM links l JOIN people p ON p.id = l.person_id WHERE l.kind = ? AND l.ref = ? AND p.confirmed IS NOT NULL AND p.alerts = 1').get(kind, ref) : null);
  const emailable = (kind, ref) => !!behind(kind, ref);
  const alert = (kind, ref, message) => { const p = behind(kind, ref); return !!p && mail.alert(p, message); };
  function stop(c, kind) {
    const p = q('SELECT email FROM people WHERE code = ?').get(String(c));
    if (p) q(kind === 'news' ? 'UPDATE people SET news = 0, agreed = NULL, how = NULL WHERE email = ?' : 'UPDATE people SET alerts = 0 WHERE email = ?').run(p.email);
  }

  // ---------- What a profile shows ----------
  function record(p) {
    const refs = (kind) => q('SELECT ref FROM links WHERE kind = ? AND person_id = ?').all(kind, p.id).map((r) => r.ref), races = [];
    for (const ref of refs('race')) {
      const e = q('SELECT e.*, r.code, r.name race, r.type, r.details, r.start_at, r.status FROM entries e JOIN races r ON r.id = e.race_id WHERE e.id = ?').get(ref);
      if (!e || e.finish_ms == null || e.status !== 'done') continue;
      const { faster, of } = q('SELECT COUNT(*) of, SUM(finish_ms < ?) faster FROM entries WHERE race_id = ? AND finish_ms IS NOT NULL').get(e.finish_ms, e.race_id);
      races.push({ code: e.code, name: e.race, type: e.type, at: e.start_at, ms: e.finish_ms, place: faster + 1, of, km: distance({ type: e.type, name: e.race, details: e.details }) });
    }
    races.sort((a, b) => b.at - a.at);
    const bests = CLASSIC.map(([km, label]) => { const r = races.filter((x) => x.km && Math.abs(x.km - km) < km * 0.012).sort((a, b) => a.ms - b.ms)[0]; return r && { label, ms: r.ms, at: r.at, type: r.type, code: r.code }; }).filter(Boolean);
    const clubs = refs('club').map((ref) => {
      const m = q('SELECT m.id, c.code, c.name FROM clubbers m JOIN clubs c ON c.id = m.club_id WHERE m.id = ?').get(ref);
      return m && { code: m.code, name: m.name, runs: q('SELECT COUNT(*) n FROM guests WHERE member_id = ? AND here = 1').get(m.id).n, awards: q('SELECT title, emblem, at FROM awards WHERE member_id = ? ORDER BY id DESC').all(m.id) };
    }).filter(Boolean), runs = clubs.reduce((n, c) => n + c.runs, 0);
    // A win needs someone to beat.
    return { races, bests, clubs, totals: { races: races.length, wins: races.filter((r) => r.place === 1 && r.of > 1).length, runs }, badges: BADGES.filter((n) => n <= runs), awards: clubs.flatMap((c) => c.awards).sort((a, b) => b.at - a.at) };
  }
  const card = (p) => ({ code: p.code, name: p.name, pic: p.pic, since: p.created, open: !!p.open });
  // Other people never see which races or clubs, because that says where someone will be.
  function view(c) {
    const p = q('SELECT * FROM people WHERE code = ?').get(c);
    if (!p) throw new Problem(404, 'That profile is gone.');
    if (!p.open) return card(p);
    const { bests, totals, badges, awards } = record(p);
    return { ...card(p), bests: bests.map(({ label, ms, type }) => ({ label, ms, type })), totals, badges, awards: awards.map(({ title, emblem }) => ({ title, emblem })) };
  }
  // The app's push addresses for whoever is behind this row.
  const phones = (kind, ref) => q('SELECT t.token FROM links l JOIN sessions s ON s.person_id = l.person_id JOIN phones t ON t.session = s.hash WHERE l.kind = ? AND l.ref = ? ORDER BY t.at DESC LIMIT 5').all(kind, ref).map((r) => r.token);
  const own = (p) => ({ ...card(p), email: p.email, phone: p.phone, news: !!p.news, mail: mail.on, confirmed: !!p.confirmed, alerts: !!p.alerts, ...record(p), passkeys: q('SELECT COUNT(*) n FROM passkeys WHERE person_id = ?').get(p.id).n, phones: q('SELECT COUNT(*) n FROM sessions WHERE person_id = ?').get(p.id).n,
    streaks: q("SELECT s.code, s.name FROM links l JOIN streakers m ON m.id = l.ref JOIN streaks s ON s.id = m.streak_id WHERE l.kind = 'streak' AND l.person_id = ?").all(p.id) });

  // ---------- Passkeys ----------
  const challenges = new Map();
  function challenge() {
    for (const [c, until] of challenges) if (until < now()) challenges.delete(c);
    if (challenges.size > 5000) throw new Problem(429, 'Too many tries. Wait a minute and try again.');
    const c = randomBytes(32).toString('base64url');
    challenges.set(c, now() + 5 * 60_000);
    return c;
  }
  // The browser vouches for the site, the challenge and that a person was there.
  function checked(b, req, type) {
    const client = bytes(b.client), auth = bytes(b.auth), bad = () => new Problem(400, 'That sign-in didn’t work. Try again.');
    let c;
    try { c = JSON.parse(client.toString()); } catch { throw bad(); }
    const until = challenges.get(c?.challenge);
    challenges.delete(c?.challenge);
    if (c?.type !== type || !(until >= now())) throw bad();
    let site;
    try { site = new URL(c.origin); } catch { throw bad(); }
    if (site.host !== req.headers.host || (site.protocol !== 'https:' && site.hostname !== 'localhost')) throw bad();
    if (auth.length < 37 || !auth.subarray(0, 32).equals(createHash('sha256').update(site.hostname).digest()) || !(auth[32] & 1)) throw bad();
    return Buffer.concat([auth, createHash('sha256').update(client).digest()]);
  }

  // ---------- Moving names between phones ----------
  const homeOf = (kind, c) => (Object.hasOwn(KINDS, kind) ? q(`SELECT id, host_hash FROM ${KINDS[kind].home} WHERE code = ?`).get(String(c)) : null);
  // Takes what this phone holds, keeps what it can prove, and hands back keys for everything else on the profile.
  function sync(p, items) {
    const list = (Array.isArray(items) ? items : []).slice(0, 40), have = new Set(), hosts = new Set();
    for (const it of list) {
      const home = homeOf(it?.kind, it?.code), k = home && KINDS[it.kind];
      if (!home) continue;
      const at = `${it.kind}:${it.code}`, row = it.id && q(`SELECT id, ${k.keys} keys FROM ${k.table} WHERE id = ? AND ${k.by} = ?`).get(Number(it.id) || 0, home.id);
      if (row && holds(row.keys, it.key)) {
        have.add(at);
        const mine = q(`SELECT 1 FROM links l JOIN ${k.table} t ON t.id = l.ref WHERE l.kind = ? AND l.person_id = ? AND t.${k.by} = ?`).get(it.kind, p.id, home.id);
        if (!mine) q('INSERT OR IGNORE INTO links (kind, ref, person_id, code) VALUES (?,?,?,?)').run(it.kind, row.id, p.id, String(it.code));
      }
      if (it.hostKey && holds(home.host_hash, it.hostKey)) { hosts.add(at); q('INSERT OR IGNORE INTO hosting (kind, code, person_id) VALUES (?,?,?)').run(it.kind, String(it.code), p.id); }
    }
    return { have, hosts };
  }
  function restore(p, have, hosts) {
    const out = new Map(), slot = (kind, c) => { const at = `${kind}:${c}`; if (!out.has(at)) out.set(at, { kind, code: c }); return out.get(at); };
    for (const l of q('SELECT * FROM links WHERE person_id = ? ORDER BY rowid DESC LIMIT 200').all(p.id)) {
      if (have.has(`${l.kind}:${l.code}`)) continue;
      const k = KINDS[l.kind], key = token(), row = q(`SELECT ${k.keys} keys FROM ${k.table} WHERE id = ?`).get(l.ref);
      q(`UPDATE ${k.table} SET ${k.keys} = ? WHERE id = ?`).run(addKey(row.keys, key), l.ref);
      Object.assign(slot(l.kind, l.code), { id: l.ref, key });
    }
    for (const o of q('SELECT * FROM hosting WHERE person_id = ? ORDER BY rowid DESC LIMIT 200').all(p.id)) {
      if (hosts.has(`${o.kind}:${o.code}`)) continue;
      const home = homeOf(o.kind, o.code), hostKey = token(), list = addKey(home.host_hash, hostKey);
      q(`UPDATE ${KINDS[o.kind].home} SET host_hash = ? WHERE code = ?`).run(list, o.code);
      if (o.kind === 'club') q('UPDATE events SET host_hash = ? WHERE club_id = ?').run(list, home.id);
      slot(o.kind, o.code).hostKey = hostKey;
    }
    return [...out.values()];
  }

  const actions = {
    create(b, req) {
      limit(req, 'profile', 60, 3_600_000);
      const name = text(b.name, 30, 'your name'), email = emailAddress(b.email), phone = phoneNumber(b.phone, 'your phone number'), auto = optsInBySigningUp(zone(b.tz)), news = auto || b.news === true;
      mail.sendCode(email);
      return { me: session(Number(q('INSERT INTO people (code, name, created, email, phone, news, agreed, how) VALUES (?,?,?,?,?,?,?,?)').run(code(), name, now(), email, phone, news ? 1 : 0, news ? now() : null, news ? (auto ? WORDS.us : WORDS.box) : null).lastInsertRowid)) };
    },
    view: (b, req) => own(need(req)),
    // Everything the app's first screen shows: invites, and races that didn't come from one.
    home(b, req) {
      const p = need(req), mine = (kind) => q('SELECT code FROM links WHERE kind = ?1 AND person_id = ?2 UNION SELECT code FROM hosting WHERE kind = ?1 AND person_id = ?2').all(kind, p.id).map((r) => r.code);
      const hosting = (kind, c) => !!q('SELECT 1 FROM hosting WHERE kind = ? AND code = ? AND person_id = ?').get(kind, c, p.id), row = (kind, c) => q('SELECT ref FROM links WHERE kind = ? AND code = ? AND person_id = ?').get(kind, c, p.id)?.ref ?? 0;
      const invites = mine('event').map((c) => {
        const e = q("SELECT id, code, name, kind, cover, starts, tz, status, race_code FROM events WHERE code = ?").get(c);
        return e && { code: e.code, name: e.name, kind: e.kind, cover: e.cover, starts: e.starts, tz: e.tz, status: e.status, race: e.race_code, host: hosting('event', c), rsvp: q('SELECT rsvp FROM guests WHERE id = ?').get(row('event', c))?.rsvp ?? null,
          going: q("SELECT COALESCE(SUM(1 + plus), 0) n FROM guests WHERE event_id = ? AND rsvp = 'yes'").get(e.id).n };
      }).filter(Boolean), used = new Set(invites.map((e) => e.race));
      const races = mine('race').filter((c) => !used.has(c)).map((c) => {
        const r = q('SELECT id, code, name, type, starts, start_at, status, created FROM races WHERE code = ?').get(c);
        return r && { code: r.code, name: r.name, type: r.type, starts: r.start_at ?? r.starts, status: r.status, made: r.created, host: hosting('race', c), racers: q('SELECT COUNT(*) n FROM entries WHERE race_id = ?').get(r.id).n, ms: q('SELECT finish_ms FROM entries WHERE id = ?').get(row('race', c))?.finish_ms ?? null };
      }).filter(Boolean);
      const streaks = mine('streak').map((c) => brief.streak(c, row('streak', c), hosting('streak', c))).filter(Boolean);
      return { invites, races, streaks };
    },
    edit(b, req) {
      const p = need(req);
      if (b.name !== undefined) q('UPDATE people SET name = ? WHERE id = ?').run(text(b.name, 30, 'your name'), p.id);
      if (b.email !== undefined && emailAddress(b.email) !== p.email) {
        limit(req, 'newemail', 10, 3_600_000);
        q('UPDATE people SET email = ?, confirmed = NULL WHERE id = ?').run(emailAddress(b.email), p.id);
        mail.sendCode(emailAddress(b.email));
      }
      if (b.alerts !== undefined) q('UPDATE people SET alerts = ? WHERE id = ?').run(b.alerts === true ? 1 : 0, p.id);
      if (b.phone !== undefined) q('UPDATE people SET phone = ? WHERE id = ?').run(phoneNumber(b.phone, 'your phone number'), p.id);
      if (b.news !== undefined && (b.news === true) !== !!p.news) q('UPDATE people SET news = ?, agreed = ?, how = ? WHERE id = ?').run(b.news === true ? 1 : 0, b.news === true ? now() : null, b.news === true ? `Settings: ${WORDS.box}` : null, p.id);
      if (b.open !== undefined) q('UPDATE people SET open = ? WHERE id = ?').run(b.open === true ? 1 : 0, p.id);
      if (b.photo === null) q('UPDATE people SET photo = NULL, pic = NULL WHERE id = ?').run(p.id);
      else if (b.photo !== undefined) {
        const jpeg = Buffer.from(String(b.photo), 'base64');
        if (jpeg.length > 60_000 || jpeg.length < 100 || jpeg.readUIntBE(0, 3) !== 0xffd8ff) throw new Problem(400, 'That photo didn’t work. Try another one.');
        q('UPDATE people SET photo = ?, pic = ? WHERE id = ?').run(jpeg, now(), p.id);
      }
      return own(need(req));
    },
    sync(b, req) {
      const p = need(req);
      db.exec('BEGIN');
      try {
        const { have, hosts } = sync(p, b.items), items = b.last === false ? [] : restore(p, new Set([...have, ...(Array.isArray(b.have) ? b.have : [])]), new Set([...hosts, ...(Array.isArray(b.hosts) ? b.hosts : [])]));
        db.exec('COMMIT');
        return { have: [...have], hosts: [...hosts], items };
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    challenge(b, req) { limit(req, 'signin', 30, 600_000); return { challenge: challenge() }; },
    passkey(b, req) {
      const p = need(req);
      checked(b, req, 'webauthn.create');
      const spki = bytes(b.publicKey);
      try { if (!['ec', 'rsa'].includes(createPublicKey({ key: spki, format: 'der', type: 'spki' }).asymmetricKeyType)) throw 0; } catch { throw new Problem(400, 'This phone’s passkey isn’t supported.'); }
      if (q('SELECT COUNT(*) n FROM passkeys WHERE person_id = ?').get(p.id).n >= 10) throw new Problem(409, 'You already have 10 passkeys.');
      if (q('SELECT 1 FROM passkeys WHERE id = ?').get(text(b.id, 1400, 'a passkey'))) throw new Problem(409, 'That passkey is already saved.');
      q('INSERT INTO passkeys (id, person_id, spki, at) VALUES (?,?,?,?)').run(b.id, p.id, spki, now());
      return own(p);
    },
    signin(b, req) {
      limit(req, 'signin', 30, 600_000);
      const signed = checked(b, req, 'webauthn.get'), k = q('SELECT * FROM passkeys WHERE id = ?').get(text(b.id, 1400, 'a passkey'));
      if (!k) throw new Problem(404, 'That passkey’s profile is gone. You can make a new one.');
      if (!verify('sha256', signed, createPublicKey({ key: Buffer.from(k.spki), format: 'der', type: 'spki' }), bytes(b.signature))) throw new Problem(403, 'That sign-in didn’t work. Try again.');
      return { me: session(k.person_id) };
    },
    // Where to send this phone's messages, or null once its notifications are off.
    phone(b, req) {
      limit(req, 'phone', 60, 3_600_000);
      need(req);
      const session = hash(String(req.headers['x-person']).split('.')[1]);
      if (b.token !== null && !/^Expo(nent)?PushToken\[[\w:-]{10,200}\]$/.test(b.token)) throw new Problem(400, 'This phone did not give us an address for messages.');
      q('DELETE FROM phones WHERE session = ? OR token = ?').run(session, b.token);
      if (b.token) q('INSERT INTO phones (token, session, at) VALUES (?,?,?)').run(b.token, session, now());
      return {};
    },
    // Shows a message on this phone right away, so people can see that it works.
    async test(b, req) {
      limit(req, 'test', 10, 3_600_000);
      need(req);
      const sent = await push.send(checkSubscription(b.sub), { title: 'It works!', body: 'This phone can get Rematch messages.', url: '/me', tag: 'test' });
      if (sent !== 'sent') throw new Problem(502, 'The message didn’t go through. Turn notifications off and on for this site, then try again.');
      return {};
    },
    sendcode(b, req) { limit(req, 'mailcode', 10, 3_600_000); const p = need(req); if (!p.confirmed) mail.sendCode(p.email); return {}; },
    confirm(b, req) {
      limit(req, 'signin', 30, 600_000);
      const p = need(req);
      mail.checkCode(p.email, b.code);
      mail.spend(p.email);
      q('UPDATE people SET confirmed = ? WHERE id = ?').run(now(), p.id);
      return own(need(req));
    },
    // Lost phone, no passkey: a code to their inbox gets them back in. The answer is the same whether or not we know the address.
    recover(b, req) {
      limit(req, 'mailcode', 10, 3_600_000);
      const email = emailAddress(b.email);
      if (q('SELECT 1 FROM people WHERE email = ?').get(email)) mail.sendCode(email);
      return {};
    },
    recovered(b, req) {
      limit(req, 'signin', 30, 600_000);
      const email = emailAddress(b.email);
      mail.checkCode(email, b.code);
      const found = q('SELECT * FROM people WHERE email = ? ORDER BY id DESC').all(email), p = found.length === 1 ? found[0] : found.find((x) => x.code === b.pick);
      if (!p) return { choices: found.slice(0, 10).map((x) => ({ code: x.code, name: x.name, since: x.created, things: q('SELECT (SELECT COUNT(*) FROM links WHERE person_id = ?1) + (SELECT COUNT(*) FROM hosting WHERE person_id = ?1) n').get(x.id).n })) };
      mail.spend(email);
      q('UPDATE people SET confirmed = COALESCE(confirmed, ?) WHERE id = ?').run(now(), p.id);
      return { me: session(p.id) };
    },
    // A code for another phone. It works once, for ten minutes.
    move(b, req) {
      const p = need(req), t = token();
      q('DELETE FROM moves WHERE person_id = ? OR until < ?').run(p.id, now());
      q('INSERT INTO moves (hash, person_id, until) VALUES (?,?,?)').run(hash(t), p.id, now() + 10 * 60_000);
      return { token: t };
    },
    arrive(b, req) {
      limit(req, 'signin', 30, 600_000);
      const m = q('SELECT * FROM moves WHERE hash = ? AND until >= ?').get(hash(b.token), now());
      if (!m) throw new Problem(404, 'That code has expired. Make a new one on your other phone.');
      q('DELETE FROM moves WHERE hash = ?').run(m.hash);
      return { me: session(m.person_id) };
    },
    signout(b, req) {
      const p = need(req), key = String(req.headers['x-person']).split('.')[1];
      if (b.everywhere === true) q('DELETE FROM sessions WHERE person_id = ? AND hash <> ?').run(p.id, hash(key));
      else q('DELETE FROM sessions WHERE hash = ?').run(hash(key));
      return b.everywhere === true ? own(p) : {};
    },
    delete(b, req) { q('DELETE FROM people WHERE id = ?').run(need(req).id); return {}; },
  };
  const photo = (c) => { const p = q('SELECT photo FROM people WHERE code = ?').get(c); return p?.photo ? Buffer.from(p.photo) : null; };
  // News goes to people who said yes and proved the address is theirs, once each.
  const readers = () => q('SELECT * FROM people p WHERE news = 1 AND confirmed IS NOT NULL AND NOT EXISTS (SELECT 1 FROM people o WHERE o.email = p.email AND (o.news = 0 OR (o.confirmed IS NOT NULL AND o.id > p.id)))').all();
  const stats = () => ({ emailsConfirmed: q('SELECT COUNT(*) n FROM people WHERE confirmed IS NOT NULL').get().n, profiles: q('SELECT COUNT(*) n FROM people').get().n, emailsAgreed: q('SELECT COUNT(*) n FROM people WHERE news = 1').get().n });
  return { actions, view, photo, faces, guard, link, hosts, follow, personOf, need, emailable, alert, phones, stop, readers, stats };
}
