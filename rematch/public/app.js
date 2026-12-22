const app = document.getElementById('app');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
const rand = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const device = store.get('device') || rand();
store.set('device', device);

const TYPES = {
  run: { label: '5K run', name: 'Saturday 5K', details: '5 km. Two laps of the park.' },
  relay: { label: 'Relay', name: 'Park relay', details: '4 x 1 km. One entry per team. Tap finish when your last runner is in.' },
  fitness: { label: 'Mini fitness race', name: 'Mini fitness race', details: '4 rounds: 400 m run, then 20 burpees, 40 lunges, 30 squats, 20 push-ups (one exercise per round).' },
  custom: { label: 'Make my own', name: '', details: '' },
};

function h(tag, props = {}, ...kids) {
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

async function api(path, { body, hostKey, headers } = {}) {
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
function toast(message) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4500);
}
const busy = (fn) => async (e) => {
  e.preventDefault();
  const b = e.submitter || e.currentTarget;
  if (b.disabled) return;
  b.disabled = true;
  try { await fn(e); } catch (err) { toast(err.message); } finally { b.disabled = false; }
};

function clock(ms, tenths = false) {
  const t = Math.max(0, Math.floor(ms / 100));
  const s = Math.floor(t / 10), hr = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${hr ? `${hr}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}${tenths ? `.${t % 10}` : ''}`;
}
const when = (ms) => new Date(ms).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const localInput = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const ranked = (entries) => [...entries].sort((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity) || a.dnf - b.dnf || a.bib - b.bib)
  .map((e, i, all) => ({ ...e, place: e.ms == null ? null : all.findIndex((x) => x.ms === e.ms) + 1 }));
const go = (path) => { history.pushState(null, '', path); route(); };

// ---------- Create ----------
function field(label, control, hint) {
  return h('label', { className: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint));
}

function createPage(from) {
  let type = from?.type || 'run';
  const saturday = new Date();
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  saturday.setHours(9, 0, 0, 0);
  const name = h('input', { required: true, maxLength: 60, value: from?.name || TYPES[type].name, autocomplete: 'off' });
  const details = h('textarea', { maxLength: 300, rows: 3, value: from?.details ?? TYPES[type].details });
  const place = h('input', { maxLength: 100, value: from?.place || '', placeholder: 'Main gate, Riverside Park', autocomplete: 'off' });
  const starts = h('input', { type: 'datetime-local', value: localInput(+saturday), min: localInput(Date.now()) });
  const hostName = h('input', { required: true, maxLength: 30, value: store.get('name') || '', autocomplete: 'nickname' });
  const hostLabel = h('span', {}, 'Your name');
  const racing = h('input', { type: 'checkbox', checked: true, onchange: () => { hostName.required = racing.checked; hostField.hidden = !racing.checked; } });
  const hostField = h('label', { className: 'field' }, hostLabel, hostName, h('small', {}, 'A first name or nickname is enough. Anyone with the link can see it.'));
  const setType = (t) => {
    if (name.value === TYPES[type].name) name.value = TYPES[t].name;
    if (details.value === TYPES[type].details) details.value = TYPES[t].details;
    type = t;
    hostLabel.textContent = t === 'relay' ? 'Your team name' : 'Your name';
  };
  setType(type);
  const submit = busy(async () => {
    const res = await api('/races', {
      hostKey: from?.hostKey,
      body: {
        name: name.value, type, details: details.value, place: place.value, device,
        starts: starts.value ? +new Date(starts.value) : null,
        racing: racing.checked, hostName: racing.checked ? hostName.value : '', parent: from?.code,
      },
    });
    if (racing.checked && type !== 'relay') store.set('name', hostName.value.trim());
    store.set(`race:${res.code}`, { hostKey: res.hostKey, entry: res.entry });
    go(`/r/${res.code}`);
  });
  app.replaceChildren(
    h('header', { className: 'hero' },
      h('p', { className: 'mark' }, 'Rematch'),
      h('h1', {}, from ? 'Run it back.' : 'Turn your friends into a race.'),
      !from && h('p', {}, 'Send a link, start together, tap when you finish. No app and no accounts.')),
    h('form', { className: 'stack', onsubmit: submit },
      h('fieldset', { className: 'types' }, h('legend', {}, 'What are you racing?'),
        Object.entries(TYPES).map(([k, t]) => h('label', {},
          h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => setType(k) }), h('span', {}, t.label)))),
      field('Race name', name),
      field('The course', details),
      field('Where to meet', place),
      field('When', starts),
      h('label', { className: 'check' }, racing, h('span', {}, 'I’m racing too')),
      hostField,
      h('button', { className: 'primary' }, from ? 'Create the rematch' : 'Create the race'),
      h('p', { className: 'fine' }, 'Made for small private groups, up to 30 racers. Check your park’s rules, stay off roads with traffic, and race at your own risk.')),
  );
}

