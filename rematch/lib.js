import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes
export const DAY = 86_400_000;
export const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
export const token = () => randomBytes(18).toString('base64url');
export const code = () => [...randomBytes(8)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
export const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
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
