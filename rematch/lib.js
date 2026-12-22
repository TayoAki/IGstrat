import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes
export const DAY = 86_400_000;
export const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
export const token = () => randomBytes(18).toString('base64url');
export const code = () => [...randomBytes(8)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
export const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
// People and hosts can use several phones, so one name can hold several keys. The first one is never pushed out.
export const holds = (list, key) => (list || '').split(',').some((k) => k && same(hash(key || ''), k));
export const addKey = (list, key) => { const [first, ...rest] = [...(list || '').split(',').filter(Boolean), hash(key)]; return [first, ...rest.slice(-11)].join(','); };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function text(value, max, label, required = true) {
  const v = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!v && required) throw new Problem(400, `Add ${label}.`);
  if (v.length > max) throw new Problem(400, `Keep ${label} under ${max} characters.`);
  return v;
}

// Cross country teams for a race: their names, and how many runners score.
export function squadsOf(b) {
  const all = (Array.isArray(b.squads) ? b.squads : []).map((s) => text(s, 30, 'each team name', false)).filter(Boolean);
  const squads = all.filter((s, i) => all.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === i), score = b.score == null ? 5 : Number(b.score);
  if (squads.length > 20) throw new Problem(400, 'Keep it to 20 teams or fewer.');
  if (!Number.isInteger(score) || score < 2 || score > 7) throw new Problem(400, 'Between 2 and 7 runners can score for a team.');
  return { squads, score };
}

export function phoneNumber(v, label, required = false) {
  const t = text(v, 20, label, required);
  if (t && !/^\+?[\d ()./-]{2,20}$/.test(t)) throw new Problem(400, `Check ${label}.`);
  return t;
}
export function emailAddress(v) {
  const t = text(v, 254, 'your email').toLowerCase();
  if (!/^[^\s@,;"<>]+@[^\s@,;"<>]+\.[^\s@,;"<>.]{2,}$/.test(t)) throw new Problem(400, 'Check your email address.');
  return t;
}

// ---------- Days and time zones ----------
export const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const clocks = new Map();
export function local(tz, ms) {
  if (!clocks.has(tz)) clocks.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  const p = Object.fromEntries(clocks.get(tz).formatToParts(ms).map((x) => [x.type, x.value]));
  return { today: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
}
export const zone = (tz) => {
  const v = text(tz, 60, 'a time zone');
  try { local(v, 0); } catch { throw new Problem(400, 'That time zone is not valid.'); }
  return v;
};
