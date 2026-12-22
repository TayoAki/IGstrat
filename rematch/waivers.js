// Signed waivers. A signature keeps the exact words the person saw, their name, and when they signed, and it outlives them leaving the list.
import { DAY, Problem, hash, text } from './lib.js';

export function makeWaivers({ db, q, now }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS signatures (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id INTEGER NOT NULL, club_id INTEGER, guest_id INTEGER, member_id INTEGER,
      kind TEXT NOT NULL, person TEXT NOT NULL, signer TEXT NOT NULL, email TEXT NOT NULL, version TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS signatures_event ON signatures(event_id);
    -- Row numbers get used again, so a signature must let go of a name that left, or the next person would look signed.
    CREATE TRIGGER IF NOT EXISTS unsign_guest AFTER DELETE ON guests BEGIN UPDATE signatures SET guest_id = NULL WHERE guest_id = OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS unsign_event AFTER DELETE ON events BEGIN DELETE FROM signatures WHERE event_id = OLD.id; END;
  `);
  const version = (body) => hash(body).slice(0, 16);
  // Keeps the line breaks, which matter in a document.
  function words(v) {
    const t = typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '';
    if (t.length < 40) throw new Problem(400, 'Write the waiver first.');
    if (t.length > 8000) throw new Problem(400, 'Keep the waiver under 8,000 characters.');
    return t;
  }
  // A club member signs once for the same words, good for a year of runs.
  const signed = (e, g) => (e.waiver ? q(`SELECT kind, person, signer, at FROM signatures WHERE version = ? AND ((event_id = ? AND guest_id = ?) OR (club_id IS NOT NULL AND club_id = ? AND member_id IS NOT NULL AND member_id = ? AND at > ?)) ORDER BY id`)
    .all(version(e.waiver), e.id, g.id, e.club_id, g.member_id, now() - 365 * DAY) : []);
  const left = (e, g) => (e.waiver && g.rsvp === 'yes' ? Math.max(0, 1 + g.plus - signed(e, g).length) : 0);
  function sign(e, g, b, email) {
    if (!e.waiver) throw new Problem(409, 'There’s nothing to sign.');
    if (b.version !== version(e.waiver)) throw new Problem(409, 'The host changed the waiver. Read it again before you sign.');
    if (!['me', 'adult', 'child'].includes(b.kind)) throw new Problem(400, 'Pick who this is for.');
    const signer = text(b.signer, 80, 'your full name'), person = b.kind === 'child' ? text(b.person, 80, 'the child’s full name') : signer;
    if (b.agree !== true) throw new Problem(400, 'Tick the box to agree.');
    if (b.kind === 'child' ? b.guardian !== true : b.adult !== true) throw new Problem(400, b.kind === 'child' ? 'Only a parent or legal guardian can sign for a child.' : 'Anyone under 18 needs a parent or guardian to sign.');
    const have = signed(e, g);
    if (have.some((s) => s.person.toLowerCase() === person.toLowerCase())) throw new Problem(409, `${person} is already signed.`);
    if (have.length >= 1 + g.plus) throw new Problem(409, 'Everyone in your group has signed.');
    q('INSERT INTO signatures (event_id, club_id, guest_id, member_id, kind, person, signer, email, version, body, at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(e.id, e.club_id, g.id, g.member_id, b.kind, person, signer, email, version(e.waiver), e.waiver, now());
  }
  // Everything ever signed for this event, and for a club, the member signatures that still cover it.
  const all = (e) => q('SELECT id, kind, person, signer, email, version, body, at FROM signatures WHERE event_id = ? OR (club_id IS NOT NULL AND club_id = ? AND at > ?) ORDER BY id').all(e.id, e.club_id, now() - 365 * DAY);
  const membersReady = () => db.exec('CREATE TRIGGER IF NOT EXISTS unsign_member AFTER DELETE ON clubbers BEGIN UPDATE signatures SET member_id = NULL WHERE member_id = OLD.id; END');
  const any = (e) => !!q('SELECT 1 FROM signatures WHERE event_id = ?').get(e.id);
  return { version, words, signed, left, sign, all, any, membersReady };
}
