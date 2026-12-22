import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

test('code is packed and kept for a year, pages and answers are not', async (t) => {
  const server = createApp();
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const get = (path, enc = 'gzip, br') => fetch(`http://localhost:${server.address().port}${path}`, { headers: { 'accept-encoding': enc } });
  const home = await get('/'), html = await home.text();
  assert.equal(home.headers.get('cache-control'), 'no-cache');
  assert.equal(home.headers.get('content-encoding'), 'gzip');
  assert.doesNotMatch(html, /\{\{/);
  const links = [...html.matchAll(/\/v\/[0-9a-f]{10}\/[a-z]+\.(?:js|css)/g)].map((m) => m[0]);
  assert.ok(links.length > 10);
  for (const l of links) {
    const r = await get(l);
    assert.equal(r.status, 200, l);
    assert.match(r.headers.get('cache-control'), /immutable/);
    assert.equal(r.headers.get('content-encoding'), 'br');
  }
  // Same words, packed or not, and an older release's address still works without being kept.
  assert.equal(await (await get(links[0])).text(), await (await get(links[0], 'identity')).text());
  const old = await get(links[0].replace(/v\/\w+/, 'v/0000000000'));
  assert.equal(old.status, 200);
  assert.equal(old.headers.get('cache-control'), 'no-store');
  assert.equal((await get('/api/find')).headers.get('cache-control'), 'no-store');
  assert.match(await (await get('/blog')).text(), /\/v\/[0-9a-f]{10}\/style\.css/);
  for (const n of ['run', 'run-s', 'lunge-s']) assert.match((await get(`/img/${n}.webp?v=3`)).headers.get('cache-control'), /immutable/);
});
