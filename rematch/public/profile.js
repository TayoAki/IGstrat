// Accounts, and the You tab that keeps your races, badges and clubs together, on every phone you use.
import { action, api, app, ask, avatar, busy, clock, closeSheets, copy, field, go, h, hero, icon, link as to, ordinal, qr, recent, remember, sheet, stats, store, swap, tabs, toast } from './ui.js';
import { plural, tz } from './live.js';
import { WORDS, optsInBySigningUp } from './consent.js';
import { RACES } from './races.js';
import { mailOn, pushState, turnOn } from './remind.js';

const SLOT = { race: 'entry', event: 'me', club: 'me', streak: 'member', board: 'member' }, PATH = { race: ['r', 'races'], event: ['e', 'events'], club: ['c', 'clubs'], streak: ['s', 'streaks'], board: ['b', 'boards'] };
export const signedIn = () => !!store.get('person');
const call = (verb, body = {}) => api(`/me/${verb}`, { body });

// ---------- Keeping phones in step ----------
function held() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const m = localStorage.key(i).match(/^(race|event|club|streak|board):([a-z0-9]{8})$/), v = m && store.get(m[0]), me = v?.[SLOT[m[1]]];
    if (v && (me?.key || v.hostKey)) out.push({ kind: m[1], code: m[2], id: me?.id, key: me?.key, hostKey: v.hostKey });
  }
  return out.sort((a, b) => (a.kind + a.code < b.kind + b.code ? -1 : 1));
}
let running = null;
async function run(force) {
  const items = held(), sig = JSON.stringify(items), have = [], hosts = [];
  if (!signedIn() || (!force && store.get('synced') === sig)) return;
  const parts = [];
  for (let i = 0; i < items.length; i += 40) parts.push(items.slice(i, i + 40));
  if (!parts.length) parts.push([]);
  let back = [];
  for (const [i, part] of parts.entries()) {
    const r = await call('sync', { items: part, last: i === parts.length - 1, have, hosts });
    have.push(...r.have); hosts.push(...r.hosts); back = r.items;
  }
  store.set('synced', sig);
  for (const x of back) store.set(`${x.kind}:${x.code}`, { ...store.get(`${x.kind}:${x.code}`), ...(x.key && { [SLOT[x.kind]]: { id: x.id, key: x.key } }), ...(x.hostKey && { hostKey: x.hostKey }) });
  // Put what came back on the home page too.
  await Promise.allSettled(back.slice(0, 12).map(async ({ kind, code }) => { const [short, long] = PATH[kind], path = `/${short}/${code}`; if (!recent().some((r) => r.path === path)) remember(path, { ...await api(`/${long}/${code}`), host: false }); }));
}
export const sync = (force = false) => { running = (running || Promise.resolve()).then(() => run(force)).catch(() => { /* next time */ }); return running; };
let soon;
addEventListener('kept', () => { clearTimeout(soon); if (signedIn()) soon = setTimeout(sync, 800); });

// ---------- Signing up ----------
// "maya@gmail" passes as an email in most browsers, so ask for the ending and say so in our words.
const endsProperly = { pattern: '.+@.+\\..{2,}', oninvalid: (e) => { if (e.target.validity.patternMismatch) e.target.setCustomValidity('Add the ending, like maya@gmail.com'); }, oninput: (e) => e.target.setCustomValidity('') };
// Add these to any form where someone enters their own details, then call ready() before sending it. Signed-in people see nothing extra.
export function account(name) {
  if (signedIn()) return { els: [], ready: async () => {} };
  const own = !name && h('input', { required: true, maxLength: 30, autocomplete: 'nickname', value: store.get('name') || '', 'data-keep': 'own' }), auto = optsInBySigningUp(tz());
  const email = h('input', { type: 'email', required: true, ...endsProperly, maxLength: 254, autocomplete: 'email', 'data-keep': 'email' }), phone = h('input', { type: 'tel', maxLength: 20, autocomplete: 'tel', 'data-keep': 'phone' }), news = h('input', { type: 'checkbox', 'data-keep': 'news' });
  return {
    els: [own && field('Your name', own), field('Email', email, 'Only you and Rematch see it, never other guests.'), field('Phone (optional)', phone),
      !auto && h('label', { className: 'check' }, news, h('span', {}, WORDS.box, h('small', {}, 'Optional. Turn it off any time.'))),
      h('p', { className: 'fine' }, auto ? WORDS.us : WORDS.other, ' ', h('a', { href: '/terms', target: '_blank' }, 'Terms'), ' · ', h('a', { href: '/privacy', target: '_blank' }, 'Privacy'), '. You must be 13 or older.')].filter(Boolean),
    async ready() {
      if (signedIn()) return;
      const who = (own || name).value.trim(), { me } = await call('create', { name: who, email: email.value, phone: phone.value, news: news.checked, tz: tz() });
      store.set('person', me);
      store.set('name', who);
      if (mailOn) queueMicrotask(() => toast('We emailed you a code. Add it under You to confirm your email.'));
    },
  };
}
// Something needed an account and this phone has none.
addEventListener('whoareyou', ({ detail: carryOn }) => {
  const a = account();
  sheet('First, who are you?', h('form', { className: 'stack', onsubmit: busy(async () => { await a.ready(); closeSheets(); sync(true); await carryOn(); }) }, ...a.els, h('button', { className: 'primary' }, 'Continue')), h('button', { onclick: () => signInSheet() }, 'I already have an account'));
});
addEventListener('signin', () => signInSheet('That name has an account. If it’s you, sign in. If not, use another name.'));

