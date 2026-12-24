import { qrcode } from './qrcode.js';
import { ICONS } from './icons.js';
import { distance } from './races.js';

export const app = document.getElementById('app');
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ }
    if (/^(race|event|club|streak|board):/.test(k)) dispatchEvent(new Event('kept')); // a signed-in profile saves it too
  },
  del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
const rand = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const device = store.get('device') || rand();
store.set('device', device);

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}

export async function api(path, { body, hostKey, headers } = {}) {
  const p = store.get('person');
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(hostKey && { 'x-host-key': hostKey }), ...(p && { 'x-person': `${p.id}.${p.key}` }), ...headers },
      signal: AbortSignal.timeout(10_000),
    });
  } catch { throw Object.assign(new Error('No connection. Check your signal and try again.'), { offline: true }); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && p) { store.del('person'); store.del('synced'); }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status });
  return data;
}

let toastTimer;
export function toast(message) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.onclick = () => t.hidePopover();
  // Reopening puts it above any open sheet.
  if (t.matches(':popover-open')) t.hidePopover();
  t.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidePopover(), 4000);
}
export const busy = (fn) => async (e) => {
  e.preventDefault();
  const b = e.submitter || e.currentTarget;
  if (b.disabled) return;
  b.disabled = true;
  document.getElementById('toast').hidePopover(); // whatever it said is old news now
  try { await fn(e); } catch (err) { if (err.status === 401) dispatchEvent(new CustomEvent('whoareyou', { detail: () => fn(e) })); else if (/^That name has an account/.test(err.message)) dispatchEvent(new Event('signin')); else toast(err.message); } finally { b.disabled = false; }
};

export function clock(ms, tenths = false) {
  const t = Math.max(0, Math.floor(ms / 100));
  const s = Math.floor(t / 10), hr = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${hr ? `${hr}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}${tenths ? `.${t % 10}` : ''}`;
}
// With a zone, the time is the one on the clock where it happens, which is what matters if you’re travelling to it.
export const when = (ms, timeZone) => new Date(ms).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone });
export const localInput = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
export const go = (path) => { history.pushState(null, '', path); dispatchEvent(new Event('popstate')); };

export function field(label, control, hint) {
  return h('label', { className: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint));
}

export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}

// ---------- Sheets: panels that slide up over the page ----------
export function sheet(title, ...kids) {
  const d = h('dialog', { className: 'sheet', 'aria-label': title, onclick: (e) => { if (e.target === d) d.close(); }, onclose: () => d.remove() },
    h('div', { className: 'stack' }, h('header', {}, h('h2', {}, title), h('button', { className: 'round', 'aria-label': 'Close', onclick: () => d.close() }, icon('x'))), ...kids));
  document.body.append(d);
  d.showModal();
}
export const closeSheets = () => { for (const d of document.querySelectorAll('dialog')) d.close(); };
export const ask = (question, fn, label, danger = true) => () => sheet(question,
  h('button', { className: danger ? 'danger' : 'primary', onclick: busy(async () => { await fn(); closeSheets(); }) }, label),
  h('button', { onclick: closeSheets }, 'Cancel'));

