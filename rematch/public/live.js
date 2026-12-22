// What invite and club pages share: staying up to date, knowing who you are, the page's color, and reminders.
import { codeButton } from './profile.js';
import { api, app, busy, claimHost, coach, field, forget, go, h, icon, pic, remember, store, swap, toast } from './ui.js';
import { mailOn, pushState, subscription, turnOn } from './remind.js';

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const lines = (area) => area.value.split('\n').map((l) => l.trim()).filter(Boolean);
export const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const COVERS = ['field', 'tug', 'picnic', 'run', 'fitness', 'relay', 'park', 'gym', 'finish', 'crew', 'win', 'xc', 'trail', 'track', 'walk', 'mud', 'tri'];
const TONES = { bib: 'Yellow', coral: 'Coral', mint: 'Mint', sky: 'Blue', pink: 'Pink' };
const LOOKS = { field: 'Sack race', tug: 'Tug of war', picnic: 'Picnic', run: 'Running', fitness: 'Fitness race', relay: 'Relay', park: 'Park', gym: 'Gym', finish: 'Finish line', crew: 'Crew', win: 'Winner', xc: 'Cross country', trail: 'Trail', track: 'Track', walk: 'Walk or roll', mud: 'Obstacles', tri: 'Bikes' };

export const paint = (tone) => { if (tone && tone !== 'bib') document.body.dataset.tone = tone; else delete document.body.dataset.tone; };
export const chosen = (form, name) => form.querySelector(`[name=${name}]:checked`)?.value;
export const coverPicker = (now, onchange) => h('fieldset', { className: 'looks' }, h('legend', {}, 'Cover photo'), COVERS.map((c) => h('label', {},
  h('img', { loading: 'lazy', src: pic(`${c}-s`), alt: '' }), h('input', { type: 'radio', name: 'cover', value: c, checked: c === now, 'aria-label': LOOKS[c], onchange }))));
export const tonePicker = (now) => h('fieldset', { className: 'dotset' }, h('legend', {}, 'Color'), Object.entries(TONES).map(([t, label]) => h('label', { 'data-tone': t },
  h('input', { type: 'radio', name: 'tone', value: t, checked: t === now, 'aria-label': label, onchange: () => paint(t) }))));
export const nameField = (input) => field('Your name', input, 'A first name or nickname is enough. Anyone with the link can see it.');
// Never let a missing field hide inside a closed section.
export const openOnInvalid = (form) => { form.addEventListener('invalid', (e) => { const d = e.target.closest('details'); if (d) d.open = true; }, true); return form; };

export function livePage({ owner, letter, kind, code, missing, draw, every = 12_000 }) {
  const key = `${kind}:${code}`, path = `/${letter}/${code}`, manifest = document.querySelector('link[rel=manifest]');
  let live = true, seen = '', timer;
  const it = { data: null, key, path, link: `${location.origin}${path}` };
  claimHost(key);
  manifest.href = `${path}/app.webmanifest`;
  it.saved = () => store.get(key) || {};
  it.save = (more) => store.set(key, { ...it.saved(), ...more });
  const auth = () => ({ hostKey: it.saved().hostKey, headers: it.saved().me ? { 'x-member': `${it.saved().me.id}.${it.saved().me.key}` } : {} });
  it.redraw = () => { if (live) swap(draw(it.data)); };
  function accept(next) {
    it.data = next;
    if (it.saved().me && !next.me) it.save({ me: undefined });
    const sig = JSON.stringify(next);
    if (sig === seen) return;
    seen = sig;
    remember(path, { ...next, host: false, me: undefined });
    document.title = next.name;
    paint(next.tone);
    it.redraw();
  }
  it.load = async () => { const next = await api(`/${kind}s/${code}`, auth()); if (live) accept(next); };
  it.act = async (verb, body = {}) => {
    const res = await api(`/${kind}s/${code}/${verb}`, { ...auth(), body: { ...it.saved().me, ...body } });
    if (live && res.view) accept(res.view);
    return res.made;
  };
  // Joining hands this phone a key. Save it, then ask again as that person.
  it.enter = async (verb, body) => {
    const me = await it.act(verb, { id: undefined, key: undefined, ...body });
    it.save({ me: { id: me.id, key: me.key } });
    await it.load();
  };
  it.quit = () => { forget(path); store.del(key); };
  async function poll() {
    clearTimeout(timer);
    try { await it.load(); } catch (e) {
      if (!live) return;
      if (e.status === 404) { forget(path); return missing(e.message); }
      if (!it.data) app.replaceChildren(h('p', { className: 'empty' }, e.message, ' Retrying…'));
    }
    if (live) timer = setTimeout(poll, document.hidden ? 60_000 : every);
  }
  const wake = () => { if (!document.hidden) poll(); };
  document.addEventListener('visibilitychange', wake);
  owner.leave = () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); manifest.href = '/app.webmanifest'; paint(); owner.leave = null; };

  // ---------- Reminders ----------
  it.pushOn = () => pushState(it.saved().push) === 'on';
  const enable = busy(async () => {
    const sub = await turnOn().catch((e) => { it.redraw(); throw e; });
    await it.act('subscribe', { sub: sub.toJSON(), hello: true });
    it.save({ push: true });
    it.redraw();
    toast('You’re set. Messages will pop up here.');
  });
  it.pushOff = async () => {
    const sub = await subscription(false);
    if (sub) await it.act('unsubscribe', { endpoint: sub.endpoint });
    it.save({ push: false });
    it.redraw();
    toast('Messages are off on this phone.');
  };
  it.reminders = (title, words) => {
    const s = pushState(it.saved().push);
    if (s === 'on') return null;
    const mailed = mailOn && it.data.me?.emailed, byMail = mailOn && (mailed ? h('p', {}, 'Until then, updates go to your email.') : h('button', { onclick: () => go('/me') }, 'Get updates by email'));
    const say = (head, ...rest) => h('section', { className: 'panel remind' }, coach('happy'), h('div', { className: 'stack' }, h('h2', {}, head), ...rest));
    if (s === 'off') return say(title, h('p', {}, words), h('button', { className: 'primary', onclick: enable }, icon('bell'), 'Turn on messages'), byMail);
    if (s === 'install') return say(title, h('p', {}, 'iPhones only allow it from the Home Screen:'), h('ol', { className: 'steps' },
      ['Tap Share in Safari', 'Tap Add to Home Screen', 'Open it from there and sign in'].map((t) => h('li', {}, h('span', {}, t)))), codeButton(), byMail);
    if (mailed) return say('Updates go to your email', h('p', {}, words));
    return say('No messages here', h('p', {}, s === 'blocked' ? 'Allow notifications for this site in your phone or browser settings, then come back.' : 'This browser can’t show them. Open the link in Chrome, or in Safari on an iPhone.'), byMail);
  };
  app.replaceChildren(h('p', { className: 'empty' }, 'Loading…'));
  poll().then(async () => {
    // Browsers sometimes swap the address they gave us, so send it again on each visit.
    if (it.saved().me && it.pushOn()) try { await it.act('subscribe', { sub: (await subscription(true)).toJSON() }); } catch { /* next visit */ }
  });
  return it;
}
