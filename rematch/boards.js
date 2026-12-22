// Daily challenge boards: one permanent link per gym or group, a new challenge every day.
import { DAY, Problem, code, hash, holds, text, token } from './lib.js';
import { POOLS } from './challenges.js';

const MAX_MEMBERS = 500;
const RANGE = { time: [10, 14_400], reps: [1, 5000], metres: [1, 50_000] };
const ORDER = (kind) => `s.scaled, s.value ${kind === 'time' ? 'ASC' : 'DESC'}, s.at`;
const shift = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);

export function makeBoards({ db, q, limit, now, who: people }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS boards (
      id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, host_hash TEXT NOT NULL,
      name TEXT NOT NULL, kit TEXT NOT NULL, tz TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS days (
      board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE, day TEXT NOT NULL,
      title TEXT NOT NULL, details TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (board_id, day));
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY, board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      name TEXT NOT NULL, key_hash TEXT);
    CREATE TABLE IF NOT EXISTS scores (
      member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, board_id INTEGER NOT NULL,
      day TEXT NOT NULL, value INTEGER NOT NULL, scaled INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (member_id, day));
    CREATE INDEX IF NOT EXISTS members_board ON members(board_id);
    CREATE INDEX IF NOT EXISTS scores_board ON scores(board_id, day);
  `);

  const find = (c) => {
    const b = q('SELECT * FROM boards WHERE code = ?').get(c);
    if (!b) throw new Problem(404, "We can't find that board. Check the link.");
    return b;
  };
  const isHost = (board, req) => holds(board.host_hash, req.headers['x-host-key']);
  const needHost = (board, req) => { if (!isHost(board, req)) throw new Problem(403, 'Only the coach can do that.'); };
  const today = (board) => new Intl.DateTimeFormat('en-CA', { timeZone: board.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now());

  // Saved on first use, so changing the built-in list never rewrites a past day.
  function challenge(board, day) {
    const get = () => q('SELECT day, title, details, kind FROM days WHERE board_id = ? AND day = ?').get(board.id, day);
    const found = get();
    if (found) return found;
    const pool = POOLS[board.kit], p = pool[(Date.parse(day) / DAY + board.id) % pool.length];
    q('INSERT INTO days (board_id, day, title, details, kind) VALUES (?,?,?,?,?)').run(board.id, day, p.title, p.details, p.kind);
    return get();
  }
  const scores = (board, day, kind) => q(`SELECT m.id, m.name, s.value, s.scaled FROM scores s JOIN members m ON m.id = s.member_id
    WHERE s.board_id = ? AND s.day = ? ORDER BY ${ORDER(kind)}`).all(board.id, day).map((s) => ({ ...s, scaled: !!s.scaled }));

  function view(board, req) {
    const day = today(board), host = isHost(board, req), c = challenge(board, day);
    const yesterday = shift(day, -1), y = q('SELECT title, kind FROM days WHERE board_id = ? AND day = ?').get(board.id, yesterday);
    const winner = y && scores(board, yesterday, y.kind)[0];
    const monday = shift(day, -((new Date(day).getUTCDay() + 6) % 7));
    return {
      host, code: board.code, name: board.name, kit: board.kit, monday, today: c, scores: scores(board, day, c.kind),
      yesterday: winner ? { ...y, name: winner.name, value: winner.value } : null,
      week: q(`SELECT m.id, m.name, COUNT(*) days, GROUP_CONCAT(s.day) dates FROM scores s JOIN members m ON m.id = s.member_id
        WHERE s.board_id = ? AND s.day BETWEEN ? AND ? GROUP BY m.id ORDER BY days DESC, m.name`).all(board.id, monday, day).map((w) => ({ ...w, dates: w.dates.split(',') })),
      ...(host && {
        tomorrow: challenge(board, shift(day, 1)),
        members: q('SELECT id, name, key_hash IS NOT NULL phone FROM members WHERE board_id = ? ORDER BY name').all(board.id),
      }),
    };
  }

  function create(b, req) {
    people.need(req);
    limit(req, 'create', 30, 3_600_000);
    const name = text(b.name, 60, 'a name');
    if (!Object.hasOwn(POOLS, b.kit)) throw new Problem(400, 'Pick what equipment you have.');
    try { new Intl.DateTimeFormat('en', { timeZone: text(b.tz, 60, 'a time zone') }); } catch { throw new Problem(400, 'That time zone is not valid.'); }
    const c = code(), hostKey = token();
    q('INSERT INTO boards (code, host_hash, name, kit, tz, created) VALUES (?,?,?,?,?,?)').run(c, hash(hostKey), name, b.kit, b.tz, now());
    people.hosts('board', c, req);
    return { code: c, hostKey };
  }

  const memberOf = (board, id) => {
    const m = q('SELECT * FROM members WHERE id = ? AND board_id = ?').get(Number(id) || 0, board.id);
    if (!m) throw new Problem(404, 'That person is no longer on this board. Add your name again.');
    return m;
  };
  const owns = (m, key) => holds(m.key_hash, key);

  // Who is this score for? Returns a new key when a phone joins the board.
  function who(board, b, req) {
    const coach = b.forOther === true;
    if (coach) needHost(board, req);
    else if (b.id) {
      const m = memberOf(board, b.id);
      if (!owns(m, b.key)) throw new Problem(403, 'This phone is no longer linked to that name. Add your name again.');
      return { id: m.id };
    }
    if (!coach) people.need(req);
    const name = text(b.name, 30, 'a name');
    const known = q('SELECT * FROM members WHERE board_id = ? AND lower(name) = lower(?)').get(board.id, name);
    if (known && coach) return { id: known.id };
    if (known?.key_hash) throw new Problem(409, 'That name is taken. Add an initial, or ask your coach to unlink your old phone.');
    const key = coach ? null : token();
    if (known) { q('UPDATE members SET key_hash = ? WHERE id = ?').run(hash(key), known.id); people.link('board', known.id, board.code, req); return { id: known.id, key }; }
    if (q('SELECT COUNT(*) n FROM members WHERE board_id = ?').get(board.id).n >= MAX_MEMBERS) throw new Problem(409, `This board is full (${MAX_MEMBERS} max).`);
    const r = q('INSERT INTO members (board_id, name, key_hash) VALUES (?,?,?)').run(board.id, name, key && hash(key));
    if (!coach) people.link('board', Number(r.lastInsertRowid), board.code, req);
    return { id: Number(r.lastInsertRowid), key };
  }

  const actions = {
    score(board, b, req) {
      const day = today(board);
      // Someone who opened the page before midnight can still post for that day.
      if (b.day !== day && b.day !== shift(day, -1)) throw new Problem(409, 'A new day has started. Refresh to see the new challenge.');
      const [min, max] = RANGE[challenge(board, b.day).kind], value = Number(b.value);
      if (!Number.isInteger(value) || value < min || value > max) throw new Problem(400, 'That score doesn’t look right. Check it and try again.');
      const member = who(board, b, req);
      q(`INSERT INTO scores (member_id, board_id, day, value, scaled, at) VALUES (?,?,?,?,?,?)
        ON CONFLICT (member_id, day) DO UPDATE SET value = excluded.value, scaled = excluded.scaled, at = excluded.at`)
        .run(member.id, board.id, b.day, value, b.scaled === true ? 1 : 0, now());
      return member;
    },
    unscore(board, b, req) {
      const m = memberOf(board, b.id);
      if (!owns(m, b.key)) needHost(board, req);
      q('DELETE FROM scores WHERE member_id = ? AND day = ?').run(m.id, String(b.day));
    },
    setday(board, b, req) {
      needHost(board, req);
      const day = today(board);
      if (b.day !== day && b.day !== shift(day, 1)) throw new Problem(409, 'You can change today or tomorrow.');
      if (!Object.hasOwn(RANGE, b.kind)) throw new Problem(400, 'Pick how it is scored.');
      const title = text(b.title, 60, 'a title'), details = text(b.details, 300, 'what to do');
      const old = challenge(board, b.day);
      if (old.kind !== b.kind && q('SELECT 1 FROM scores WHERE board_id = ? AND day = ?').get(board.id, b.day)) {
        throw new Problem(409, 'Scores are already in, so you can’t change how it is scored.');
      }
      q('UPDATE days SET title = ?, details = ?, kind = ? WHERE board_id = ? AND day = ?').run(title, details, b.kind, board.id, b.day);
    },
    unlink(board, b, req) {
      needHost(board, req);
      const m = memberOf(board, b.id);
      q('UPDATE members SET key_hash = NULL WHERE id = ?').run(m.id);
      people.unlink('board', m.id);
    },
    remove(board, b, req) {
      needHost(board, req);
      q('DELETE FROM members WHERE id = ?').run(memberOf(board, b.id).id);
    },
    delete(board, b, req) {
      needHost(board, req);
      q('DELETE FROM boards WHERE id = ?').run(board.id);
    },
  };

  // Active = 3 or more people posted a score 8 to 14 days after the board was made.
  function stats() {
    const old = q('SELECT id, created FROM boards WHERE created <= ?').all(now() - 14 * DAY);
    const active = old.filter((b) => q('SELECT COUNT(DISTINCT member_id) n FROM scores WHERE board_id = ? AND at >= ? AND at < ?')
      .get(b.id, b.created + 7 * DAY, b.created + 14 * DAY).n >= 3).length;
    return { boardsCreated: q('SELECT COUNT(*) n FROM boards').get().n, boardsTwoWeeksOld: old.length, boardsActiveInWeekTwo: active };
  }
  return { find, view, create, actions, stats };
}
