import {
  action, api, app, ask, avatar, busy, claimHost, clock, closeSheets, copy, device, field, forget, go, h, hero, icon, link as to, localInput,
  ordinal, part, photo, qr, recent, remember, shareLink, sheet, stats, store, swap, tabs, toast, when,
} from './ui.js';
import { boardPage, createBoardPage, show } from './board.js';

const RUN = 'Run 1 km';
const COURSES = {
  full: { label: 'Full: 8 x 1 km and 8 stations', legs: [RUN, 'SkiErg 1,000 m', RUN, 'Sled push 50 m', RUN, 'Sled pull 50 m', RUN, 'Burpee broad jumps 80 m', RUN, 'Row 1,000 m', RUN, 'Farmers carry 200 m', RUN, 'Sandbag lunges 100 m', RUN, '100 wall balls'] },
  half: { label: 'Half: every distance cut in two', legs: ['Run 500 m', 'SkiErg 500 m', 'Run 500 m', 'Sled push 25 m', 'Run 500 m', 'Sled pull 25 m', 'Run 500 m', 'Burpee broad jumps 40 m', 'Run 500 m', 'Row 500 m', 'Run 500 m', 'Farmers carry 100 m', 'Run 500 m', 'Sandbag lunges 50 m', 'Run 500 m', '50 wall balls'] },
  park: { label: 'Park: no equipment', legs: ['Run 400 m', '20 burpees', 'Run 400 m', '40 lunges', 'Run 400 m', '30 squats', 'Run 400 m', '20 push-ups'] },
};
const TYPES = {
  run: { label: '5K run', note: 'Just run', name: 'Saturday 5K', details: '5 km. Two laps of the park.' },
  relay: { label: 'Relay', note: 'Teams, one link', name: 'Park relay', details: '4 x 1 km. One entry per team. Tap finish when your last runner is in.' },
  fitness: { label: 'Fitness race', note: 'Runs and stations', name: 'Fitness race', details: 'Agree on weights everyone can handle before you start. Racing in pairs? Use one name for the pair.' },
  custom: { label: 'Make my own', note: 'Your rules', name: '', details: '' },
};

const ranked = (entries) => [...entries].sort((a, b) => (a.ms ?? 1e12) - (b.ms ?? 1e12) || a.dnf - b.dnf || b.splits.length - a.splits.length || a.bib - b.bib)
  .map((e, i, all) => ({ ...e, place: e.ms == null ? null : all.findIndex((x) => x.ms === e.ms) + 1 }));