// ---------- Signing in ----------
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const raw = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const canPasskey = () => !!window.PublicKeyCredential && !!navigator.credentials;
const quiet = (e) => { throw e.name === 'NotAllowedError' || e.name === 'AbortError' ? new Error('Cancelled. Nothing changed.') : e; };
async function savePasskey(me) {
  const { challenge } = await call('challenge');
  const c = await navigator.credentials.create({ publicKey: {
    challenge: raw(challenge), rp: { name: 'Rematch', id: location.hostname }, user: { id: new TextEncoder().encode(me.code), name: me.name, displayName: me.name },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  } }).catch(quiet);
  if (!c.response.getPublicKey?.()) throw new Error('This browser is too old for passkeys. Add another phone instead.');
  await call('passkey', { id: c.id, client: b64(c.response.clientDataJSON), auth: b64(c.response.getAuthenticatorData()), publicKey: b64(c.response.getPublicKey()) });
  toast('Saved. You can sign in on your other devices now.');
}
async function arrive(me) {
  store.set('person', me);
  await sync(true);
  const p = await call('view');
  store.set('name', p.name);
  toast(`Hi ${p.name}. You’re signed in.`);
}
async function signIn() {
  if (!canPasskey()) throw new Error('This browser can’t use passkeys. Use a code from your other phone.');
  const { challenge } = await call('challenge');
  const c = await navigator.credentials.get({ publicKey: { challenge: raw(challenge), rpId: location.hostname, userVerification: 'preferred' } }).catch(quiet);
  const { me } = await call('signin', { id: c.id, client: b64(c.response.clientDataJSON), auth: b64(c.response.authenticatorData), signature: b64(c.response.signature) });
  await arrive(me);
}
// Two ways in: a passkey, or a code copied from somewhere you're already signed in. An app on an iPhone's Home Screen starts signed out, so it needs this too.
function signInWays(done) {
  const code = h('input', { required: true, maxLength: 200, autocomplete: 'off', placeholder: 'Paste your code' });
  return [canPasskey() && h('button', { onclick: busy(async () => { await signIn(); done(); }) }, icon('shield'), 'Sign in with a passkey'),
    h('form', { className: 'stack', onsubmit: busy(async () => { const { me } = await call('arrive', { token: code.value.trim().split('move=').at(-1) }); await arrive(me); done(); }) }, field('Or a sign-in code', code, 'Get one where you’re already signed in: You, then “Add another phone”.'), h('button', {}, 'Use the code')),
    mailOn && h('button', { onclick: () => recoverSheet(done) }, icon('send'), 'Email me a code')].filter(Boolean);
}
// For a lost phone. Whoever can open the inbox can get back in.
function recoverSheet(done) {
  const email = h('input', { type: 'email', required: true, ...endsProperly, maxLength: 254, autocomplete: 'email' });
  sheet('Sign in by email', h('form', { className: 'stack', onsubmit: busy(async () => { await call('recover', { email: email.value }); closeSheets(); codeSheet(email.value, done); }) }, field('Your email', email, 'The one on your account.'), h('button', { className: 'primary' }, 'Send me a code')));
}
const codeInput = () => h('input', { required: true, inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 12, pattern: '[0-9 ]{6,12}', placeholder: '123456' });
function codeSheet(email, done) {
  const code = codeInput(), use = async (pick) => {
    const r = await call('recovered', { email, code: code.value, pick });
    if (r.me) { closeSheets(); await arrive(r.me); return done(); }
    sheet('Which one is you?', h('p', {}, 'This email has more than one account.'), ...r.choices.map((c) => h('button', { className: 'action pick', onclick: busy(() => use(c.code)) }, h('span', {}, c.name, h('small', {}, `Since ${new Date(c.since).toLocaleDateString()} · ${plural(c.things, 'race, club or group').replace(/groups$/, 'groups')}`)), icon('chevron-right'))));
  };
  sheet('Check your email', h('p', {}, `If ${email} has an account, a code is on its way. It works for 10 minutes. Look in spam too.`), h('form', { className: 'stack', onsubmit: busy(() => use()) }, field('Code', code), h('button', { className: 'primary' }, 'Sign in')));
}
const signInSheet = (why) => sheet('Sign in', why && h('p', {}, why), ...signInWays(() => { closeSheets(); dispatchEvent(new PopStateEvent('popstate')); }));
export const codeButton = () => signedIn() && h('button', { onclick: busy(async () => { const { token } = await call('move'); await copy(token, 'Code copied. Paste it when you sign in, within 10 minutes.'); }) }, 'Copy my sign-in code');
function leave() {
  for (const { kind, code } of held()) store.del(`${kind}:${code}`);
  for (const k of ['person', 'synced', 'recent', 'name']) store.del(k);
}