export async function copy(value, message) {
  try { await navigator.clipboard.writeText(value); toast(message); } catch { prompt('Copy this link:', value); }
}
export const shareLink = (title, words, url) => busy(async () => {
  if (navigator.share) { try { await navigator.share({ title, text: words, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  await copy(url, 'Link copied. Paste it in your group chat.');
});
export function qr(url, label) {
  const code = qrcode(0, 'M');
  code.addData(url);
  code.make();
  return h('img', { className: 'qr', src: code.createDataURL(8, 16), alt: label });
}
// ---------- Building blocks ----------
// Change the number when the photos change: phones keep them for a week.
export const pic = (name) => `/img/${name}.webp?v=3`;
// The browser picks the small or large file. Cards further down the page wait until you scroll near them.
const srcset = (name) => `${pic(`${name}-s`)} 520w, ${pic(name)} 800w`;
export const photo = (name) => h('img', { className: 'photo', fetchPriority: 'high', sizes: '100vw', srcset: srcset(name), src: pic(name), alt: '' });
export const cardPhoto = (name, sizes = '(min-width: 540px) 508px, 92vw') => h('img', { className: 'photo', loading: 'lazy', fetchPriority: 'low', sizes, srcset: srcset(name), src: pic(name), alt: '' });
export function hero(image, { top, title, sub, back = '/' }, ...kids) {
  return h('header', { className: 'hero' }, photo(image),
    h('div', { className: 'herotop' }, back && h('a', { className: 'round', href: back, 'aria-label': 'Back', onclick: link(back) }, icon('arrow-left')), top && h('p', {}, top)),
    h('h1', {}, title), sub && h('p', { className: 'sub' }, sub), ...kids);
}
export const link = (path) => (e) => { e.preventDefault(); go(path); };
export function avatar(name, face) {
  if (face?.pic) return h('img', { className: 'avatar', src: `/face/${face.code}.jpg?v=${face.pic}`, alt: '', loading: 'lazy' });
  const letters = name.split(' ').filter(Boolean).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  const tone = [...name].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 6, 0);
  return h('i', { className: `avatar tone${tone}`, 'aria-hidden': 'true' }, letters);
}
export const bib = (n, name) => h('i', { className: name ? 'bib big' : 'bib', 'aria-label': `Bib ${n}` }, h('b', {}, n), name && h('span', {}, name));

// The right photo for a station or challenge, from the words in it.
const SCENES = [[/bike|swim/i, 'tri'], [/mud|climb|crawl|crab|monkey|obstacle|bucket/i, 'mud'], [/sled pull|rope/i, 'pull'], [/sled/i, 'fitness'], [/ski/i, 'ski'], [/wall ball/i, 'gym'], [/burpee|jump/i, 'burpee'], [/carry|kettlebell/i, 'carry'], [/lunge|squat|sandbag/i, 'lunge'], [/\brow/i, 'row'], [/\brun/i, 'run']];
export const scene = (words, other) => SCENES.find(([test]) => test.test(words))?.[1] || other;

// ---------- Sound and vibration. Browsers only allow sound after a tap. ----------
let audio;
addEventListener('pointerdown', () => {
  try { audio ??= new AudioContext(); audio.resume(); } catch { /* no sound on this device */ }
}, { capture: true });
export const soundReady = () => audio?.state === 'running';
export function beep(notes) {
  if (!soundReady()) return;
  let at = audio.currentTime;
  for (const [hz, seconds] of notes) {
    const tone = audio.createOscillator(), vol = audio.createGain();
    tone.type = 'square';
    tone.frequency.value = hz;
    vol.gain.setValueAtTime(0.25, at);
    vol.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    tone.connect(vol).connect(audio.destination);
    tone.start(at);
    tone.stop(at + seconds);
    at += seconds * 0.8;
  }
}
export const buzz = (pattern) => { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(pattern); };

// A full-screen moment: the tape snaps, paper falls, and the result lands.
export function moment({ image, tone = '', before = [], title, top, detail, button = 'See the results', extra }, ...kids) {
  const d = h('dialog', { className: `moment ${tone}`, 'aria-label': title, onclose: () => d.remove() }, image && photo(image),
    h('div', { className: 'paper', 'aria-hidden': 'true' }, Array.from({ length: 28 }, (_, i) => h('i', { style: `left:${(i * 37) % 100}%;animation-delay:${(i % 9) * 0.13}s;rotate:${(i * 53) % 180}deg` }))),
    h('div', { className: 'tape', 'aria-hidden': 'true' }, h('i'), h('i')),
    h('div', { className: 'stack' }, top && h('p', { className: 'chip' }, top), ...before, h('h1', {}, title), ...kids, detail && h('p', { className: 'sub' }, detail),
      extra, h('button', { className: extra ? '' : 'primary', onclick: () => d.close() }, button)));
  document.body.append(d);
  d.showModal();
  beep([[523, 0.14], [659, 0.14], [784, 0.14], [1047, 0.6]]);
  buzz([80, 60, 80, 60, 300]);
}
export const stats = (list) => h('dl', { className: 'stats' }, list.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value))));
export const action = (name, label, onclick, note) => h('button', { className: 'action', onclick }, icon(name), h('span', {}, label, note && h('small', {}, note)), icon('chevron-right'));
export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;

