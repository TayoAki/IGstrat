// Web Push with Node's own crypto: RFC 8291 (encryption), RFC 8188 (aes128gcm) and RFC 8292 (VAPID).
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';
import { Problem } from './lib.js';

const b64 = (b) => Buffer.from(b).toString('base64url');
const raw = (s) => Buffer.from(String(s), 'base64url');
// Browsers hand us the address to post to, so only the real push services are allowed.
const SERVICES = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

export function encrypt(message, { p256dh, auth }, salt = randomBytes(16), privateKey) {
  const ecdh = createECDH('prime256v1');
  if (privateKey) ecdh.setPrivateKey(privateKey); else ecdh.generateKeys();
  const theirs = raw(p256dh), ours = ecdh.getPublicKey();
  const derive = (key, s, info, n) => Buffer.from(hkdfSync('sha256', key, s, info, n));
  const ikm = derive(ecdh.computeSecret(theirs), raw(auth), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours]), 32);
  const cipher = createCipheriv('aes-128-gcm', derive(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), derive(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const head = Buffer.alloc(5);
  head.writeUInt32BE(4096);
  head[4] = ours.length;
  return Buffer.concat([salt, head, ours, cipher.update(message), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
}

export function checkSubscription(s) {
  let url;
  try { url = new URL(s?.endpoint); } catch { throw new Problem(400, 'This browser did not give us a reminder address.'); }
  const { p256dh, auth } = s.keys || {}, key = raw(p256dh || '');
  if (url.protocol !== 'https:' || url.port || !SERVICES.test(url.hostname) || url.href.length > 1000) throw new Problem(400, 'Reminders don’t work in this browser yet.');
  if (key.length !== 65 || key[0] !== 4 || raw(auth || '').length !== 16) throw new Problem(400, 'This browser did not give us a reminder address.');
  return { endpoint: url.href, p256dh: b64(key), auth: b64(raw(auth)) };
}

export function makePush({ db, q, now, contact, fetch }) {
  db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  let saved = q("SELECT value FROM meta WHERE key = 'vapid'").get()?.value;
  if (!saved) {
    const e = createECDH('prime256v1');
    e.generateKeys();
    saved = JSON.stringify({ pub: b64(e.getPublicKey()), priv: b64(e.getPrivateKey()) });
    q("INSERT INTO meta (key, value) VALUES ('vapid', ?)").run(saved);
  }
  const { pub, priv } = JSON.parse(saved), point = raw(pub);
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: priv, x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) } });
  function token(aud) {
    const body = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud, exp: Math.floor(now() / 1000) + 43_200, sub: contact }))}`;
    return `${body}.${b64(sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }))}`;
  }
  // Resolves to 'sent', 'gone' (the person switched it off) or 'failed'.
  async function send(sub, message) {
    try {
      const res = await fetch(sub.endpoint, {
        method: 'POST', body: encrypt(JSON.stringify(message), sub), redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { authorization: `vapid t=${token(new URL(sub.endpoint).origin)}, k=${pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '7200', urgency: 'normal' },
      });
      if (res.ok) return 'sent';
      if (res.status === 404 || res.status === 410) return 'gone';
      console.error('Push service said', res.status, new URL(sub.endpoint).hostname);
    } catch (e) { console.error('Push failed:', e.message); }
    return 'failed';
  }

  // ---------- The phone app, through Expo, which passes messages on to Apple and Google ----------
  db.exec(`
    -- One phone per sign-in, so signing out or deleting an account forgets the phone too.
    CREATE TABLE IF NOT EXISTS phones (token TEXT PRIMARY KEY, session TEXT UNIQUE NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, token TEXT NOT NULL, at INTEGER NOT NULL);
  `);
  const expo = async (path, body) => {
    const res = await fetch(`https://exp.host/--/api/v2/push/${path}`, { method: 'POST', body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', accept: 'application/json' } });
    if (!res.ok) throw new Error(`Expo said ${res.status}`);
    return (await res.json()).data;
  };
  const refused = (token, r) => {
    if (r.details?.error === 'DeviceNotRegistered') q('DELETE FROM phones WHERE token = ?').run(token); // the app is gone, or its notifications are off
    else console.error('App push refused:', r.details?.error || r.message);
  };
  async function toApps(tokens, { title, body, code }) {
    try {
      const answers = await expo('send', tokens.map((to) => ({ to, title, body, data: { code }, sound: 'default', priority: 'high', ttl: 7200, channelId: 'challenges' })));
      answers.forEach((r, i) => (r.status === 'ok' ? q('INSERT OR IGNORE INTO tickets (id, token, at) VALUES (?,?,?)').run(r.id, tokens[i], now()) : refused(tokens[i], r)));
    } catch (e) { console.error('App push failed:', e.message); }
  }
  // Apple and Google's own answers come later. Expo asks us to look after 15 minutes, and keeps them for a day.
  let looking = null;
  async function look() {
    q('DELETE FROM tickets WHERE at < ?').run(now() - 86_400_000);
    const rows = q('SELECT * FROM tickets WHERE at <= ? ORDER BY at LIMIT 300').all(now() - 900_000);
    if (!rows.length) return;
    const answers = await expo('getReceipts', { ids: rows.map((r) => r.id) });
    for (const { id, token } of rows) {
      if (answers[id]?.status === 'error') refused(token, answers[id]);
      if (answers[id]) q('DELETE FROM tickets WHERE id = ?').run(id); // otherwise it's asked for again next time
    }
  }
  const sweep = () => { looking ??= look().catch((e) => console.error('App push receipts:', e.message)).finally(() => { looking = null; }); };
  return { publicKey: pub, send, toApps, sweep, settled: () => looking };
}
