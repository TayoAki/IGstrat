// Email through Mailgun or Resend, whichever has a key. With no key set, nothing is sent and the pages don't offer it.
// Every email waits in the outbox first, so a restart or a busy mail service never loses one.
import { createHmac, randomInt } from 'node:crypto';
import { Problem, esc, same, token } from './lib.js';

const MINUTE = 60_000, HOUR = 3_600_000, CODES_AN_HOUR = 5, ALERTS_A_DAY = 20;
// Mailgun takes a form, and the sending domain is the one in the "from" address.
function byMailgun(key, m) {
  const form = new URLSearchParams({ from: m.from, to: m.to[0], subject: m.subject, text: m.text, html: m.html, 'o:tracking': 'no' }); // no rewritten links, no open tracking
  if (m.reply_to) form.set('h:Reply-To', m.reply_to);
  for (const [k, v] of Object.entries(m.headers || {})) form.set(`h:${k}`, v);
  const domain = m.from.match(/@([^\s<>@]+)>?\s*$/)?.[1];
  return [`https://api.mailgun.net/v3/${domain}/messages`, { body: form, headers: { authorization: `Basic ${Buffer.from(`api:${key}`).toString('base64')}` } }];
}
const byResend = (key, body, id) => ['https://api.resend.com/emails', { body, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': id } }];

export function makeMail({ db, q, now, site, fetch, key = '', mailgun = '', from = '', address = '', gap = 550 }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, message TEXT NOT NULL, rank INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS mailcodes (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS mailed (email TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY AUTOINCREMENT, subject TEXT NOT NULL, people INTEGER NOT NULL, at INTEGER NOT NULL);
  `);
  const on = !!((key || mailgun) && from);
  q("INSERT OR IGNORE INTO meta (key, value) VALUES ('mailsecret', ?)").run(token());
  const secret = q("SELECT value FROM meta WHERE key = 'mailsecret'").get().value, mac = (s) => createHmac('sha256', secret).update(s).digest('base64url');

  let running = null;
  async function drain() {
    q('DELETE FROM outbox WHERE until < ?').run(now());
    for (;;) {
      const row = q('SELECT * FROM outbox WHERE due <= ? ORDER BY rank, id LIMIT 1').get(now());
      if (!row) return;
      let status = 0;
      try {
        const [url, what] = mailgun ? byMailgun(mailgun, JSON.parse(row.message)) : byResend(key, row.message, `rematch-${mac(`send:${row.id}`).slice(0, 24)}`);
        status = (await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000), ...what })).status;
      } catch (e) { console.error('Email failed:', e.message); }
      if (status >= 200 && status < 300) q('DELETE FROM outbox WHERE id = ?').run(row.id);
      else {
        if (status) console.error('Email service said', status);
        // A bad address never gets better. Anything else is worth another try later.
        const final = (status >= 400 && status < 500 && ![401, 402, 403, 404, 408, 409, 429].includes(status)) || row.tries >= 7;
        if (final) q('DELETE FROM outbox WHERE id = ?').run(row.id);
        else q('UPDATE outbox SET tries = tries + ?, due = ? WHERE id = ?').run([401, 402, 403, 404, 429].includes(status) ? 0 : 1, now() + Math.min(2 * HOUR, 2 ** row.tries * MINUTE), row.id); // a refused key or a full day isn't this email's fault
        // The service is refusing everyone, so leave the rest for later too.
        if ([0, 401, 402, 403, 404, 429].includes(status) || status >= 500) { q('UPDATE outbox SET due = MAX(due, ?)').run(now() + MINUTE); return; }
      }
      if (gap) await new Promise((r) => setTimeout(r, gap));
    }
  }
  const kick = () => { if (on && !running) running = drain().catch((e) => console.error('Outbox:', e.message)).finally(() => { running = null; }); };

  const offLink = (person, kind) => `${site}/email-off?p=${person}&t=${kind}&k=${mac(`${person}:${kind}`)}`;
  const shell = (title, paragraphs, button, foot) => `<!DOCTYPE html><html><body style="margin:0;background:#f3f4f2;font:16px/1.5 Arial,sans-serif;color:#14160f"><div style="max-width:520px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-radius:12px;padding:24px"><p style="margin:0 0 16px;font-weight:bold">Rematch</p><h1 style="font-size:24px;line-height:1.2;margin:0 0 12px">${esc(title)}</h1>${paragraphs.map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}${button ? `<p style="margin:20px 0 0"><a href="${esc(button[1])}" style="display:inline-block;background:#ffd21f;color:#14160f;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:10px">${esc(button[0])}</a></p>` : ''}</div>${foot ? `<p style="font-size:13px;color:#5b615c;margin:16px 8px">${foot}</p>` : ''}</div></body></html>`;
  function send({ to, subject, body, button, off, reply, rank = 1, lasts = 24 * HOUR }) {
    if (!on) return false;
    const paragraphs = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean), url = off && offLink(off.person, off.kind);
    const why = off && (off.kind === 'news' ? 'You get this because you agreed to Rematch emails.' : 'You get this because you joined something on Rematch.'), where = off?.kind === 'news' ? ` ${address}` : '';
    const message = { from, to: [to], subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 150), ...(reply && { reply_to: reply }),
      text: [subject, body, button && `${button[0]}: ${button[1]}`, off && `${why} Turn these off: ${url}${where}`].filter(Boolean).join('\n\n'),
      html: shell(subject, paragraphs, button, off && `${esc(why)} <a href="${esc(url)}" style="color:#5b615c">Turn these off</a>.${esc(where)}`),
      ...(off && { headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }) };
    q('INSERT INTO outbox (message, rank, due, until) VALUES (?,?,?,?)').run(JSON.stringify(message), rank, now(), now() + lasts);
    kick();
    return true;
  }

  // ---------- Six-digit codes: proof that someone can open this inbox ----------
  const digest = (email, c) => mac(`code:${email}:${c}`);
  function sendCode(email) {
    if (!on) return;
    q('DELETE FROM mailcodes WHERE at < ?').run(now() - HOUR);
    // Quietly stops, so nobody can fill a stranger's inbox.
    if (q('SELECT COUNT(*) n FROM mailcodes WHERE email = ?').get(email).n >= CODES_AN_HOUR) return;
    const c = String(randomInt(1_000_000)).padStart(6, '0');
    q('INSERT INTO mailcodes (email, hash, at) VALUES (?,?,?)').run(email, digest(email, c), now());
    send({ to: email, subject: `${c} is your Rematch code`, body: 'Type it into Rematch. It works for 10 minutes.\n\nDidn’t ask for it? Ignore this email, and don’t share the code with anyone.', rank: 0, lasts: 10 * MINUTE });
  }
  function checkCode(email, c) {
    const row = q('SELECT * FROM mailcodes WHERE email = ? ORDER BY id DESC LIMIT 1').get(email);
    if (!row || row.at < now() - 10 * MINUTE || row.tries >= 5) throw new Problem(403, 'That code has expired. Ask for a new one.');
    if (!same(row.hash, digest(email, String(c ?? '').replace(/\D/g, '')))) {
      q('UPDATE mailcodes SET tries = tries + 1 WHERE id = ?').run(row.id);
      throw new Problem(403, 'That code isn’t right. Check the newest email.');
    }
  }
  // Used up, but it still counts towards the hourly limit.
  const spend = (email) => q('UPDATE mailcodes SET tries = 9 WHERE email = ?').run(email);

  // Messages about things someone joined. A cap keeps a noisy host from filling an inbox.
  function alert(p, { title, body, url, open = 'Open it' }) {
    q('DELETE FROM mailed WHERE at < ?').run(now() - 24 * HOUR);
    if (!on || q('SELECT COUNT(*) n FROM mailed WHERE email = ?').get(p.email).n >= ALERTS_A_DAY) return false;
    q('INSERT INTO mailed (email, at) VALUES (?,?)').run(p.email, now());
    return send({ to: p.email, subject: title, body: body || title, button: [open, `${site}${url}`], off: { person: p.code, kind: 'alerts' } });
  }
  const KINDS = ['news', 'alerts'];
  const mayStop = (person, kind, k) => KINDS.includes(kind) && typeof k === 'string' && same(mac(`${person}:${kind}`), k);
  return { on, canNews: on && !!address, send, sendCode, checkCode, spend, alert, mayStop, kick, waiting: () => q('SELECT COUNT(*) n FROM outbox').get().n, settled: async () => { while (running) await running; } };
}
