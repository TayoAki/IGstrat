import { qrcode } from './qrcode.js';

export const app = document.getElementById('app');
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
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
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(hostKey && { 'x-host-key': hostKey }), ...headers },
      signal: AbortSignal.timeout(10_000),
    });
  } catch { throw Object.assign(new Error('No connection. Check your signal and try again.'), { offline: true }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status });
  return data;
}

let toastTimer;
export function toast(message) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4500);
}
export const busy = (fn) => async (e) => {
  e.preventDefault();
  const b = e.submitter || e.currentTarget;
  if (b.disabled) return;
  b.disabled = true;
  try { await fn(e); } catch (err) { toast(err.message); } finally { b.disabled = false; }
};

export function clock(ms, tenths = false) {
  const t = Math.max(0, Math.floor(ms / 100));
  const s = Math.floor(t / 10), hr = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${hr ? `${hr}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}${tenths ? `.${t % 10}` : ''}`;
}
export const when = (ms) => new Date(ms).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const localInput = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
export const go = (path) => { history.pushState(null, '', path); dispatchEvent(new Event('popstate')); };

export function field(label, control, hint) {
  return h('label', { className: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint));
}

export const ask = (question, fn) => busy(async () => { if (confirm(question)) await fn(); });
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
export const homeLink = () => h('a', { className: 'mark', href: '/', onclick: (e) => { e.preventDefault(); go('/'); } }, 'Rematch');
export const tabs = (current) => h('nav', { className: 'tabs' }, [['/', 'Race together'], ['/challenge', 'Daily challenge']].map(([path, label]) =>
  h('a', { href: path, 'aria-current': path === current && 'page', onclick: (e) => { e.preventDefault(); go(path); } }, label)));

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
  app.replaceChildren(...kids.filter(Boolean));
  for (const [k, was, focus] of old) {
    const i = app.querySelector(`[data-keep="${k}"]`);
    if (!i) continue;
    if (was.tagName === 'DETAILS') i.open = was.open;
    else if (was.type === 'checkbox') i.checked = was.checked;
    else if (was.value) i.value = was.value;
    if (focus) i.focus();
  }
}