// ---------- Someone else's profile ----------
const emblem = (n, label, off) => h('div', {}, h('i', { className: `emblem${off ? ' off' : ''}` }, n), h('span', {}, label));
const prizes = (p) => (p.badges.length || p.awards.length) > 0 && h('section', {}, h('h2', {}, 'Badges and awards'), h('div', { className: 'badges' }, p.awards.map((a) => emblem(icon(a.emblem), a.title)), p.badges.toReversed().map((n) => emblem(n, plural(n, 'club run')))));
const bestRows = (p) => p.bests.length > 0 && h('section', {}, h('h2', {}, 'Best times'), h('ul', { className: 'rows' }, p.bests.map((b) => h('li', {}, h('span', {}, b.label, h('small', {}, RACES[b.type]?.label)), h('time', {}, clock(b.ms, true))))));
const totals = (p) => stats([['Races', p.totals.races], ['Wins', p.totals.wins], ['Club runs', p.totals.runs]]);
const since = (p) => `Here since ${new Date(p.since).toLocaleDateString([], { month: 'long', year: 'numeric' })}`;
export const showPerson = (code) => busy(async () => {
  const p = await api(`/people/${code}`);
  sheet(p.name, h('div', { className: 'who' }, avatar(p.name, p), h('p', { className: 'fine' }, since(p))), ...(p.open ? [totals(p), bestRows(p), prizes(p)] : [h('p', {}, `${p.name} keeps their results private.`)]).filter(Boolean));
});
// A name's picture on a list. Tapping it opens their profile, if they have one.
export const face = (g) => (g.face ? h('button', { type: 'button', className: 'facebtn', 'aria-label': `${g.name}’s profile`, onclick: showPerson(g.face.code) }, avatar(g.name, g.face)) : avatar(g.name));

// ---------- The page ----------
// Cut square and shrunk on the phone, which also drops the location phones store in photos.
async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode().catch(() => { throw new Error('That photo didn’t open. Try another one.'); });
    const s = Math.min(img.naturalWidth, img.naturalHeight), c = h('canvas', { width: 256, height: 256 });
    c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}

export async function mePage() {
  const start = location.pathname, here = () => location.pathname === start, move = new URLSearchParams(location.hash.slice(1)).get('move');
  if (move) {
    history.replaceState(null, '', start);
    sheet('Sign in on this phone?', h('p', {}, 'Only say yes if this code came from your own phone.'), h('button', { className: 'primary', onclick: busy(async () => { const { me } = await call('arrive', { token: move }); closeSheets(); await arrive(me); mePage(); }) }, 'Yes, sign me in'), h('button', { onclick: closeSheets }, 'No'));
  }
  if (!signedIn()) return welcome();
  app.replaceChildren(h('p', { className: 'empty' }, 'Loading…'));
  await sync(true);
  try { const me = await call('view'); if (here()) draw(me); } catch (e) {
    if (!here()) return;
    if (e.status === 401) { toast('You were signed out on this phone.'); welcome(); } else app.replaceChildren(h('p', { className: 'empty' }, e.message), tabs('me'));
  }
}

