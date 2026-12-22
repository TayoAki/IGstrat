// The owner's desk: messages from the contact page, and news to people who asked for it.
import { Problem, emailAddress, text } from './lib.js';

const KEEP = 180 * 86_400_000;
export function makeDesk({ q, db, limit, now, mail, people, email }) {
  db.exec('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER)');
  const long = (v, max, label) => { const t = typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : ''; if (!t) throw new Problem(400, `Add ${label}.`); if (t.length > max) throw new Problem(400, `Keep ${label} under ${max} characters.`); return t; };
  function write(b, req) {
    limit(req, 'contact', 5, 3_600_000);
    const from = emailAddress(b.email), body = long(b.body, 2000, 'your message');
    if (q('SELECT COUNT(*) n FROM messages WHERE at > ?').get(now() - 86_400_000).n >= 200) throw new Problem(429, 'We’re getting too many messages. Try again tomorrow.');
    q('INSERT INTO messages (email, body, at) VALUES (?,?,?)').run(from, body, now());
    if (email) mail.send({ to: email, subject: 'New message on Rematch', body: `${from} wrote:\n\n${body}`, reply: from });
    return {};
  }
  function view() {
    q('DELETE FROM messages WHERE at < ?').run(now() - KEEP);
    return { messages: q('SELECT id, email, body, at FROM messages WHERE done IS NULL ORDER BY id DESC LIMIT 100').all(), mail: mail.on, canNews: mail.canNews, readers: people.readers().length, waiting: mail.waiting(), news: q('SELECT subject, people, at FROM news ORDER BY id DESC LIMIT 10').all() };
  }
  const done = (b) => { q('UPDATE messages SET done = ? WHERE id = ?').run(now(), Number(b.id) || 0); return view(); };
  // With "test", one copy goes to that address and nobody else.
  function news(b) {
    if (!mail.on) throw new Problem(409, 'Email isn’t set up yet.');
    if (!mail.canNews) throw new Problem(409, 'News emails need a postal address by law. Add POSTAL_ADDRESS first.');
    const subject = text(b.subject, 120, 'a subject'), body = long(b.body, 8000, 'the email'), to = b.test ? [{ email: emailAddress(b.test), code: 'test' }] : people.readers();
    if (!to.length) throw new Problem(409, 'Nobody has agreed and confirmed their email yet.');
    if (!b.test && q('SELECT 1 FROM news WHERE subject = ? AND at > ?').get(subject, now() - 86_400_000)) throw new Problem(409, 'You sent that today already.');
    db.exec('BEGIN');
    try {
      for (const p of to) mail.send({ to: p.email, subject, body, rank: 2, lasts: 72 * 3_600_000, off: { person: p.code, kind: 'news' }, ...(email && { reply: email }) });
      if (!b.test) q('INSERT INTO news (subject, people, at) VALUES (?,?,?)').run(subject, to.length, now());
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return { people: to.length };
  }
  return { write, view, done, news };
}
