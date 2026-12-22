// The public side: races and run clubs that chose to be listed, reports about them, and what the owner of the site can do.
import { Problem, text } from './lib.js';
import { kmBetween, lookup } from './cities.js';

const HIDE_AT = 3; // reports from this many different people take a listing down until the owner looks
export function makeDirectory({ q, db, limit, now, who, events, clubs }) {
  db.exec('CREATE TABLE IF NOT EXISTS reports (kind TEXT NOT NULL, code TEXT NOT NULL, person_id INTEGER NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, code, person_id))');
  const tableOf = (kind) => { if (!['event', 'club'].includes(kind)) throw new Problem(400, 'Pick a listing.'); return `${kind}s`; };
  const find = (kind, c) => { const r = q(`SELECT * FROM ${tableOf(kind)} WHERE code = ? AND public = 1`).get(String(c)); if (!r) throw new Problem(404, 'That listing is gone.'); return r; };

  const RADIUS = [16, 40, 80, 160, 400];
  function list(params) {
    const words = text(params.get('q') || '', 60, 'the search', false), like = `%${words.replace(/[\\%_]/g, '\\$&')}%`, type = params.get('type') || 'all';
    const lat = Number(params.get('lat') ?? NaN), lon = Number(params.get('lon') ?? NaN), here = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null, asked = Number(params.get('within'));
    // A place name also finds what's around it, not just listings that typed the same city.
    const place = words ? lookup(words) : null, from = here || place, within = RADIUS.includes(asked) ? asked : 80;
    const far = (r) => (from && r.lat != null ? Math.round(kmBetween(from, r) * 10) / 10 : null), match = (r) => r.hit === 1, close = (r) => r.km != null && r.km <= within;
    const pick = (rows) => rows.map((r) => ({ ...r, km: far(r) })).filter((r) => (here ? close(r) && match(r) : match(r) || (place && close(r))));
    const tidy = ({ id, lat: a, lon: b, hit, ...r }) => r, hit = `(name LIKE ? ESCAPE '\\' OR city LIKE ? ESCAPE '\\') hit`;
    const near = (a, b) => (a.km ?? 1e9) - (b.km ?? 1e9);
    const races = type === 'clubs' ? [] : pick(q(`SELECT code, name, kind, cover, starts, tz, city, cap, id, lat, lon, ${hit} FROM events WHERE public = 1 AND blocked = 0 AND status <> 'cancelled' AND starts > ? ORDER BY starts LIMIT 3000`).all(like, like, now()))
      .sort((a, b) => (here ? near(a, b) : 0)).slice(0, 60).map((e) => tidy({ ...e, going: q("SELECT COALESCE(SUM(1 + plus), 0) n FROM guests WHERE event_id = ? AND rsvp = 'yes'").get(e.id).n, by: q('SELECT name FROM guests WHERE event_id = ? AND host = 1').get(e.id)?.name ?? null }));
    const groups = type === 'races' ? [] : pick(q(`SELECT id, code, name, weekday, time, distance, city, lat, lon, ${hit}, (SELECT COUNT(*) FROM clubbers m WHERE m.club_id = clubs.id) members FROM clubs WHERE public = 1 AND blocked = 0 ORDER BY members DESC, name LIMIT 3000`).all(like, like))
      .sort((a, b) => (from ? near(a, b) : 0)).slice(0, 60).map(tidy);
    return { races, clubs: groups, from: here ? 'you' : place?.label ?? null, within: from ? within : null };
  }
  function report(b, req) {
    limit(req, 'report', 10, 3_600_000);
    const p = who.need(req), row = find(b.kind, b.code), reason = text(b.reason, 280, 'what’s wrong');
    q('INSERT OR REPLACE INTO reports (kind, code, person_id, reason, at) VALUES (?,?,?,?,?)').run(b.kind, row.code, p.id, reason, now());
    if (q('SELECT COUNT(*) n FROM reports WHERE kind = ? AND code = ?').get(b.kind, row.code).n >= HIDE_AT) q(`UPDATE ${tableOf(b.kind)} SET blocked = 1 WHERE id = ?`).run(row.id);
    return {};
  }
  const admin = {
    list: () => ['event', 'club'].flatMap((kind) => q(`SELECT code, name, city, blocked FROM ${kind}s WHERE public = 1 ORDER BY id DESC LIMIT 100`).all().map((r) => ({ kind, ...r, blocked: !!r.blocked, reports: q('SELECT reason, at FROM reports WHERE kind = ? AND code = ? ORDER BY at DESC').all(kind, r.code) }))).sort((a, b) => b.reports.length - a.reports.length),
    // Putting a listing back clears its reports, so one more doesn't take it straight down again.
    block(b) {
      const row = find(b.kind, b.code);
      q(`UPDATE ${tableOf(b.kind)} SET blocked = ? WHERE id = ?`).run(b.on ? 1 : 0, row.id);
      if (!b.on) q('DELETE FROM reports WHERE kind = ? AND code = ?').run(b.kind, row.code);
    },
    // Only people who agreed to emails, once each. Someone with two accounts who said no on either is left out. A leading = or + would run as a formula in a spreadsheet.
    emails() {
      const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
      return ['name,email,agreed_on,how', ...q('SELECT name, email, agreed, how FROM people p WHERE news = 1 AND NOT EXISTS (SELECT 1 FROM people o WHERE o.email = p.email AND (o.news = 0 OR o.id > p.id)) ORDER BY id').all().map((p) => [p.name, p.email, new Date(p.agreed).toISOString(), p.how].map(cell).join(','))].join('\n');
    },
  };
  const stats = () => ({ publicRaces: q('SELECT COUNT(*) n FROM events WHERE public = 1').get().n, publicClubs: q('SELECT COUNT(*) n FROM clubs WHERE public = 1').get().n });
  return { list, report, admin, stats };
}