export const recent = () => store.get('recent') || [];
export const forget = (path) => store.set('recent', recent().filter((r) => r.path !== path));
export const remember = (path, data) => store.set('recent', [{ path, data }, ...recent().filter((r) => r.path !== path)].slice(0, 12));
export function tabs(current) {
  const streak = recent().find((r) => r.path.startsWith('/s/'))?.path || '/streak';
  return h('nav', { className: 'tabs', 'aria-label': 'Main' }, [['home', '/', 'house', 'Home'], ['find', '/find', 'map-pin', 'Find'], ['plan', '/plan', 'calendar', 'Plan'], ['streak', streak, 'flame', 'Streak'], ['me', '/me', 'user', 'You']].map(([id, path, i, label]) =>
    h('a', { href: path, 'aria-current': id === current && 'page', onclick: link(path) }, icon(i), label)));
}

// "Run 1 km" and "100 wall balls" both become an amount and a name.
export function part(text) {
  let m = text.match(/^(\d[\d,]*)\s+(\D.*)$/);
  if (m) return [m[1], m[2][0].toUpperCase() + m[2].slice(1)];
  m = text.match(/^(.+?)\s+(\d[\d,.]*\s?(?:km|m|mi|miles?|cal|reps|min|sec))$/i);
  return m ? [m[2], m[1]] : ['', text];
}

// A private link (#host=...) hands control to this browser, then disappears from the address bar.
export function claimHost(key) {
  const hostKey = new URLSearchParams(location.hash.slice(1)).get('host');
  if (!hostKey) return;
  store.set(key, { ...store.get(key), hostKey });
  history.replaceState(null, '', location.pathname);
}

// Redraw the page without losing what someone is typing or which section is open.
export function swap(kids, keep = true) {
  const old = keep ? [...app.querySelectorAll('[data-keep]')].map((i) => [i.dataset.keep, i, i === document.activeElement]) : [];
  app.replaceChildren(...kids.flat().filter(Boolean));
  for (const [k, was, focus] of old) {
    const i = app.querySelector(`[data-keep="${k}"]`);
    if (!i) continue;
    if (was.tagName === 'DETAILS') i.open = was.open;
    else if (was.type === 'checkbox') i.checked = was.checked;
    else if (was.value) i.value = was.value;
    if (focus) i.focus();
  }
}

export const coach = (mood) => h('img', { className: 'coachpic', src: `/img/coach-${mood}.webp?v=4`, alt: '' });

export const countdown = (ms) => {
  const d = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return d < 0 ? 'Now' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${d} days`;
};

const WEEKDAY = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day(?= )/;
// Still the name we suggested, whatever day it says.
export const sameName = (a, b) => a.replace(WEEKDAY, '') === b.replace(WEEKDAY, '');
// Cross country teams: who can be on one, and how many runners count.
export function squadFields(names = [], score = 5) {
  const area = h('textarea', { rows: 3, value: names.join('\n'), placeholder: 'Eastside\nRiver High' }), count = h('select', {}, [2, 3, 4, 5, 6, 7].map((n) => h('option', { value: n, selected: n === score }, `First ${n} on each team`)));
  return { els: [field('Teams, one per line', area, 'Leave it empty to race as individuals. You can add teams later.'), field('Who scores', count, 'Places are points and the lowest total wins. High school and college races use 5.')],
    get: () => ({ squads: area.value.split('\n').map((l) => l.trim()).filter(Boolean), score: Number(count.value) }) };
}
// Date and time as two slim boxes. A name like "Saturday 5K" follows the day you pick.
export function whenField(ms, { required = false, name } = {}) {
  const [day, hour] = localInput(ms).split('T'), today = localInput(Date.now()).slice(0, 10);
  const date = h('input', { type: 'date', required, value: day, min: day < today ? day : today, 'aria-label': 'Date' }), time = h('input', { type: 'time', required, value: hour, 'aria-label': 'Time' });
  const weekday = () => new Date(`${date.value}T12:00`).toLocaleDateString('en-US', { weekday: 'long' });
  const sync = () => { if (name && date.value) name.value = name.value.replace(WEEKDAY, weekday()); };
  date.addEventListener('change', sync);
  return { el: h('fieldset', { className: 'when' }, h('legend', {}, 'When'), date, time), sync, get: () => (date.value ? +new Date(`${date.value}T${time.value || '09:00'}`) : null) };
}

// Pace, when the race says how far it is.
export function pace(race, ms) {
  const km = ms != null && distance(race);
  if (!km) return null;
  const miles = /^en-(US|GB)|^en$/.test(navigator.language), unit = miles ? 'mi' : 'km';
  return `${clock(ms / (miles ? km / 1.609344 : km))} /${unit}`;
}