function welcome() {
  const n = held().length, a = account();
  swap([
    hero('finish', { title: 'Keep every finish.', sub: 'Your races, best times, badges and clubs in one place, on every phone.' }),
    h('form', { className: 'panel stack', onsubmit: busy(async () => { await a.ready(); await mePage(); toast('Your account is ready.'); }) },
      n > 0 && h('p', {}, `${plural(n, 'thing')} already on this phone will be added.`), ...a.els, h('button', { className: 'primary' }, 'Make my account')),
    h('section', {}, h('h2', {}, 'Already have one?'), ...signInWays(mePage), h('p', { className: 'fine' }, 'A passkey uses your face, fingerprint or phone PIN.')),
    legal(), tabs('me'),
  ], false);
}
export const legal = () => h('p', { className: 'fine legal' }, [['/blog', 'Blog'], ['/privacy', 'Privacy and cookies'], ['/terms', 'Terms'], ['/contact', 'Contact']].map(([href, label]) => h('a', { href }, label)));

function draw(me) {
  const redo = async (body) => draw(await call('edit', body));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { try { if (file.files[0]) await redo({ photo: await shrink(file.files[0]) }); } catch (e) { toast(e.message); } } });
  const rename = () => { const input = h('input', { required: true, maxLength: 30, value: me.name }); sheet('Change your name', h('form', { className: 'stack', onsubmit: busy(async () => { await redo({ name: input.value }); store.set('name', input.value.trim()); closeSheets(); }) }, field('Your name', input, 'Names already on start lists stay as they are.'), h('button', { className: 'primary' }, 'Save'))); };
  const contact = () => {
    const email = h('input', { type: 'email', required: true, ...endsProperly, maxLength: 254, value: me.email }), phone = h('input', { type: 'tel', maxLength: 20, value: me.phone });
    sheet('Email and phone', h('form', { className: 'stack', onsubmit: busy(async () => { await redo({ email: email.value, phone: phone.value }); closeSheets(); toast(me.mail && email.value.trim().toLowerCase() !== me.email ? 'Saved. We sent a code to your new email.' : 'Saved.'); }) }, field('Email', email), field('Phone (optional)', phone), h('button', { className: 'primary' }, 'Save')));
  };
  const toggle = (key) => async (e) => { try { await redo({ [key]: e.target.checked }); } catch (err) { e.target.checked = me[key]; toast(err.message); } };
  const addPhone = busy(async () => {
    const { token } = await call('move'), url = `${location.origin}/me#move=${token}`;
    sheet('Add another phone', h('p', {}, 'Scan this with your other phone. It works once, for 10 minutes.'), qr(url, 'QR code to sign in on another phone'), h('button', { onclick: busy(() => copy(url, 'Link copied. Send it only to yourself.')) }, 'Copy the link instead'), h('p', { className: 'fine' }, 'Anyone who opens it gets your profile, so don’t share it.'));
  });
  const passkey = busy(async () => { await savePasskey(me); draw(await call('view')); });
  const alone = !me.passkeys && me.phones < 2 && !(me.mail && me.confirmed);
  const confirmPanel = () => {
    const code = codeInput();
    code.dataset.keep = 'code';
    return h('section', { className: 'panel' }, h('h2', {}, 'Confirm your email'), h('p', {}, `Type the code we sent to ${me.email}. Then you can get back in if you lose this phone, and get updates by email.`),
      h('form', { className: 'stack', onsubmit: busy(async () => { draw(await call('confirm', { code: code.value })); toast('Email confirmed.'); }) }, field('Code', code), h('button', { className: 'primary' }, 'Confirm')),
      h('button', { onclick: busy(async () => { await call('sendcode'); toast('Sent. Look in spam too.'); }) }, 'Send a new code'), h('button', { onclick: contact }, 'Change my email'));
  };
  // Proof, on this phone, that messages arrive.
  const tryPush = busy(async () => {
    const s = pushState(true);
    if (s === 'install') return sheet('One step first', h('p', {}, 'iPhones only allow messages from the Home Screen:'), h('ol', { className: 'steps' }, ['Tap Share in Safari', 'Tap Add to Home Screen', 'Open it from there and sign in'].map((t) => h('li', {}, h('span', {}, t)))), codeButton());
    if (s === 'unsupported') throw new Error('This browser can’t show messages. Use Chrome, or Safari on an iPhone.');
    if (s === 'blocked') throw new Error('Messages are blocked. Allow notifications for this site in your browser settings.');
    await call('test', { sub: (await turnOn()).toJSON() });
    sheet('Did it pop up?', h('p', {}, 'It should arrive within a few seconds. If it did, this phone works. Turn messages on inside each race, club or streak you want to hear from.'), h('p', { className: 'fine' }, 'Nothing? Check that Do Not Disturb is off, and that your phone lets this browser show notifications.'), h('button', { onclick: closeSheets }, 'OK'));
  });
  swap([
    h('header', { className: 'you' }, h('button', { className: 'facebtn', 'aria-label': me.pic ? 'Change your photo' : 'Add a photo', onclick: () => file.click() }, avatar(me.name, me), h('i', { className: 'pencil' }, icon('pencil'))), h('div', {}, h('h1', {}, me.name), h('p', { className: 'fine' }, since(me))), file),
    totals(me),
    me.mail && !me.confirmed && confirmPanel(),
    alone && h('section', { className: 'panel' }, h('h2', {}, 'Don’t lose it'), h('p', {}, canPasskey() ? 'Save a passkey, and you can sign in again with your face, fingerprint or PIN.' : 'Your profile is only on this phone. Add another one so you can’t lose it.'), canPasskey() ? h('button', { className: 'primary', onclick: passkey }, icon('shield'), 'Save a passkey') : h('button', { className: 'primary', onclick: addPhone }, 'Add another phone')),
    bestRows(me), prizes(me),
    h('section', {}, h('h2', {}, 'Your races'), me.races.length ? h('ul', { className: 'rows' }, me.races.slice(0, 30).map((r) => h('a', { className: 'action', href: `/r/${r.code}`, onclick: to(`/r/${r.code}`) }, h('span', {}, r.name, h('small', {}, `${new Date(r.at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} · ${ordinal(r.place)} of ${r.of}`)), h('time', {}, clock(r.ms, true)), icon('chevron-right')))) : h('p', {}, 'Your finishes show up here after your first race.')),
    (me.clubs.length || me.streaks.length) > 0 && h('section', {}, h('h2', {}, 'Your groups'), h('div', { className: 'rows' }, me.clubs.map((c) => action('users', c.name, () => go(`/c/${c.code}`), plural(c.runs, 'run'))), me.streaks.map((s) => action('flame', s.name, () => go(`/s/${s.code}`), 'Streak group')))),
    h('section', {}, h('h2', {}, 'Settings'), h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: me.open, onchange: toggle('open') }), h('span', {}, 'Show my results to others', h('small', {}, 'Best times, wins and badges. Never which races or clubs, or where.'))),
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: me.news, onchange: toggle('news') }), h('span', {}, WORDS.box)),
      me.mail && h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: me.alerts, onchange: toggle('alerts') }), h('span', {}, 'Email me when my plans change', h('small', {}, me.confirmed ? 'Only when your phone can’t get messages.' : 'Starts when you confirm your email.'))),
      h('div', { className: 'rows' }, action('pencil', 'Change my name', rename), action('send', 'Email and phone', contact, me.mail ? `${me.email} · ${me.confirmed ? 'Confirmed' : 'Not confirmed'}` : me.email), action('bell', 'Send me a test message', tryPush, 'Check that this phone gets them'), me.pic && action('x', 'Remove my photo', () => redo({ photo: null }).catch((e) => toast(e.message))), action('qr-code', 'Add another phone', addPhone, `Signed in on ${plural(me.phones, 'phone')}`), canPasskey() && !alone && action('shield', me.passkeys ? 'Add another passkey' : 'Save a passkey', passkey, 'Sign in with your face, fingerprint or PIN'),
        me.phones > 1 && action('x', 'Sign out my other phones', ask('Sign out everywhere except this phone?', async () => draw(await call('signout', { everywhere: true })), 'Sign out the others')),
        action('x', 'Sign out', ask(alone ? 'You have no passkey, so you can’t get this profile back. Sign out anyway?' : 'Sign out on this phone? Your races stay on your profile.', async () => { await sync(true); await call('signout'); leave(); welcome(); }, 'Sign out')),
        action('x', 'Delete my account', ask('Delete your account, email and photo? Your name and times stay in the races you ran. You can’t undo this.', async () => { await call('delete'); store.del('person'); store.del('synced'); welcome(); }, 'Delete my account')))),
    legal(), tabs('me'),
  ], false);
}
