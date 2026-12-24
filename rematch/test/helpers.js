import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { createApp } from '../server.js';

// A phone: it has its own keys, and can open what the server sends.
export function phone(name) {
  const e = createECDH('prime256v1'), auth = randomBytes(16);
  e.generateKeys();
  const open = (b) => {
    const salt = b.subarray(0, 16), theirs = b.subarray(21, 86), kdf = (k, s, i, n) => Buffer.from(hkdfSync('sha256', k, s, i, n));
    const ikm = kdf(e.computeSecret(theirs), auth, Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), theirs]), 32);
    const d = createDecipheriv('aes-128-gcm', kdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), kdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
    d.setAuthTag(b.subarray(-16));
    return JSON.parse(Buffer.concat([d.update(b.subarray(86, -16)), d.final()]).toString().slice(0, -1));
  };
  return { open, sub: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } } };
}

export async function setup(t, start = Date.UTC(2027, 0, 9, 9), more = {}) {
  const time = { now: start }, inbox = [], apps = [], receipts = {}, letters = [], post = { status: 200 }, phones = {}, gone = new Set();
  const server = createApp({
    now: () => time.now, adminKey: 'k', contact: 'https://example.com', ...more,
    fetch: async (url, o) => {
      if (url === 'https://api.resend.com/emails') { if (post.status === 200) letters.push({ ...JSON.parse(o.body), sentWith: o.headers }); return new Response('{}', { status: post.status }); }
      if (url.startsWith('https://api.mailgun.net/')) {
        const form = Object.fromEntries(new URLSearchParams(o.body.toString()));
        if (post.status === 200) letters.push({ ...form, url, sentWith: o.headers });
        return new Response('{}', { status: post.status });
      }
      if (url.startsWith('https://exp.host/')) {
        const b = JSON.parse(o.body);
        if (url.endsWith('getReceipts')) return Response.json({ data: Object.fromEntries(b.ids.filter((id) => receipts[id]).map((id) => [id, receipts[id]])) });
        return Response.json({ data: b.map((m) => { if (gone.has(m.to)) return { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } }; apps.push(m); return { status: 'ok', id: `t${apps.length}` }; }) });
      }
      const name = url.split('/').at(-1);
      if (gone.has(name)) return new Response(null, { status: 410 });
      inbox.push({ to: name, headers: o.headers, ...phones[name].open(o.body) });
      return new Response(null, { status: 201 });
    },
  });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  // Every call comes from someone with an account, unless a test sends its own x-person.
  const made = await (await fetch(`http://localhost:${server.address().port}/api/me/create`, { method: 'POST', body: JSON.stringify({ name: 'Tester', email: 't@example.com', tz: 'UTC' }) })).json(), person = { 'x-person': `${made.me.id}.${made.me.key}` };
  const call = async (path, body, headers = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { ...person, ...headers } });
    await server.settled();
    return { status: res.status, ...(await res.json()) };
  };
  const at = async (ms) => { time.now = ms; server.sweep(); await server.settled(); return inbox.splice(0); };
  const add = (name) => { phones[name] = phone(name); return phones[name].sub; };
  return { apps, receipts, letters, post, time, call, inbox, at, add, gone, server };
}
