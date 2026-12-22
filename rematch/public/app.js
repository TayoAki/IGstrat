import { api, app, ask, busy, claimHost, clock, copy, device, field, go, h, homeLink, localInput, qr, shareLink, store, swap, tabs, toast, when } from './ui.js';
import { boardPage, createBoardPage } from './board.js';

const RUN = 'Run 1 km';
const COURSES = {
  full: { label: 'Full: 8 x 1 km and 8 stations', legs: [RUN, 'SkiErg 1,000 m', RUN, 'Sled push 50 m', RUN, 'Sled pull 50 m', RUN, 'Burpee broad jumps 80 m', RUN, 'Row 1,000 m', RUN, 'Farmers carry 200 m', RUN, 'Sandbag lunges 100 m', RUN, '100 wall balls'] },
  half: { label: 'Half: every distance cut in two', legs: ['Run 500 m', 'SkiErg 500 m', 'Run 500 m', 'Sled push 25 m', 'Run 500 m', 'Sled pull 25 m', 'Run 500 m', 'Burpee broad jumps 40 m', 'Run 500 m', 'Row 500 m', 'Run 500 m', 'Farmers carry 100 m', 'Run 500 m', 'Sandbag lunges 50 m', 'Run 500 m', '50 wall balls'] },
  park: { label: 'Park: no equipment', legs: ['Run 400 m', '20 burpees', 'Run 400 m', '40 lunges', 'Run 400 m', '30 squats', 'Run 400 m', '20 push-ups'] },
};
const TYPES = {
  run: { label: '5K run', name: 'Saturday 5K', details: '5 km. Two laps of the park.' },
  relay: { label: 'Relay', name: 'Park relay', details: '4 x 1 km. One entry per team. Tap finish when your last runner is in.' },
  fitness: { label: 'Fitness race', name: 'Fitness race', details: 'Agree on weights everyone can handle before you start. Racing in pairs? Use one name for the pair.' },
  custom: { label: 'Make my own', name: '', details: '' },
};

const ranked = (entries) => [...entries].sort((a, b) => (a.ms ?? 1e12) - (b.ms ?? 1e12) || a.dnf - b.dnf || b.splits.length - a.splits.length || a.bib - b.bib)
  .map((e, i, all) => ({ ...e, place: e.ms == null ? null : all.findIndex((x) => x.ms === e.ms) + 1 }));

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
  const legs = h('textarea', { rows: 8, value: (from?.legs?.length ? from.legs : COURSES.full.legs).join('\n') });
  const course = h('select', { onchange: () => { if (course.value) legs.value = COURSES[course.value].legs.join('\n'); } },
    Object.entries(COURSES).map(([k, c]) => h('option', { value: k }, c.label)), h('option', { value: '' }, 'My own list'));
  if (from?.legs?.length) course.value = '';
  legs.addEventListener('input', () => { course.value = ''; });
  const legFields = h('div', { className: 'stack' }, field('Length', course),
    field('Runs and stations, in order', legs, 'One per line, up to 24. Racers tap after each one, so everyone gets split times.'));
  const setType = (t) => {
    legFields.hidden = t !== 'fitness';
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
        legs: type === 'fitness' ? legs.value.split('\n') : [],
        racing: racing.checked, hostName: racing.checked ? hostName.value : '', parent: from?.code,
      },
    });
    if (racing.checked && type !== 'relay') store.set('name', hostName.value.trim());
    store.set(`race:${res.code}`, { hostKey: res.hostKey, entry: res.entry });
    go(`/r/${res.code}`);
  });
  app.replaceChildren(...[
    h('header', { className: 'hero' },
      homeLink(),
      h('h1', {}, from ? 'Run it back.' : 'Turn your friends into a race.'),
      !from && h('p', {}, 'Send a link, start together, tap when you finish. No app and no accounts.')),
    !from && tabs('/'),
    h('form', { className: 'stack', onsubmit: submit },
      h('fieldset', { className: 'types' }, h('legend', {}, 'What are you racing?'),
        Object.entries(TYPES).map(([k, t]) => h('label', {},
          h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => setType(k) }), h('span', {}, t.label)))),
      field('Race name', name),
      legFields,
      field('Details', details),
      field('Where to meet', place),
      field('When', starts),
      h('label', { className: 'check' }, racing, h('span', {}, 'I’m racing too')),
      hostField,
      h('button', { className: 'primary' }, from ? 'Create the rematch' : 'Create the race'),
      h('p', { className: 'fine' }, 'Made for small private groups, up to 30 racers. Check your park’s rules, stay off roads with traffic, and race at your own risk.')),
  ].filter(Boolean));
}