const GEAR = /sled|ski|row|wall ball|carry|sandbag/i;
const photoOf = (race) => (race.type === 'custom' ? 'park' : race.type === 'fitness' && !race.legs.some((l) => GEAR.test(l)) ? 'park' : race.type);
const course = (legs) => h('ol', { className: 'course' }, legs.map((l) => { const [amount, name] = part(l); return h('li', {}, h('span', {}, name), h('b', {}, amount)); }));
const countdown = (ms) => {
  const d = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return d < 0 ? 'Now' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${d} days`;
};

// ---------- Home ----------
function homePage() {
  const mine = h('div', { className: 'stack' });
  const start = location.pathname;
  function fill() {
    const all = recent(), races = all.filter((r) => r.path.startsWith('/r/')), boards = all.filter((r) => r.path.startsWith('/b/'));
    const next = races.filter((r) => r.data.status !== 'done').sort((a, b) => (a.data.starts ?? 0) - (b.data.starts ?? 0)), past = races.filter((r) => r.data.status === 'done');
    mine.replaceChildren(...[
      next.length > 0 && h('section', {}, h('h2', {}, 'Up next'), next.slice(0, 3).map(({ path, data }) => h('a', { className: 'card', href: path, onclick: to(path) }, photo(photoOf(data)),
        h('span', { className: 'chip' }, data.status === 'running' ? 'Racing now' : data.starts ? countdown(data.starts) : 'Any time'), h('strong', {}, data.name),
        h('span', {}, [data.starts && when(data.starts), `${data.entries.length} in`].filter(Boolean).join(' · '))))),
      boards.length > 0 && h('section', {}, h('h2', {}, 'Today’s challenge'), boards.slice(0, 3).map(({ path, data }) => h('a', { className: 'card short', href: path, onclick: to(path) }, photo(data.kit === 'gym' ? 'gym' : 'park'),
        h('span', { className: 'chip' }, data.name), h('strong', {}, data.today.title),
        h('span', {}, data.scores.length ? `Best so far: ${show(data.today.kind, data.scores[0].value)} by ${data.scores[0].name}` : 'No scores yet. Go first.')))),
      past.length > 0 && h('section', {}, h('h2', {}, 'Past races'), h('div', { className: 'rows' }, past.slice(0, 5).map(({ path, data }) => {
        const best = ranked(data.entries)[0], me = store.get(`race:${path.slice(3)}`)?.entry?.id, my = ranked(data.entries).find((e) => e.id === me);
        return h('a', { className: 'action', href: path, onclick: to(path) }, icon('trophy'), h('span', {}, data.name, h('small', {}, my?.place ? `You came ${ordinal(my.place)} in ${clock(my.ms, true)}` : best?.ms != null ? `${best.name} won in ${clock(best.ms, true)}` : 'No finishers')), icon('chevron-right'));
      }))),
    ].filter(Boolean));
  }
  fill();
  const fresh = recent();
  swap([
    fresh.length
      ? h('header', { className: 'bar' }, h('p', { className: 'mark' }, 'Rematch'))
      : h('header', { className: 'hero' }, photo('run'), h('p', { className: 'mark herotop' }, 'Rematch'), h('h1', {}, 'Turn your friends into a race.'), h('p', { className: 'sub' }, 'Send a link, start together, tap when you finish.')),
    mine,
    h('section', {}, h('h2', {}, 'Start a race'), h('div', { className: 'rail' }, ['fitness', 'run', 'relay', 'custom'].map((k) =>
      h('a', { className: 'card tall', href: `/new?type=${k}`, onclick: to(`/new?type=${k}`) }, photo(k === 'custom' ? 'park' : k), h('strong', {}, TYPES[k].label), h('span', {}, TYPES[k].note))))),
    h('section', {}, h('h2', {}, 'For gyms and groups'), h('a', { className: 'card short', href: '/challenge', onclick: to('/challenge') }, photo('gym'),
      h('strong', {}, 'Daily challenge board'), h('span', {}, 'One QR code. A new challenge every day.'))),
    tabs('home'),
  ], false);
  // Show what this phone remembers straight away, then refresh it.
  Promise.allSettled(fresh.slice(0, 8).map(async ({ path }) => {
    try {
      const data = await api(path.replace('/r/', '/races/').replace('/b/', '/boards/'));
      store.set('recent', recent().map((r) => (r.path === path ? { path, data } : r)));
    } catch (e) { if (e.status === 404) forget(path); }
  })).then(() => { if (location.pathname === start) fill(); });
}

// ---------- Create ----------
function createPage(from) {
  const wanted = new URLSearchParams(location.search).get('type');
  let type = from?.type || (Object.hasOwn(TYPES, wanted) ? wanted : 'fitness');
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
  const legs = h('textarea', { rows: 8, value: (from?.legs?.length ? from.legs : COURSES.full.legs).join('\n') });
  const preview = h('div');
  const list = () => legs.value.split('\n').map((l) => l.trim()).filter(Boolean);
  const length = h('select', { onchange: () => { if (length.value) legs.value = COURSES[length.value].legs.join('\n'); paint(); } },
    Object.entries(COURSES).map(([k, c]) => h('option', { value: k }, c.label)), h('option', { value: '' }, 'My own list'));
  if (from?.legs?.length) length.value = '';
  legs.addEventListener('input', () => { length.value = ''; paint(); });
  const top = h('div');
  function paint() {
    preview.replaceChildren(course(list()));
    top.replaceChildren(hero(photoOf({ type, legs: list() }), { title: from ? 'Run it back.' : TYPES[type].label, sub: from ? 'Same race, new day.' : 'Send a link, start together, tap when you finish.', back: from ? `/r/${from.code}` : '/' }));
  }
  const legFields = h('div', { className: 'stack' }, field('Length', length), preview,
    h('details', { className: 'more' }, h('summary', {}, icon('pencil'), 'Edit runs and stations'), field('Runs and stations, in order', legs, 'One per line, up to 24. Racers tap after each one, so everyone gets split times.')));
  const setType = (t) => {
    legFields.hidden = t !== 'fitness';
    if (name.value === TYPES[type].name) name.value = TYPES[t].name;
    if (details.value === TYPES[type].details) details.value = TYPES[t].details;
    type = t;
    hostLabel.textContent = t === 'relay' ? 'Your team name' : 'Your name';
    paint();
  };
  setType(type);
  const submit = busy(async () => {
    const res = await api('/races', {
      hostKey: from?.hostKey,
      body: {
        name: name.value, type, details: details.value, place: place.value, device,
        starts: starts.value ? +new Date(starts.value) : null,
        legs: type === 'fitness' ? list() : [],
        racing: racing.checked, hostName: racing.checked ? hostName.value : '', parent: from?.code,
      },
    });
    if (racing.checked && type !== 'relay') store.set('name', hostName.value.trim());
    store.set(`race:${res.code}`, { hostKey: res.hostKey, entry: res.entry });
    go(`/r/${res.code}`);
  });
  swap([
    top,
    h('form', { className: 'stack', onsubmit: submit },
      h('fieldset', { className: 'pills' }, h('legend', { className: 'hide' }, 'What are you racing?'),
        ['fitness', 'run', 'relay', 'custom'].map((k) => h('label', {},
          h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => setType(k) }), h('span', {}, TYPES[k].label)))),
      field('Race name', name),
      legFields,
      field('When', starts),
      field('Where to meet', place),
      field('Details', details),
      h('label', { className: 'check' }, racing, h('span', {}, 'I’m racing too')),
      hostField,
      h('button', { className: 'primary' }, from ? 'Create the rematch' : 'Create the race'),
      h('p', { className: 'fine' }, 'Made for small private groups, up to 30 racers. Check your park’s rules, stay off roads with traffic, and race at your own risk.')),
    !from && tabs('race'),
  ], false);
}

// ---------- Race ----------
let session = 0;

function racePage(raceCode) {
  const id = ++session, key = `race:${raceCode}`, queueKey = `finish:${raceCode}`;
  const saved = () => store.get(key) || {};
  claimHost(key);
  let race, shown, offset = 0, seen = '', timer, lock, bestTrip = Infinity;
  const live = () => id === session;
  const serverNow = () => Date.now() + offset;
  const myEntry = () => race.entries.find((e) => e.id === saved().entry?.id);

  function accept(next, sent) {
    const trip = Date.now() - sent;
    if (trip <= bestTrip + 50) { offset = next.now - (sent + trip / 2); bestTrip = Math.min(bestTrip, trip); }
    race = next;
    const { now, ...rest } = next;
    const sig = JSON.stringify([rest, saved(), store.get(queueKey)]);
    if (sig !== seen) { seen = sig; remember(`/r/${raceCode}`, { ...rest, host: false }); draw(); }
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
      try { await act(f.leg == null ? 'finish' : 'split', f); unqueue(f); } catch (e) {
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
      if (e.status === 404) { forget(`/r/${raceCode}`); return missing(e.message); }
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
  const share = (e) => shareLink(race.name, `Race me: ${race.name}`, link)(e);

  function draw() {
    document.title = race.name;
    document.body.classList.toggle('racing', race.status === 'running');
    swap({ open: lobby, running, done: results }[race.status]());
    if (shown !== race.status) { shown = race.status; scrollTo(0, 0); }
    if (race.status === 'running') { tick(); keepAwake(); } else lock?.release?.().catch(() => {});
  }

  const team = () => race.type === 'relay';
  const addForm = () => {
    const input = h('input', { required: true, maxLength: 30, autocomplete: 'off' });
    sheet(team() ? 'Add a team' : 'Add someone without a phone', h('form', { className: 'stack', onsubmit: busy(async () => { await act('add', { name: input.value }); toast(`${input.value.trim()} is in.`); input.value = ''; input.focus(); }) },
      field(team() ? 'Team name' : 'Their name', input, 'You tap their name when they finish.'), h('button', { className: 'primary' }, 'Add')));
  };
  const showQr = () => sheet('Scan to join', qr(link, 'QR code for this race'), h('button', { onclick: share }, icon('share'), 'Share the link instead'));

  function lobby() {
    const me = myEntry(), n = race.entries.length;
    const input = h('input', { required: true, maxLength: 30, autocomplete: 'nickname', value: team() ? '' : store.get('name') || '', 'data-keep': 'join' });
    return [
      hero(photoOf(race), { title: race.name, sub: [race.starts && when(race.starts), race.place].filter(Boolean).join(' · '), top: TYPES[race.type].label }),
      stats([[team() ? 'Teams in' : 'Racers in', n], race.legs.length ? ['Parts', race.legs.length] : ['Type', TYPES[race.type].label], ['Starts', race.starts ? countdown(race.starts) : 'Any time']]),
      !me && !race.host && h('form', { className: 'panel stack', onsubmit: busy(async () => {
        const sent = Date.now(), name = input.value;
        const res = await api(`/races/${raceCode}/join`, { body: { name, device } });
        if (!team()) store.set('name', name.trim());
        store.set(key, { ...saved(), entry: res.made });
        accept(res.race, sent);
      }) }, field(team() ? 'Your team name' : 'Your name', input, 'A first name or nickname is enough. Anyone with the link can see it.'), h('button', { className: 'primary' }, 'I’m in')),
      me && !race.host && h('section', { className: 'panel' }, h('h2', {}, 'You’re in.'), h('p', {}, 'Open this page on race day. The countdown starts on everyone’s phone at the same time.')),
      race.details && h('p', {}, race.details),
      h('section', {}, h('h2', {}, 'Start list'), h('ul', { className: 'rows' }, race.entries.map((e) => h('li', { className: e.id === me?.id ? 'me' : '' },
        avatar(e.name), h('span', {}, e.name, h('small', {}, `Bib ${e.bib}`)),
        (race.host || e.id === me?.id) && h('button', {
          className: 'round', 'aria-label': e.id === me?.id && !race.host ? 'Leave the race' : `Remove ${e.name}`,
          onclick: ask(e.id === me?.id && !race.host ? 'Leave this race?' : `Remove ${e.name}?`, () => act('remove', { id: e.id, key: saved().entry?.key }), e.id === me?.id && !race.host ? 'Leave' : 'Remove'),
        }, icon('x')))),
      race.host && h('li', {}, h('button', { className: 'add', onclick: addForm }, icon('user-plus'), team() ? 'Add a team' : 'Add someone without a phone')))),
      race.legs.length > 0 && h('section', {}, h('h2', {}, 'The course'), course(race.legs)),
      h('div', { className: 'rows' }, action('qr-code', 'Show a QR code to scan', showQr), race.host && action('settings-2', 'Host settings', hostTools)),
      h('div', { className: 'dock' }, h('div', {},
        h('button', { className: race.host && n > 1 ? '' : 'primary', onclick: share }, icon('share'), race.host ? 'Invite' : 'Invite someone else'),
        race.host && n > 0 && h('button', { className: n > 1 ? 'primary' : '', onclick: ask(`Is everyone at the line? ${n} ${n === 1 ? 'racer' : 'racers'}, 10-second countdown.`, () => act('start'), 'Start the countdown', false) }, 'Start the race'))),
    ];
  }

  function hostTools() {
    sheet('Host settings',
      h('button', { onclick: busy(() => copy(`${link}#host=${saved().hostKey}`, 'Host link copied. Keep it private.')) }, 'Copy my host link'),
      h('p', { className: 'fine' }, 'Use it to run this race from another phone. Anyone who has it can control the race.'),
      h('button', { className: 'danger', onclick: ask('Delete this race and everyone’s times? You can’t undo this.', async () => { await act('delete'); store.del(key); forget(`/r/${raceCode}`); go('/'); }, 'Delete') }, 'Delete this race'));
  }

  const finishTap = (entry, own) => async () => {
    const at = Math.round(serverNow());
    const body = { id: entry.id, at, startAt: race.startAt, key: own ? saved().entry.key : undefined };
    if (queue().some((f) => f.leg == null && f.id === entry.id && f.startAt === race.startAt)) return;
    store.set(queueKey, [...queue(), body]);
    seen = '';
    draw();
    await flush();
    poll();
  };

  // My splits, including taps this phone hasn't sent yet.
  const splitsOf = (me) => [...me.splits, ...queue().filter((f) => f.id === me.id && f.startAt === race.startAt && f.leg >= me.splits.length).map((f) => f.at - f.startAt)];
  let guard = 0; // stops one press counting as two stations
  const splitTap = (me, leg) => async () => {
    const at = Math.round(serverNow());
    store.set(queueKey, [...queue(), { id: me.id, key: saved().entry.key, at, leg, startAt: race.startAt }]);
    guard = Date.now() + 1500;
    scrollTo(0, 0);
    seen = '';
    draw();
    await flush();
    poll();
  };
  function station(me) {
    const done = splitsOf(me), n = done.length, last = n >= race.legs.length - 1, [amount, name] = part(race.legs[n]);
    return [
      h('div', { className: 'segments', role: 'img', 'aria-label': `Part ${n + 1} of ${race.legs.length}` }, race.legs.map((_, i) => h('i', { className: i < n ? 'past' : i === n ? 'now' : '' }))),
      h('section', { className: 'station' }, photo(/^run/i.test(name) ? 'run' : /wall ball/i.test(name) ? 'gym' : photoOf(race)),
        h('p', { className: 'chip' }, `${n + 1} of ${race.legs.length}`), h('h2', { id: 'leg' }, name), amount && h('p', { className: 'amount' }, amount),
        h('p', { id: 'legtime', 'data-from': done.at(-1) ?? 0 })),
      h('div', { className: 'next' }, h('p', {}, last ? 'Last one. Empty the tank.' : ['Next: ', h('b', {}, race.legs[n + 1])]),
        n > 0 && done.length === me.splits.length && h('button', { className: 'round', 'aria-label': `Tapped by mistake? Go back to ${race.legs[n - 1]}`, onclick: ask(`Go back to ${race.legs[n - 1]}?`, () =>
          act('unsplit', { id: me.id, key: saved().entry.key, leg: n - 1, startAt: race.startAt }), 'Go back', false) }, icon('rotate-ccw'))),
    ];
  }

  function running() {
    const me = myEntry(), saving = new Map(queue().filter((f) => f.leg == null && f.startAt === race.startAt).map((f) => [f.id, f]));
    const waiting = me && saving.get(me.id), list = ranked(race.entries);
    const out = list.filter((e) => e.ms == null && !e.dnf && !saving.has(e.id));
    const mineDone = me && (me.ms != null || waiting), going = me && !me.dnf && !mineDone, legs = race.legs.length;
    const n = going ? splitsOf(me).length : 0, last = n >= legs - 1;
    return [
      !legs && h('div', { className: 'backdrop' }, photo(photoOf(race))),
      h('div', { className: `clock${going && legs ? ' small' : ''}`, role: 'timer' }, h('p', { id: 'phase' }), h('p', { id: 'time' })),
      going && legs > 0 && station(me),
      me && mineDone && h('section', { className: 'done' }, h('p', {}, me.ms != null ? `${ordinal(list.find((e) => e.id === me.id).place)} so far` : 'Saved on your phone. Sending it when you have signal.'),
        h('strong', {}, clock(me.ms ?? waiting.at - waiting.startAt, true))),
      race.host && out.length > 0 && h('section', {}, h('h2', {}, 'Tap a name as they cross the line'),
        h('div', { className: 'taps' }, out.map((e) => h('div', {},
          h('button', { className: 'tap', onclick: finishTap(e, false) }, avatar(e.name), e.name),
          h('button', { className: 'round', 'aria-label': `${e.name} did not finish`, onclick: ask(`Mark ${e.name} as not finishing?`, () => act('dnf', { id: e.id }), 'Did not finish') }, icon('x')))))),
      h('section', {}, h('h2', {}, `${race.entries.filter((e) => e.ms != null).length} of ${race.entries.length} finished`),
        saving.size > 0 && h('p', {}, `${saving.size} saved on this phone, waiting for signal.`), board(list, me)),
      race.host && h('div', { className: 'rows' },
        action('check', 'End the race', saving.size ? () => toast('Wait for signal so the saved times can send.') : out.length ? ask(`${out.length} still racing. End now and mark them as not finishing?`, () => act('end'), 'End the race') : busy(() => act('end'))),
        action('user-plus', team() ? 'Add a team' : 'Add someone without a phone', addForm),
        action('rotate-ccw', 'False start: restart', ask('Go back to the start and clear every time?', () => act('reset'), 'Clear times'))),
      going && h('div', { className: 'dock' }, h('div', {}, h('button', { id: 'finish', className: 'finish', onclick: legs && !last ? splitTap(me, n) : finishTap(me, true) }, legs && !last ? 'Done' : 'I’ve finished'))),
    ];
  }

  function tick() {
    if (!live() || race.status !== 'running') return;
    const t = serverNow() - race.startAt, phase = document.getElementById('phase'), time = document.getElementById('time');
    if (phase && time) {
      phase.textContent = t < 0 ? 'Get ready' : race.name;
      time.textContent = t < 0 ? Math.ceil(-t / 1000) : clock(t, true);
      const f = document.getElementById('finish');
      if (f) f.disabled = t < 0 || Date.now() < guard;
      const leg = document.getElementById('legtime');
      if (leg) leg.textContent = t < 0 ? '' : clock(t - leg.dataset.from);
      for (const b of app.querySelectorAll('.tap')) b.disabled = t < 0;
    }
    clearTimeout(tick.t);
    tick.t = setTimeout(tick, 100);
  }

  const board = (list, me) => h('ol', { className: 'rows' }, list.map((e) => h('li', { className: e.id === me?.id ? 'me' : '' },
    h('b', { className: `rank r${e.place ?? 0}` }, e.place ?? '–'), avatar(e.name), h('span', {}, e.name),
    h('time', {}, e.ms != null ? clock(e.ms, true) : e.dnf ? 'Did not finish' : race.legs[e.splits.length] ?? 'Racing'),
    race.host && (e.ms != null || e.dnf) && h('button', { className: 'round', 'aria-label': `Undo ${e.name}`, onclick: ask(`Clear ${e.name}’s result${race.status === 'done' ? ' and reopen the race' : ''}?`, () => act('undo', { id: e.id }), 'Clear result') }, icon('rotate-ccw')))));

  function splitTable(me) {
    const legTimes = (e) => race.legs.map((_, i) => {
      const end = e.splits[i] ?? (i === race.legs.length - 1 && e.splits.length === i ? e.ms : null);
      return end == null ? null : end - (i ? e.splits[i - 1] : 0);
    });
    const mine = legTimes(me), all = race.entries.map(legTimes);
    const longest = Math.max(...mine.map((t) => t ?? 0), 1), several = all.filter((t) => t.some((x) => x != null)).length > 1;
    return h('section', {}, h('h2', {}, 'Your splits'), several && h('p', { className: 'fine' }, 'Yellow means you were the fastest. Otherwise, how far behind.'), h('ol', { className: 'splits' }, race.legs.map((l, i) => {
      const best = Math.min(...all.map((t) => t[i] ?? Infinity)), first = mine[i] != null && mine[i] === best;
      return h('li', { className: several && first ? 'best' : '' }, h('span', {}, l), h('b', {}, mine[i] == null ? '–' : clock(mine[i])),
        h('i', { style: `width:${Math.max(3, (100 * (mine[i] ?? 0)) / longest)}%` }), h('small', {}, !several || mine[i] == null ? '' : first ? 'Fastest' : `+${clock(mine[i] - best)}`));
    })));
  }

  function results() {
    const list = ranked(race.entries), me = list.find((e) => e.id === saved().entry?.id), winner = list[0], done = list.filter((e) => e.ms != null);
    const rematch = () => { leave(); createPage({ ...race, hostKey: saved().hostKey }); scrollTo(0, 0); };
    return [
      hero('finish', { title: winner?.ms == null ? 'That’s a wrap.' : me?.place === 1 ? 'You won.' : `${winner.name} takes it.`, sub: race.name, top: 'Results' }),
      stats(me?.ms != null
        ? [['Your time', clock(me.ms, true)], ['Your place', `${ordinal(me.place)} of ${list.length}`], me.place === 1 ? ['Won by', done[1] ? clock(done[1].ms - me.ms, true) : '–'] : ['Behind first', `+${clock(me.ms - winner.ms, true)}`]]
        : [['Winning time', winner?.ms != null ? clock(winner.ms, true) : '–'], ['Finished', `${done.length} of ${list.length}`], ['Date', new Date(race.startAt).toLocaleDateString([], { month: 'short', day: 'numeric' })]]),
      h('section', {}, h('h2', {}, 'Leaderboard'), board(list, me)),
      me?.splits.length > 0 && splitTable(me),
      h('div', { className: 'rows' }, race.host && action('settings-2', 'Host settings', hostTools), !race.host && action('plus', 'Host your own race', () => go('/new'))),
      h('div', { className: 'dock' }, h('div', {},
        h('button', { className: race.next || race.host ? '' : 'primary', onclick: busy(() => shareCard(race, list, me)) }, icon('share'), 'Share results'),
        race.next ? h('button', { className: 'primary', onclick: () => go(`/r/${race.next}`) }, 'See the rematch') : race.host && h('button', { className: 'primary', onclick: rematch }, 'Rematch'))),
    ];
  }
  function leave() { session++; clearTimeout(timer); document.body.classList.remove('racing', 'offline'); document.removeEventListener('visibilitychange', wake); }
  racePage.leave = leave;
  app.replaceChildren(h('p', { className: 'empty' }, 'Loading the race…'));
  poll();
}