// ---------- Race ----------
let session = 0;

function racePage(raceCode) {
  const id = ++session, key = `race:${raceCode}`, queueKey = `finish:${raceCode}`;
  const saved = () => store.get(key) || {};
  const fromHost = new URLSearchParams(location.hash.slice(1)).get('host');
  if (fromHost) {
    store.set(key, { ...saved(), hostKey: fromHost });
    history.replaceState(null, '', location.pathname);
  }
  let race, offset = 0, seen = '', timer, lock, bestTrip = Infinity;
  const live = () => id === session;
  const serverNow = () => Date.now() + offset;
  const myEntry = () => race.entries.find((e) => e.id === saved().entry?.id);

  function accept(next, sent) {
    const trip = Date.now() - sent;
    if (trip <= bestTrip + 50) { offset = next.now - (sent + trip / 2); bestTrip = Math.min(bestTrip, trip); }
    race = next;
    const { now, ...rest } = next;
    const sig = JSON.stringify([rest, saved(), store.get(queueKey)]);
    if (sig !== seen) { seen = sig; draw(); }
  }
  async function act(action, body = {}) {
    const sent = Date.now();
    const res = await api(`/races/${raceCode}/${action}`, { body, hostKey: saved().hostKey });
    if (live() && res.race) accept(res.race, sent);
    return res;
  }
  // Taps are saved on the phone first, so a time survives a dead signal or a closed tab.
  const queue = () => store.get(queueKey) || [];
  const unqueue = (f) => store.set(queueKey, queue().filter((x) => x.id !== f.id || x.at !== f.at));
  async function flush() {
    for (const f of queue()) {
      try { await act('finish', f); unqueue(f); } catch (e) {
        if (e.offline || e.status >= 500 || e.status === 429) return;
        unqueue(f);
        toast(e.message);
      }
    }
  }
  async function poll() {
    if (!live()) return;
    clearTimeout(timer);
    try {
      await flush();
      const sent = Date.now();
      const next = await api(`/races/${raceCode}`, { hostKey: saved().hostKey });
      if (!live()) return;
      document.body.classList.remove('offline');
      accept(next, sent);
    } catch (e) {
      if (!live()) return;
      if (e.status === 404) return missing(e.message);
      if (!race) app.replaceChildren(h('p', { className: 'empty' }, e.message, ' Retrying…'));
      else document.body.classList.toggle('offline', !!e.offline);
    }
    clearTimeout(timer);
    timer = setTimeout(poll, document.hidden ? 15_000 : race?.status === 'done' ? 8000 : 2000);
  }
  const wake = () => { if (live() && !document.hidden) { poll(); keepAwake(); } };
  document.addEventListener('visibilitychange', wake);
  async function keepAwake() {
    if (race?.status !== 'running' || document.hidden || (lock && !lock.released)) return;
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ }
  }

  const link = `${location.origin}/r/${raceCode}`;
  const share = busy(async () => {
    const data = { title: race.name, text: `Race me: ${race.name}`, url: link };
    if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; } }
    await copy(link, 'Link copied. Paste it in your group chat.');
  });
  async function copy(value, message) {
    try { await navigator.clipboard.writeText(value); toast(message); } catch { prompt('Copy this link:', value); }
  }
  const ask = (question, fn) => busy(async () => { if (confirm(question)) await fn(); });

  function draw() {
    // Keep whatever someone is typing when the list updates underneath them.
    const typing = [...app.querySelectorAll('input[data-keep]')].map((i) => [i.dataset.keep, i.value, i === document.activeElement]);
    document.title = race.name;
    document.body.classList.toggle('racing', race.status === 'running');
    app.replaceChildren(...{ open: lobby, running, done: results }[race.status]().filter(Boolean));
    for (const [k, v, focus] of typing) {
      const i = app.querySelector(`input[data-keep="${k}"]`);
      if (i && v) i.value = v;
      if (i && focus) i.focus();
    }
    if (race.status === 'running') { tick(); keepAwake(); } else lock?.release?.().catch(() => {});
  }

  const head = () => h('header', { className: 'hero' },
    h('a', { className: 'mark', href: '/', onclick: (e) => { e.preventDefault(); go('/'); } }, 'Rematch'),
    h('h1', {}, race.name),
    race.starts && h('p', { className: 'when' }, when(race.starts)),
    race.place && h('p', {}, race.place),
    race.details && h('p', { className: 'details' }, race.details));

  const nameForm = (label, button, keep, onsubmit) => {
    const input = h('input', { required: true, maxLength: 30, autocomplete: keep === 'join' ? 'nickname' : 'off', value: keep === 'join' && race.type !== 'relay' ? store.get('name') || '' : '', 'data-keep': keep });
    return h('form', { className: 'inline', onsubmit: busy(async () => { await onsubmit(input.value); for (const i of [input, app.querySelector(`input[data-keep="${keep}"]`)]) if (i) i.value = ''; }) }, field(label, input), h('button', { className: keep === 'join' ? 'primary' : '' }, button));
  };
  const team = () => race.type === 'relay';
  const addForm = () => nameForm(team() ? 'Add a team' : 'Add someone without a phone', 'Add', 'add', (name) => act('add', { name }));

  function lobby() {
    const me = myEntry(), n = race.entries.length;
    return [
      head(),
      !me && !race.host && h('section', { className: 'panel join' },
        nameForm(team() ? 'Your team name' : 'Your name', 'I’m in', 'join', async (name) => {
          const sent = Date.now();
          const res = await api(`/races/${raceCode}/join`, { body: { name, device } });
          if (!team()) store.set('name', name.trim());
          store.set(key, { ...saved(), entry: res.made });
          accept(res.race, sent);
        }),
        h('p', { className: 'fine' }, 'A first name or nickname is enough. Anyone with the link can see it.')),
      me && !race.host && h('section', { className: 'panel' }, h('h2', {}, 'You’re in.'),
        h('p', {}, 'Open this page on race day. The countdown starts on everyone’s phone at the same time.')),
      race.host && h('section', { className: 'panel' },
        h('h2', {}, n < 2 ? 'Get your friends in' : 'Ready when you are'),
        h('button', { className: n < 2 ? 'primary' : '', onclick: share }, 'Share the race link'),
        n > 0 && h('button', { className: n < 2 ? '' : 'primary', onclick: ask(`Start the 10-second countdown for ${n} ${n === 1 ? 'racer' : 'racers'}?`, () => act('start')) }, 'Start the race'),
        h('p', { className: 'fine' }, 'Don’t start until everyone is at the line.')),
      h('section', {}, h('h2', {}, n === 1 ? '1 in' : `${n} in`),
        h('ul', { className: 'bibs' }, race.entries.map((e) => h('li', { className: e.id === me?.id ? 'me' : '' },
          h('b', {}, e.bib), h('span', {}, e.name),
          (race.host || e.id === me?.id) && h('button', {
            className: 'quiet', 'aria-label': `Remove ${e.name}`,
            onclick: ask(`Remove ${e.name}?`, () => act('remove', { id: e.id, key: saved().entry?.key })),
          }, e.id === me?.id && !race.host ? 'Leave' : 'Remove'))))),
      race.host && addForm(),
      !race.host && h('button', { onclick: share }, 'Invite someone else'),
      race.host && hostTools(),
    ];
  }

  function hostTools() {
    return h('details', { className: 'tools' }, h('summary', {}, 'Host settings'),
      h('button', { onclick: busy(() => copy(`${link}#host=${saved().hostKey}`, 'Host link copied. Keep it private.')) }, 'Copy my host link'),
      h('p', { className: 'fine' }, 'Use it to run this race from another phone. Anyone who has it can control the race.'),
      h('button', { className: 'danger', onclick: ask('Delete this race and everyone’s times? You can’t undo this.', async () => { await act('delete'); store.del(key); go('/'); }) }, 'Delete this race'));
  }

  const finishTap = (entry, own) => async () => {
    const at = Math.round(serverNow());
    const body = { id: entry.id, at, startAt: race.startAt, key: own ? saved().entry.key : undefined };
    if (queue().some((f) => f.id === entry.id && f.startAt === race.startAt)) return;
    store.set(queueKey, [...queue(), body]);
    seen = '';
    draw();
    await flush();
    poll();
  };

  function running() {
    const me = myEntry(), saving = new Map(queue().filter((f) => f.startAt === race.startAt).map((f) => [f.id, f]));
    const waiting = me && saving.get(me.id), list = ranked(race.entries);
    const out = list.filter((e) => e.ms == null && !e.dnf && !saving.has(e.id));
    const mineDone = me && (me.ms != null || waiting);
    return [
      h('div', { className: 'clock', role: 'timer' }, h('p', { id: 'phase' }), h('p', { id: 'time' })),
      me && !me.dnf && (mineDone
        ? h('section', { className: 'done' }, h('p', {}, me.ms != null ? `${ordinal(list.find((e) => e.id === me.id).place)} so far` : 'Saved on your phone. Sending it when you have signal.'),
          h('strong', {}, clock(me.ms ?? waiting.at - waiting.startAt, true)))
        : h('button', { id: 'finish', className: 'finish', onclick: finishTap(me, true) }, 'I’ve finished')),
      race.host && out.length > 0 && h('section', {}, h('h2', {}, 'Tap a name as they cross the line'),
        h('div', { className: 'taps' }, out.map((e) => h('div', {},
          h('button', { className: 'tap', onclick: finishTap(e, false) }, h('b', {}, e.bib), e.name),
          h('button', { className: 'quiet', 'aria-label': `${e.name} did not finish`, onclick: ask(`Mark ${e.name} as not finishing?`, () => act('dnf', { id: e.id })) }, 'Out'))))),
      h('section', {}, h('h2', {}, `${race.entries.filter((e) => e.ms != null).length} of ${race.entries.length} finished`),
        saving.size > 0 && h('p', {}, `${saving.size} saved on this phone, waiting for signal.`), board(list, me)),
      race.host && h('section', { className: 'stack' },
        h('button', { className: out.length ? '' : 'primary', onclick: saving.size ? () => toast('Wait for signal so the saved times can send.') : out.length ? ask(`${out.length} still racing. End now and mark them as not finishing?`, () => act('end')) : busy(() => act('end')) }, 'End the race'),
        h('button', { onclick: ask('Go back to the start and clear every time?', () => act('reset')) }, 'False start: restart'),
        addForm()),
    ];
  }

  function tick() {
    if (!live() || race.status !== 'running') return;
    const t = serverNow() - race.startAt, phase = document.getElementById('phase'), time = document.getElementById('time');
    if (phase && time) {
      phase.textContent = t < 0 ? 'Get ready' : race.name;
      time.textContent = t < 0 ? Math.ceil(-t / 1000) : clock(t, true);
      const f = document.getElementById('finish');
      if (f) f.disabled = t < 0;
      for (const b of app.querySelectorAll('.tap')) b.disabled = t < 0;
    }
    clearTimeout(tick.t);
    tick.t = setTimeout(tick, 100);
  }

  const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
  const board = (list, me) => h('ol', { className: 'board' }, list.map((e) => h('li', { className: e.id === me?.id ? 'me' : '' },
    h('b', {}, e.place ?? '–'), h('span', {}, e.name),
    h('time', {}, e.ms != null ? clock(e.ms, true) : e.dnf ? 'Did not finish' : 'Racing'),
    race.host && (e.ms != null || e.dnf) && h('button', { className: 'quiet', 'aria-label': `Undo ${e.name}`, onclick: ask(`Clear ${e.name}’s result${race.status === 'done' ? ' and reopen the race' : ''}?`, () => act('undo', { id: e.id })) }, 'Undo'))));

  function results() {
    const me = myEntry(), list = ranked(race.entries), winner = list[0];
    return [
      h('header', { className: 'hero' }, h('p', { className: 'mark' }, race.name),
        h('h1', {}, winner?.ms != null ? `${winner.name} takes it.` : 'That’s a wrap.'),
        winner?.ms != null && h('p', { className: 'win' }, clock(winner.ms, true))),
      race.next
        ? h('section', { className: 'panel' }, h('h2', {}, 'The rematch is on.'), h('button', { className: 'primary', onclick: () => go(`/r/${race.next}`) }, 'See the rematch'))
        : race.host && h('button', { className: 'primary', onclick: () => { leave(); createPage({ ...race, hostKey: saved().hostKey }); scrollTo(0, 0); } }, 'Set up a rematch'),
      board(list, me),
      h('button', { onclick: busy(() => shareCard(race, list, me)) }, 'Share the results card'),
      !race.host && h('button', { onclick: () => go('/') }, 'Host your own race'),
      race.host && hostTools(),
    ];
  }
  function leave() { session++; clearTimeout(timer); document.body.classList.remove('racing', 'offline'); document.removeEventListener('visibilitychange', wake); }
  racePage.leave = leave;
  app.replaceChildren(h('p', { className: 'empty' }, 'Loading the race…'));
  poll();
}