// ---------- Race ----------
let session = 0;

function racePage(raceCode) {
  const id = ++session, key = `race:${raceCode}`, queueKey = `finish:${raceCode}`;
  const saved = () => store.get(key) || {};
  claimHost(key);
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
  const share = (e) => shareLink(race.name, `Race me: ${race.name}`, link)(e);

  function draw() {
    document.title = race.name;
    document.body.classList.toggle('racing', race.status === 'running');
    swap({ open: lobby, running, done: results }[race.status]());
    if (race.status === 'running') { tick(); keepAwake(); } else lock?.release?.().catch(() => {});
  }

  const head = () => h('header', { className: 'hero' },
    homeLink(),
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
        h('details', { className: 'tools', 'data-keep': 'qr' }, h('summary', {}, 'Show a QR code to scan'), qr(link, 'QR code for this race')),
        n > 0 && h('button', { className: n < 2 ? '' : 'primary', onclick: ask(`Start the 10-second countdown for ${n} ${n === 1 ? 'racer' : 'racers'}?`, () => act('start')) }, 'Start the race'),
        h('p', { className: 'fine' }, 'Don’t start until everyone is at the line.')),
      h('section', {}, h('h2', {}, n === 1 ? '1 in' : `${n} in`),
        h('ul', { className: 'bibs' }, race.entries.map((e) => h('li', { className: e.id === me?.id ? 'me' : '' },
          h('b', {}, e.bib), h('span', {}, e.name),
          (race.host || e.id === me?.id) && h('button', {
            className: 'quiet', 'aria-label': `Remove ${e.name}`,
            onclick: ask(`Remove ${e.name}?`, () => act('remove', { id: e.id, key: saved().entry?.key })),
          }, e.id === me?.id && !race.host ? 'Leave' : 'Remove'))))),
      race.legs.length > 0 && h('section', {}, h('h2', {}, 'The course'), h('ol', { className: 'legs' }, race.legs.map((l) => h('li', {}, l)))),
      race.host && addForm(),
      !race.host && h('button', { onclick: share }, 'Invite someone else'),
      race.host && hostTools(),
    ];
  }

  function hostTools() {
    return h('details', { className: 'tools', 'data-keep': 'tools' }, h('summary', {}, 'Host settings'),
      h('button', { onclick: busy(() => copy(`${link}#host=${saved().hostKey}`, 'Host link copied. Keep it private.')) }, 'Copy my host link'),
      h('p', { className: 'fine' }, 'Use it to run this race from another phone. Anyone who has it can control the race.'),
      h('button', { className: 'danger', onclick: ask('Delete this race and everyone’s times? You can’t undo this.', async () => { await act('delete'); store.del(key); go('/'); }) }, 'Delete this race'));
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
    seen = '';
    draw();
    await flush();
    poll();
  };
  function station(me) {
    const done = splitsOf(me), n = done.length, last = n >= race.legs.length - 1;
    return h('section', { className: 'station' },
      h('p', {}, `${n + 1} of ${race.legs.length}`), h('h2', { id: 'leg' }, race.legs[n]),
      h('p', { id: 'legtime', 'data-from': done.at(-1) ?? 0 }),
      h('button', { id: 'finish', className: 'finish', onclick: last ? finishTap(me, true) : splitTap(me, n) }, last ? 'I’ve finished' : 'Done'),
      !last && h('p', {}, `Next: ${race.legs[n + 1]}`),
      n > 0 && done.length === me.splits.length && h('button', { className: 'quiet', onclick: ask(`Go back to ${race.legs[n - 1]}?`, () =>
        act('unsplit', { id: me.id, key: saved().entry.key, leg: n - 1, startAt: race.startAt })) }, 'Tapped by mistake? Go back'));
  }

  function running() {
    const me = myEntry(), saving = new Map(queue().filter((f) => f.leg == null && f.startAt === race.startAt).map((f) => [f.id, f]));
    const waiting = me && saving.get(me.id), list = ranked(race.entries);
    const out = list.filter((e) => e.ms == null && !e.dnf && !saving.has(e.id));
    const mineDone = me && (me.ms != null || waiting);
    return [
      h('div', { className: 'clock', role: 'timer' }, h('p', { id: 'phase' }), h('p', { id: 'time' })),
      me && !me.dnf && (mineDone
        ? h('section', { className: 'done' }, h('p', {}, me.ms != null ? `${ordinal(list.find((e) => e.id === me.id).place)} so far` : 'Saved on your phone. Sending it when you have signal.'),
          h('strong', {}, clock(me.ms ?? waiting.at - waiting.startAt, true)))
        : race.legs.length ? station(me) : h('button', { id: 'finish', className: 'finish', onclick: finishTap(me, true) }, 'I’ve finished')),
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
      if (f) f.disabled = t < 0 || Date.now() < guard;
      const leg = document.getElementById('legtime');
      if (leg) leg.textContent = t < 0 ? '' : `${clock(t - leg.dataset.from)} on this one`;
      for (const b of app.querySelectorAll('.tap')) b.disabled = t < 0;
    }
    clearTimeout(tick.t);
    tick.t = setTimeout(tick, 100);
  }

  const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
  const board = (list, me) => h('ol', { className: 'board' }, list.map((e) => h('li', { className: e.id === me?.id ? 'me' : '' },
    h('b', {}, e.place ?? '–'), h('span', {}, e.name),
    h('time', {}, e.ms != null ? clock(e.ms, true) : e.dnf ? 'Did not finish' : race.legs[e.splits.length] ?? 'Racing'),
    race.host && (e.ms != null || e.dnf) && h('button', { className: 'quiet', 'aria-label': `Undo ${e.name}`, onclick: ask(`Clear ${e.name}’s result${race.status === 'done' ? ' and reopen the race' : ''}?`, () => act('undo', { id: e.id })) }, 'Undo'))));

  function splitTable(me) {
    const legTimes = (e) => race.legs.map((_, i) => {
      const end = e.splits[i] ?? (i === race.legs.length - 1 && e.splits.length === i ? e.ms : null);
      return end == null ? null : end - (i ? e.splits[i - 1] : 0);
    });
    const mine = legTimes(me), all = race.entries.map(legTimes);
    return h('section', {}, h('h2', {}, 'Your splits'), h('table', { className: 'splits' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Part'), h('th', {}, 'You'), h('th', {}, 'Fastest'))),
      h('tbody', {}, race.legs.map((l, i) => {
        const best = Math.min(...all.map((t) => t[i] ?? Infinity));
        return h('tr', { className: mine[i] != null && mine[i] === best ? 'best' : '' }, h('td', {}, l), h('td', {}, mine[i] == null ? '–' : clock(mine[i])), h('td', {}, best === Infinity ? '–' : clock(best)));
      }))));
  }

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
      me?.splits.length > 0 && splitTable(me),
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
  app.replaceChildren(h('header', { className: 'hero' }, h('p', { className: 'mark' }, 'Rematch'), h('h1', {}, 'Nothing here.'), h('p', {}, message)),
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
        row('Races finished', String(s.racesRun), `${s.racesCreated} created. A race counts once two people finish.`),
        row('Boards still busy in week two', pct(s.boardsActiveInWeekTwo, s.boardsTwoWeeksOld), `${s.boardsActiveInWeekTwo} of ${s.boardsTwoWeeksOld} boards at least two weeks old. Busy means 3 or more people posted a score on days 8 to 14. ${s.boardsCreated} boards created in total.`));
    }) }, field('Admin key', input), h('button', { className: 'primary' }, 'Show')), out);
}

function route() {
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
  else if (location.pathname === '/') createPage();
  else missing('Check the link, or start a new race.');
}
addEventListener('popstate', route);
route();