function missing(message) {
  swap([hero('park', { title: 'Nothing here.', sub: message }), h('button', { className: 'primary', onclick: () => go('/') }, 'Go to home')], false);
}

// ---------- Results card ----------
async function shareCard(race, list, me) {
  await document.fonts.ready;
  const c = h('canvas', { width: 1080, height: 1350 }), x = c.getContext('2d');
  const face = (size, weight = 700) => { x.font = `${weight} ${size}px "Barlow Condensed", sans-serif`; };
  const fit = (s, width) => { if (x.measureText(s).width <= width) return s; while (s && x.measureText(`${s}…`).width > width) s = s.slice(0, -1); return `${s}…`; };
  const img = new Image();
  img.src = '/img/finish.webp';
  await img.decode();
  const Y = '#ffd21f', W = '#fff', mine = list.find((e) => e.id === me?.id), star = mine?.ms != null ? mine : list[0];
  x.fillStyle = '#0c0e0d'; x.fillRect(0, 0, 1080, 1350);
  const s = 1080 / img.width;
  x.drawImage(img, 0, -90, 1080, img.height * s);
  const g = x.createLinearGradient(0, 120, 0, 760);
  g.addColorStop(0, 'rgba(12,14,13,.25)'); g.addColorStop(0.55, 'rgba(12,14,13,.72)'); g.addColorStop(1, '#0c0e0d');
  x.fillStyle = g; x.fillRect(0, 0, 1080, 760); x.fillStyle = '#0c0e0d'; x.fillRect(0, 759, 1080, 600);
  x.fillStyle = W; face(64); x.fillText(fit(race.name, 960), 60, 420);
  if (star?.ms != null) { x.fillStyle = Y; let size = 280; do { face(size); size -= 10; } while (x.measureText(clock(star.ms, true)).width > 960); x.fillText(clock(star.ms, true), 52, 660); }
  x.fillStyle = W; face(46, 600);
  x.fillText(fit([star?.place && `${star.name}, ${ordinal(star.place)} of ${list.length}`, new Date(race.startAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })].filter(Boolean).join('  ·  '), 960), 60, 735);
  let rows = list.slice(0, 5);
  if (mine && !rows.includes(mine)) rows = [...list.slice(0, 4), mine];
  rows.forEach((e, i) => {
    const y = 850 + i * 88, on = e.id === me?.id;
    x.fillStyle = on ? Y : '#1b1f1d'; x.beginPath(); x.roundRect(60, y - 58, 960, 78, 16); x.fill();
    x.fillStyle = on ? '#10130f' : W; x.textAlign = 'left'; face(50); x.fillText(e.place ?? '–', 90, y);
    face(46, 600); x.fillText(fit(e.name, 520), 170, y);
    x.textAlign = 'right'; face(e.ms != null ? 50 : 36, 600); x.fillText(e.ms != null ? clock(e.ms, true) : 'Did not finish', 990, y);
  });
  x.textAlign = 'left'; x.fillStyle = Y; face(44); x.fillText('Want a rematch?', 60, 1312);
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
  app.replaceChildren(h('header', { className: 'bar' }, h('p', { className: 'mark' }, 'Rematch')), h('h1', {}, 'Is the test working?'),
    h('form', { className: 'stack', onsubmit: busy(async () => {
      const s = await api('/stats', { headers: { 'x-admin-key': input.value } });
      const row = (title, value, note) => h('section', { className: 'panel' }, h('h2', {}, title), h('p', { className: 'big' }, value), h('p', {}, note));
      out.replaceChildren(
        row('Groups that raced again within 30 days', pct(s.groupsRepeatedIn30Days, s.groups), `${s.groupsRepeatedIn30Days} of ${s.groups} groups. Goal: 4 of the first 10.`),
        row('Guests who hosted their own', pct(s.guestsWhoHosted, s.guests), `${s.guestsWhoHosted} of ${s.guests} guests. Goal: 10%.`),
        row('Races finished', String(s.racesRun), `${s.racesCreated} created. A race counts once two people finish.`),
        row('Boards still busy in week two', pct(s.boardsActiveInWeekTwo, s.boardsTwoWeeksOld), `${s.boardsActiveInWeekTwo} of ${s.boardsTwoWeeksOld} boards at least two weeks old. Busy means 3 or more people posted a score on days 8 to 14. ${s.boardsCreated} boards created in total.`));
    }) }, field('Admin key', input), h('button', { className: 'primary' }, 'Show')), out);
}

function route() {
  closeSheets();
  racePage.leave?.();
  boardPage.leave?.();
  scrollTo(0, 0);
  document.title = 'Rematch';
  const m = location.pathname.match(/^\/r\/([a-z0-9]{8})$/);
  const b = location.pathname.match(/^\/b\/([a-z0-9]{8})(\/tv)?$/);
  if (m) racePage(m[1]);
  else if (b) boardPage(b[1], !!b[2], missing);
  else if (location.pathname === '/challenge') createBoardPage();
  else if (location.pathname === '/stats') statsPage();
  else if (location.pathname === '/new') createPage();
  else if (location.pathname === '/') homePage();
  else missing('Check the link, or start a new race.');
}
addEventListener('popstate', route);
route();