function missing(message) {
  app.replaceChildren(h('header', { className: 'hero' }, h('p', { className: 'mark' }, 'Rematch'), h('h1', {}, 'No race here.'), h('p', {}, message)),
    h('button', { className: 'primary', onclick: () => go('/') }, 'Create a race'));
}

// ---------- Results card ----------
async function shareCard(race, list, me) {
  await document.fonts.ready;
  const c = h('canvas', { width: 1080, height: 1350 }), x = c.getContext('2d');
  const face = (size, weight = 700) => { x.font = `${weight} ${size}px "Barlow Condensed", sans-serif`; };
  const fit = (s, width) => { if (x.measureText(s).width <= width) return s; while (s && x.measureText(`${s}…`).width > width) s = s.slice(0, -1); return `${s}…`; };
  x.fillStyle = '#0d3b2a'; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(60, 60, 960, 1230, 36); x.fill();
  x.fillStyle = '#ffd21f'; x.beginPath(); x.roundRect(60, 60, 960, 250, [36, 36, 0, 0]); x.fill();
  x.fillStyle = '#0d3b2a';
  for (const [a, b] of [[105, 105], [975, 105], [105, 1245], [975, 1245]]) { x.beginPath(); x.arc(a, b, 14, 0, 7); x.fill(); }
  x.textAlign = 'center'; x.fillStyle = '#10231b';
  let size = 104; do { face(size); size -= 4; } while (size > 60 && x.measureText(race.name).width > 800);
  x.fillText(fit(race.name, 800), 540, 205);
  face(40, 600);
  x.fillText(fit([race.place, new Date(race.startAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })].filter(Boolean).join('  ·  '), 780), 540, 268);
  let rows = list.slice(0, 7);
  const mine = list.find((e) => e.id === me?.id);
  if (mine && !rows.includes(mine)) rows = [...list.slice(0, 6), mine];
  rows.forEach((e, i) => {
    const y = 415 + i * 112;
    if (e.id === me?.id) { x.fillStyle = '#e3f1e9'; x.beginPath(); x.roundRect(100, y - 74, 880, 100, 16); x.fill(); }
    x.fillStyle = '#10231b'; face(72); x.textAlign = 'left'; x.fillText(e.place ?? '–', 130, y);
    face(60, 600); x.fillText(fit(e.name, 470), 230, y);
    x.textAlign = 'right'; face(e.ms != null ? 66 : 42, 600); x.fillText(e.ms != null ? clock(e.ms, true) : 'Did not finish', 950, y);
  });
  x.textAlign = 'center'; x.fillStyle = '#0d6b47'; face(48);
  x.fillText('Want a rematch?', 540, 1235);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'race-results.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  h('a', { href: url, download: 'race-results.png' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast('Results card saved.');
}

