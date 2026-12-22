// Turns "Austin, TX" into a spot on the map, without asking another company.
// The list comes from GeoNames (geonames.org, CC BY 4.0), biggest cities first: name | plain name | state | full state | country | latitude | longitude.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [heads, rows] = gunzipSync(readFileSync(new URL('cities.gz', import.meta.url))).toString().split('\n\n');
const COUNTRY = new Map(heads.split('\n').map((l) => l.split('='))), ALSO = { US: ['usa', 'united states', 'america'], GB: ['uk', 'england', 'scotland', 'wales', 'northern ireland'], AE: ['uae'] };
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[.’']/g, '').replace(/^st /, 'saint ').replace(/^ft /, 'fort ').replace(/[-\s]+/g, ' ').trim();
const CITIES = rows.split('\n').map((l) => { const [name, ascii, state, full, cc, lat, lon] = l.split('|'); return { name, key: plain(name), alt: ascii ? plain(ascii) : '', state, full, cc, lat: Number(lat), lon: Number(lon) }; });
const byName = new Map();
for (const c of CITIES) for (const k of new Set([c.key, c.alt])) if (k) byName.set(k, [...(byName.get(k) || []), c]);

const label = (c) => [c.name, c.state, c.cc !== 'US' && COUNTRY.get(c.cc)].filter(Boolean).join(', ');
const words = (c) => [c.state, c.full, c.cc, COUNTRY.get(c.cc) ?? '', ...(ALSO[c.cc] || [])].filter(Boolean).map(plain);
const spot = (c) => c && { label: label(c), lat: c.lat, lon: c.lon };
export function lookup(text) {
  const [name, ...rest] = String(text).split(',').map(plain).filter(Boolean);
  if (!name) return null;
  const hit = (n, more) => (byName.get(n) || []).find((c) => { const w = words(c); return more.every((m) => w.includes(m)); });
  if (hit(name, rest)) return spot(hit(name, rest));
  // "austin tx" and "paris france", without the comma.
  const parts = name.split(' ');
  for (let i = parts.length - 1; i > 0; i--) { const c = hit(parts.slice(0, i).join(' '), [parts.slice(i).join(' '), ...rest]); if (c) return spot(c); }
  return null;
}
export function suggest(text) {
  const [name, ...rest] = String(text).split(',').map(plain), out = [];
  if (!name || name.length < 2) return out;
  for (const c of CITIES) {
    if (!c.key.startsWith(name) && !c.alt.startsWith(name)) continue;
    const w = words(c);
    if (!rest.filter(Boolean).every((m) => w.some((x) => x.startsWith(m)))) continue;
    if (!out.includes(label(c)) && out.push(label(c)) >= 6) break;
  }
  return out;
}
export function kmBetween(a, b) {
  const r = Math.PI / 180, s = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