// ---------- Test results, for you ----------
function statsPage() {
  const input = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  const out = h('div', { className: 'stack' });
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'No data yet');
  app.replaceChildren(h('header', { className: 'hero' }, h('p', { className: 'mark' }, 'Rematch'), h('h1', {}, 'Is the test working?')),
    h('form', { className: 'inline', onsubmit: busy(async () => {
      const s = await api('/stats', { headers: { 'x-admin-key': input.value } });
      const row = (title, value, note) => h('section', { className: 'panel' }, h('h2', {}, title), h('p', { className: 'big' }, value), h('p', {}, note));
      out.replaceChildren(
        row('Groups that raced again within 30 days', pct(s.groupsRepeatedIn30Days, s.groups), `${s.groupsRepeatedIn30Days} of ${s.groups} groups. Goal: 4 of the first 10.`),
        row('Guests who hosted their own', pct(s.guestsWhoHosted, s.guests), `${s.guestsWhoHosted} of ${s.guests} guests. Goal: 10%.`),
        row('Races finished', String(s.racesRun), `${s.racesCreated} created. A race counts once two people finish.`));
    }) }, field('Admin key', input), h('button', { className: 'primary' }, 'Show')), out);
}

function route() {
  racePage.leave?.();
  scrollTo(0, 0);
  document.title = 'Rematch';
  const m = location.pathname.match(/^\/r\/([a-z0-9]{8})$/);
  if (m) racePage(m[1]);
  else if (location.pathname === '/stats') statsPage();
  else if (location.pathname === '/') createPage();
  else missing('Check the link, or start a new race.');
}
addEventListener('popstate', route);
route();
