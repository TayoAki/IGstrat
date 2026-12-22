import {
  action, api, app, ask, beep, bib, busy, buzz, cardPhoto, claimHost, clock, closeSheets, coach, copy, countdown, device, field, forget, go, h, hero, icon, link as to, moment,
  ordinal, part, photo, qr, recent, remember, scene, shareLink, sheet, soundReady, stats, store, swap, tabs, toast, when, whenField, pace, pic, sameName, squadFields,
} from './ui.js';
import { boardPage, createBoardPage, show } from './board.js';
import { createStreakPage, streakPage } from './streak.js';
import { clubPage, createClubPage } from './club.js';
import { eventPage, planPage } from './event.js';
import { account, legal, mePage, signedIn, sync } from './profile.js';
import { findPage } from './find.js';
import { plural } from './live.js';

import { COURSES, coursesFor } from './courses.js';
import { RACES, distance, isRun, km, teamScores, verdict } from './races.js';
import { allow, canTrack, stopWanting, tracker, wants } from './gps.js';
import { contactPage, deskPanel } from './desk.js';

const TYPES = { ...RACES, custom: { label: 'Make my own', note: 'Your rules', name: 'Our race', details: '' } };

const ranked = (entries) => [...entries].sort((a, b) => (a.ms ?? 1e12) - (b.ms ?? 1e12) || a.dnf - b.dnf || b.splits.length - a.splits.length || a.bib - b.bib)
  .map((e, i, all) => ({ ...e, place: e.ms == null ? null : all.findIndex((x) => x.ms === e.ms) + 1 }));

const GEAR = /sled|ski|row|wall ball|carry|sandbag/i;
const photoOf = (race) => (race.type === 'custom' ? 'park' : race.type === 'fitness' && !race.legs.some((l) => GEAR.test(l)) ? 'park' : race.type);
const course = (legs) => h('ol', { className: 'course' }, legs.map((l) => { const [amount, name] = part(l); return h('li', {}, h('span', {}, name), h('b', {}, amount)); }));

// ---------- Home ----------
function homePage() {
  const mine = h('div', { className: 'stack' });
  const start = location.pathname;
  function fill() {
    const all = recent(), races = all.filter((r) => r.path.startsWith('/r/')), boards = all.filter((r) => r.path.startsWith('/b/')), streaks = all.filter((r) => r.path.startsWith('/s/')), clubs = all.filter((r) => r.path.startsWith('/c/'));
    const plans = all.filter((r) => r.path.startsWith('/e/') && r.data.status !== 'cancelled' && r.data.starts > Date.now() - 12 * 3_600_000).sort((a, b) => a.data.starts - b.data.starts);
    const next = races.filter((r) => r.data.status !== 'done').sort((a, b) => (a.data.starts ?? 0) - (b.data.starts ?? 0)), past = races.filter((r) => r.data.status === 'done');
    mine.replaceChildren(...[
      plans.length > 0 && h('section', {}, h('h2', {}, 'Coming up'), plans.slice(0, 4).map(({ path, data }) => {
        const me = data.guests.find((g) => g.id === store.get(`event:${path.slice(3)}`)?.me?.id);
        return h('a', { className: 'card', href: path, onclick: to(path) }, cardPhoto(data.cover), h('span', { className: 'chip' }, countdown(data.starts)), h('strong', {}, data.name),
          h('span', {}, `${when(data.starts)} · ${data.going} going${me ? '' : ' · RSVP'}`));
      })),
      clubs.length > 0 && h('section', {}, h('h2', {}, 'Your run clubs'), h('div', { className: 'rows' }, clubs.slice(0, 4).map(({ path, data }) =>
        h('a', { className: 'action', href: path, onclick: to(path) }, icon('users'), h('span', {}, data.name, h('small', {}, `Next run ${when(data.run.starts)} · ${data.run.count} going`)), icon('chevron-right'))))),
      streaks.length > 0 && h('section', {}, h('h2', {}, 'Your streaks'), h('div', { className: 'rows' }, streaks.slice(0, 4).map(({ path, data }) => {
        const me = data.members.find((m) => m.id === store.get(`streak:${path.slice(3)}`)?.member?.id), out = data.members.filter((m) => m.begun && !m.done && !m.finished).length;
        return h('a', { className: 'action', href: path, onclick: to(path) }, h('b', { className: `flame${me?.streak ? '' : ' out'}` }, icon('flame'), me?.streak ?? '–'), h('span', {}, data.name,
          h('small', {}, !me ? 'Tap to join' : me.finished ? 'Finished!' : !me.begun ? 'Starts soon' : me.done ? (out ? `You’re done. Waiting on ${out}.` : 'Everyone is done today.') : `Day ${me.day}: ${me.left} left today`)), icon('chevron-right'));
      }))),
      next.length > 0 && h('section', {}, h('h2', {}, 'Up next'), next.slice(0, 3).map(({ path, data }) => h('a', { className: 'card', href: path, onclick: to(path) }, cardPhoto(photoOf(data)),
        h('span', { className: 'chip' }, data.status === 'running' ? 'Racing now' : data.starts ? countdown(data.starts) : 'Any time'), h('strong', {}, data.name),
        h('span', {}, [data.starts && when(data.starts), `${data.entries.length} in`].filter(Boolean).join(' · '))))),
      boards.length > 0 && h('section', {}, h('h2', {}, 'Today’s challenge'), boards.slice(0, 3).map(({ path, data }) => h('a', { className: 'card short', href: path, onclick: to(path) }, cardPhoto(scene(`${data.today.title} ${data.today.details}`, 'crew')),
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
      : h('header', { className: 'hero' }, photo('run'), h('p', { className: 'mark herotop' }, 'Rematch'), h('h1', {}, 'Get your people moving.'), h('p', { className: 'sub' }, 'Races, field days, run clubs and streaks. One link, no app.')),
    mine,
    h('section', {}, h('h2', {}, 'Plan something'), h('div', { className: 'rail' }, [...['run', 'xc', 'walk'].map((k) => [k, RACES[k].label, RACES[k].note]), ['field', 'Field day', 'Teams and silly games'], ...['trail', 'track', 'mud', 'tri', 'fitness', 'relay'].map((k) => [k, RACES[k].label, RACES[k].note]), ['other', 'Anything', 'Your idea']].map(([k, label, note]) =>
      h('a', { className: 'card tall', href: `/plan?type=${k}`, onclick: to(`/plan?type=${k}`) }, cardPhoto(k === 'other' ? 'picnic' : k, '(min-width: 900px) 230px, 168px'), h('strong', {}, label), h('span', {}, note)))),
      h('div', { className: 'rows' }, action('timer', 'Race right now', () => go('/new'), 'Skip the invite and go straight to the start line'))),
    h('section', {}, h('h2', {}, 'Join one near you'), h('a', { className: 'card short', href: '/find', onclick: to('/find') }, cardPhoto('xc'), h('strong', {}, 'Find a race or club'), h('span', {}, 'Public races and run clubs, open to anyone.'))),
    h('section', {}, h('h2', {}, 'Run clubs'), h('a', { className: 'card short', href: '/club', onclick: to('/club') }, cardPhoto('run'), h('strong', {}, 'Start a run club'), h('span', {}, 'A run every week, members, messages and awards. Free in beta.'))),
    h('section', {}, h('h2', {}, 'Keep a streak together'), h('a', { className: 'card coachcard', href: '/streak', onclick: to('/streak') }, coach('happy'), h('strong', {}, 'Group streak'), h('span', {}, '75 days, 30 days or your own. Friends notice if you skip.'))),
    h('section', {}, h('h2', {}, 'For gyms and groups'), h('a', { className: 'card short', href: '/challenge', onclick: to('/challenge') }, cardPhoto('crew'),
      h('strong', {}, 'Daily challenge board'), h('span', {}, 'One QR code. A new challenge every day.'))),
    legal(), tabs('home'),
  ], false);
  // Show what this phone remembers straight away, then refresh it.
  Promise.allSettled(fresh.slice(0, 8).map(async ({ path }) => {
    try {
      const data = await api(path.replace('/r/', '/races/').replace('/b/', '/boards/').replace('/s/', '/streaks/').replace('/e/', '/events/').replace('/c/', '/clubs/'));
      store.set('recent', recent().map((r) => (r.path === path ? { path, data } : r)));
    } catch (e) { if (e.status === 404) forget(path); }
  })).then(() => { if (location.pathname === start) fill(); });
}

// ---------- Create ----------
function createPage(from) {
  const wanted = new URLSearchParams(location.search).get('type');
  let type = from?.type || (Object.hasOwn(TYPES, wanted) ? wanted : 'run');
  const saturday = new Date();
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  saturday.setHours(9, 0, 0, 0);
  const name = h('input', { required: true, maxLength: 60, value: from?.name || TYPES[type].name, autocomplete: 'off' });
  const details = h('textarea', { maxLength: 300, rows: 3, value: from?.details ?? TYPES[type].details });
  const place = h('input', { maxLength: 100, value: from?.place || '', placeholder: 'Main gate, Riverside Park', autocomplete: 'off' });
  const starts = whenField(+saturday, { name });
  const hostName = h('input', { required: true, maxLength: 30, value: store.get('name') || '', autocomplete: 'nickname' });
  const hostLabel = h('span', {}, 'Your name');
  const own = account(), host = account(hostName), accountBox = h('div', { className: 'stack' }), whoBox = () => accountBox.replaceChildren(...(racing.checked && type !== 'relay' ? host : own).els);
  const racing = h('input', { type: 'checkbox', checked: true, onchange: () => { hostName.required = racing.checked; hostField.hidden = !racing.checked; whoBox(); } });
  const hostField = h('label', { className: 'field' }, hostLabel, hostName, h('small', {}, 'A first name or nickname is enough. Anyone with the link can see it.'));
  const legs = h('textarea', { rows: 8, value: (from?.legs || []).join('\n') }), squads = squadFields(from?.squads, from?.score), squadBox = h('div', { className: 'stack' }, ...squads.els);
  const preview = h('div');
  const list = () => legs.value.split('\n').map((l) => l.trim()).filter(Boolean);
  const length = h('select', { onchange: () => { if (length.value) legs.value = COURSES[length.value].legs.join('\n'); paint(); } });
  legs.addEventListener('input', () => { length.value = ''; paint(); });
  const top = h('div');
  function paint() {
    preview.replaceChildren(course(list()));
    top.replaceChildren(hero(photoOf({ type, legs: list() }), { title: from ? 'Run it back.' : TYPES[type].label, sub: from ? 'Same race, new day.' : 'Send a link, start together, tap when you finish.', back: from ? `/r/${from.code}` : '/' }));
  }
  const legFields = h('div', { className: 'stack' }, field('Runs and stations, in order', legs, 'One per line, up to 24. Racers tap after each one, so everyone gets split times.'), preview);
  const lengthField = field('Length', length);
  const more = h('details', { className: 'more' }, h('summary', {}, icon('settings-2'), h('span', {}, 'Customize', h('small', {}, 'Name, place, course and notes'))),
    h('div', { className: 'stack' }, field('Race name', name), field('Where to meet', place), field('Notes for racers', details), legFields,
      h('label', { className: 'check' }, racing, h('span', {}, 'I’m racing too'))));
  const setType = (t) => {
    const known = coursesFor(t);
    legFields.hidden = lengthField.hidden = !known.length;
    squadBox.hidden = t !== 'xc';
    length.replaceChildren(...known.map(([k, c]) => h('option', { value: k }, c.label)), h('option', { value: '' }, 'My own list'));
    if (from?.legs?.length) length.value = '';
    else if (known.length) legs.value = known[0][1].legs.join('\n');
    if (sameName(name.value, TYPES[type].name)) name.value = TYPES[t].name;
    if (details.value === TYPES[type].details) details.value = TYPES[t].details;
    type = t;
    if (!from) starts.sync();
    hostLabel.textContent = t === 'relay' ? 'Your team name' : 'Your name';
    whoBox();
    paint();
  };
  setType(type);
  const submit = busy(async () => {
    await (racing.checked && type !== 'relay' ? host : own).ready();
    const res = await api('/races', {
      hostKey: from?.hostKey,
      body: {
        name: name.value, type, details: details.value, place: place.value, device,
        starts: starts.get(),
        legs: coursesFor(type).length ? list() : [], ...(type === 'xc' && squads.get()),
        racing: racing.checked, hostName: racing.checked ? hostName.value : '', parent: from?.code,
      },
    });
    if (racing.checked && type !== 'relay') store.set('name', hostName.value.trim());
    store.set(`race:${res.code}`, { hostKey: res.hostKey, entry: res.entry });
    go(`/r/${res.code}`);
  });
  const form = h('form', { className: 'stack', onsubmit: submit },
    h('fieldset', { className: 'pills' }, h('legend', { className: 'hide' }, 'What are you racing?'),
      Object.keys(TYPES).map((k) => h('label', {},
        h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => setType(k) }), h('span', {}, TYPES[k].label)))),
    lengthField,
    squadBox,
    starts.el,
    hostField, accountBox,
    more,
    h('button', { className: 'primary' }, from ? 'Create the rematch' : 'Create the race'),
    h('p', { className: 'fine' }, 'Made for small private groups, up to 200 racers. Check your park’s rules, stay off roads with traffic, and race at your own risk.'));
  // Never let a missing field hide inside the closed section.
  form.addEventListener('invalid', (e) => { if (more.contains(e.target)) more.open = true; }, true);
  swap([
    top,
    form,
    !from && tabs('plan'),
  ], false);
}

// ---------- Race ----------
let session = 0;

function racePage(raceCode) {
  const id = ++session, key = `race:${raceCode}`, queueKey = `finish:${raceCode}`;
  const saved = () => store.get(key) || {};
  claimHost(key);
  let photos, race, shown, offset = 0, seen = '', timer, lock, bestTrip = Infinity;
  const live = () => id === session, trip = tracker(raceCode), measured = () => isRun(race.type) && !race.legs.length;
  const serverNow = () => Date.now() + offset;
  const myEntry = () => race.entries.find((e) => e.id === saved().entry?.id);

  function accept(next, sent) {
    const trip = Date.now() - sent;
    if (trip <= bestTrip + 50) { offset = next.now - (sent + trip / 2); bestTrip = Math.min(bestTrip, trip); }
    race = next;
    const { now, ...rest } = next;
    const sig = JSON.stringify([rest, saved(), store.get(queueKey)]);
    if (!photos) photos = [...new Set([...next.legs.map((l) => scene(l, 'crew')), 'win', 'finish'])].map((n) => Object.assign(new Image(), { fetchPriority: 'low', src: pic(n) })); // ready for when the signal drops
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
    const mine = myEntry();
    if (race.status === 'running' && measured() && wants() && mine && mine.ms == null && !mine.dnf && !queue().some((f) => f.leg == null && f.id === mine.id && f.startAt === race.startAt)) trip.run(race.startAt, offset); else trip.stop();
    if (race.status !== 'running') { document.getElementById('count')?.remove(); beat = null; }
    if (race.status === 'running') { tick(); keepAwake(); } else lock?.release?.().catch(() => {});
  }

  const team = () => race.type === 'relay';
  const addForm = () => {
    const input = h('input', { required: true, maxLength: 30, autocomplete: 'off' }), pick = squadPick();
    sheet(team() ? 'Add a team' : 'Add someone without a phone', h('form', { className: 'stack', onsubmit: busy(async () => { await act('add', { name: input.value, squad: pick ? pick.value : undefined }); toast(`${input.value.trim()} is in.`); input.value = ''; input.focus(); }) },
      field(team() ? 'Team name' : 'Their name', input, 'You tap their name when they finish.'), pick && field('Team', pick), h('button', { className: 'primary' }, 'Add')));
  };
  const squadSheet = (e) => sheet(`${e.name}’s team`, ...race.squads.map((s) => h('button', { 'aria-pressed': String(s === e.squad), className: s === e.squad ? 'primary' : '', onclick: busy(async () => { await act('squad', { id: e.id, key: saved().entry?.key, squad: s }); closeSheets(); }) }, s)),
    e.squad && h('button', { onclick: busy(async () => { await act('squad', { id: e.id, key: saved().entry?.key, squad: null }); closeSheets(); }) }, 'No team'));
  const squadPick = () => race.squads.length > 0 && h('select', { 'data-keep': 'squad' }, h('option', { value: '' }, 'No team'), race.squads.map((s) => h('option', { value: s }, s)));
  const squadTable = () => {
    if (!race.squads.length) return null;
    const { table, short } = teamScores(race.entries, race.squads, race.score);
    if (!table.length && !short.length) return null;
    return h('section', {}, h('h2', {}, 'Team scores'), h('ol', { className: 'rows' }, table.map((t) => h('li', {}, h('b', { className: `rank r${t.rank}` }, t.rank), h('span', {}, t.squad, h('small', {}, t.places.join(' + '))), h('time', {}, t.points))),
      short.map((t) => h('li', {}, h('b', { className: 'rank r0' }, '–'), h('span', {}, t.squad, h('small', {}, `Needs ${race.score} finishers, has ${t.finished}`))))), h('p', { className: 'fine' }, `Lowest total wins. The first ${race.score} on each team score.`));
  };
  const showQr = () => sheet('Scan to join', qr(link, 'QR code for this race'), h('button', { onclick: share }, icon('share'), 'Share the link instead'));

  const steps = (joined) => h('ol', { className: 'steps' }, [
    !joined && ['Add your name', 'You get a race number. No app to install.'],
    ['Open this page at the start', 'It counts down out loud on everyone’s phone at once.'],
    race.legs.length ? ['Tap Done after each part', 'It tells you what’s next. The last tap is your finish.'] : ['Tap “I’ve finished” at the line', team() ? 'One tap when your last runner is in.' : 'No signal? Tap anyway. Your time is saved.'],
  ].filter(Boolean).map(([a, b]) => h('li', {}, h('span', {}, a, h('small', {}, b)))));

  async function join(name, claim, squad) {
    const sent = Date.now();
    let res;
    try { res = await api(`/races/${raceCode}/join`, { body: { name, device, claim, squad } }); } catch (e) {
      if (e.status !== 409 || !race.entries.some((x) => x.name.toLowerCase() === name.trim().toLowerCase())) throw e;
      sheet(`${name.trim()} is already in. Is that you?`, h('p', {}, 'Say yes if you joined earlier from another browser or phone.'),
        h('button', { className: 'primary', onclick: busy(async () => { await join(name, true, squad); closeSheets(); }) }, 'Yes, that’s me'), h('button', { onclick: closeSheets }, 'No, I’ll use another name'));
      return;
    }
    if (!team()) store.set('name', name.trim());
    store.set(key, { ...saved(), entry: res.made });
    accept(res.race, sent);
  }
  const joinForm = (button) => {
    const input = h('input', { required: true, maxLength: 30, autocomplete: 'nickname', value: team() ? '' : store.get('name') || '', 'data-keep': 'join' }), pick = squadPick(), acc = account(team() ? null : input);
    return h('form', { className: 'panel stack', onsubmit: busy(async () => { await acc.ready(); await join(input.value, undefined, pick ? pick.value : undefined); }) },
      field(team() ? 'Your team name' : 'Your name', input, 'A first name or nickname is enough. Anyone with the link can see it.'), pick && field('Your team', pick), ...acc.els, h('button', { className: 'primary' }, button));
  };

  // Friends can join while the host is looking at the question, so the count keeps up.
  const countIn = () => { const p = document.getElementById('atline'), n = race.entries.length; if (p) p.textContent = `${n} ${team() ? (n === 1 ? 'team' : 'teams') : n === 1 ? 'racer' : 'racers'} in. The countdown takes 10 seconds.`; };
  function lobby() {
    countIn();
    const me = myEntry(), n = race.entries.length;
    return [
      hero(photoOf(race), { title: race.name, sub: [race.starts && when(race.starts), race.place].filter(Boolean).join(' · '), top: TYPES[race.type].label }),
      !me && !race.host && joinForm('I’m in'),
      stats([[team() ? 'Teams in' : 'Racers in', n], race.legs.length ? ['Parts', race.legs.length] : ['Type', TYPES[race.type].label], ['Starts', race.starts ? countdown(race.starts) : 'Any time']]),
      me && h('section', { className: 'panel number' }, bib(me.bib, me.name), h('div', {}, h('h2', {}, 'You’re in.'), h('p', {}, race.host ? 'Start the race when everyone is at the line.' : race.starts ? `See you ${when(race.starts)}.` : 'Keep this page handy.'))),
      !race.host && h('section', {}, h('h2', {}, me ? 'What happens next' : 'How it works'), steps(!!me)),
      me && gpsChoice(),
      race.details && h('p', {}, race.details),
      h('section', {}, h('h2', {}, 'Start list'), h('ul', { className: 'rows' }, race.entries.map((e) => h('li', { className: e.id === me?.id ? 'me' : '' },
        bib(e.bib), h('span', {}, e.name, e.squad && h('small', {}, e.squad)),
        race.squads.length > 0 && (race.host || e.id === me?.id) && h('button', { className: e.squad ? 'mini quiet' : 'mini', 'aria-label': `Team for ${e.name}`, onclick: () => squadSheet(e) }, e.squad ? 'Change' : 'Pick team'),
        (race.host || e.id === me?.id) && h('button', {
          className: 'round', 'aria-label': e.id === me?.id && !race.host ? 'Leave the race' : `Remove ${e.name}`,
          onclick: ask(e.id === me?.id && !race.host ? 'Leave this race?' : `Remove ${e.name}?`, () => act('remove', { id: e.id, key: saved().entry?.key }), e.id === me?.id && !race.host ? 'Leave' : 'Remove'),
        }, icon('x')))),
      race.host && h('li', {}, h('button', { className: 'add', onclick: addForm }, icon('user-plus'), team() ? 'Add a team' : 'Add someone without a phone')))),
      race.legs.length > 0 && h('section', {}, h('h2', {}, 'The course'), course(race.legs)),
      plan(),
      h('div', { className: 'rows' }, action('qr-code', 'Show a QR code to scan', showQr), race.host && action('settings-2', 'Host settings', hostTools, 'Host link, changes and delete')),
      (me || race.host) && h('div', { className: 'dock' }, h('div', {},
        h('button', { className: race.host && n > 1 ? '' : 'primary', onclick: share }, icon('share'), race.host ? 'Invite' : 'Invite someone else'),
        race.host && n > 0 && h('button', { className: n > 1 ? 'primary' : '', onclick: () => { sheet('Is everyone at the line?', h('p', { id: 'atline' }), h('button', { className: 'primary', onclick: busy(async () => { await act('start'); closeSheets(); }) }, 'Start the countdown'), h('button', { onclick: closeSheets }, 'Cancel')); countIn(); } }, 'Start the race'))),
    ];
  }

  // Proof you covered the distance, if you want it. The time still comes from the tap.
  const gpsChoice = () => measured() && canTrack() && h('section', { className: 'panel' }, h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: wants(), onchange: async (e) => {
    const box = e.target;
    if (!box.checked) return void (stopWanting(), toast('GPS is off.'));
    box.disabled = true;
    try { await allow(); toast('GPS is ready. Keep this page open while you race.'); } catch (err) { box.checked = false; toast(err.message); } finally { box.disabled = false; }
  } }), h('span', {}, 'Measure my distance with GPS', h('small', {}, 'Your result shows how far you went. Keep this page open and the screen on. Your route never leaves your phone.'))));

  function hostTools() {
    sheet('Host settings',
      h('button', { onclick: busy(() => copy(`${link}#host=${saved().hostKey}`, 'Host link copied. Keep it private.')) }, 'Copy my host link'),
      h('p', { className: 'fine' }, 'Use it to run this race from another phone. Anyone who has it can control the race.'),
      h('button', { className: 'danger', onclick: ask('Delete this race and everyone’s times? You can’t undo this.', async () => { await act('delete'); store.del(key); forget(`/r/${raceCode}`); go('/'); }, 'Delete') }, 'Delete this race'));
  }

  const finishTap = (entry, own) => async () => {
    const at = Math.round(serverNow());
    const body = { id: entry.id, at, startAt: race.startAt, key: own ? saved().entry.key : undefined, ...(own && wants() && measured() && { gps: trip.meters(race.startAt) ?? undefined }) };
    if (queue().some((f) => f.leg == null && f.id === entry.id && f.startAt === race.startAt)) return;
    store.set(queueKey, [...queue(), body]);
    buzz(60);
    beep([[880, 0.12]]);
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
    buzz(60);
    beep([[880, 0.12]]);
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
      h('section', { className: 'station' }, photo(scene(name, 'crew')),
        h('p', { className: 'chip' }, `${n + 1} of ${race.legs.length}`), h('h2', { id: 'leg' }, name), amount && h('p', { className: 'amount' }, amount),
        h('p', { id: 'legtime', 'data-from': done.at(-1) ?? 0 })),
      h('div', { className: 'next' }, h('p', {}, last ? 'Last one. Empty the tank.' : ['Next: ', h('b', {}, race.legs[n + 1])]),
        n > 0 && done.length === me.splits.length && h('button', { className: 'round', 'aria-label': `Tapped by mistake? Go back to ${race.legs[n - 1]}`, onclick: ask(`Go back to ${race.legs[n - 1]}?`, () =>
          act('unsplit', { id: me.id, key: saved().entry.key, leg: n - 1, startAt: race.startAt }), 'Go back', false) }, icon('rotate-ccw'))),
    ];
  }

  const dropOut = (e) => h('button', { className: 'round', 'aria-label': `${e.name} did not finish`, onclick: ask(`Mark ${e.name} as not finishing?`, () => act('dnf', { id: e.id }), 'Did not finish') }, icon('x'));

  let find = '';
  const matches = (e) => { const f = find.trim().toLowerCase(); return !f || (/^\d+$/.test(f) ? String(e.bib).startsWith(f) : e.name.toLowerCase().includes(f)); };
  const sift = () => { const out = new Map(race.entries.map((e) => [String(e.id), e])); for (const d of app.querySelectorAll('.taps > div')) d.hidden = !matches(out.get(d.dataset.id)); };
  const plan = () => race.invite && h('a', { className: 'button', href: `/e/${race.invite}`, onclick: (x) => { x.preventDefault(); go(`/e/${race.invite}`); } }, icon('shield'), 'Invite and safety card');

  function running() {
    const me = myEntry(), saving = new Map(queue().filter((f) => f.leg == null && f.startAt === race.startAt).map((f) => [f.id, f]));
    const waiting = me && saving.get(me.id), list = ranked(race.entries);
    const out = list.filter((e) => e.ms == null && !e.dnf && !saving.has(e.id));
    const mineDone = me && (me.ms != null || waiting), going = me && !me.dnf && !mineDone, legs = race.legs.length;
    const n = going ? splitsOf(me).length : 0, last = n >= legs - 1;
    return [
      !legs && h('div', { className: 'backdrop' }, photo(photoOf(race))),
      h('div', { className: `clock${going && legs ? ' small' : ''}`, role: 'timer' }, h('p', { id: 'phase' }), h('p', { id: 'time' })),
      going && measured() && wants() && h('p', { id: 'gps', role: 'status' }),
      going && legs > 0 && station(me),
      !me && !race.host && joinForm('Join the race now'),
      me && mineDone && h('section', { className: 'done' }, bib(me.bib, me.name), h('p', {}, me.ms != null ? `${ordinal(list.find((e) => e.id === me.id).place)} so far` : 'Saved on your phone. Sending it when you have signal.'),
        h('strong', {}, clock(me.ms ?? waiting.at - waiting.startAt, true)), h('p', {}, 'You’re done. Results appear here when everyone is in.')),
      race.host && !going && out.length > 0 && h('section', {}, h('h2', {}, 'Tap a name as they cross the line'),
        race.entries.length > 15 && h('input', { type: 'search', 'aria-label': 'Find a name or number', placeholder: 'Find a name or number', 'data-keep': 'find', value: find, oninput: (x) => { find = x.target.value; sift(); } }),
        h('div', { className: 'taps' }, out.map((e) => h('div', { hidden: !matches(e), 'data-id': e.id },
          h('button', { className: 'tap', onclick: () => { const box = app.querySelector('[data-keep=find]'); find = ''; if (box) box.value = ''; sift(); return finishTap(e, false)(); } }, bib(e.bib), e.name), dropOut(e))))),
      h('section', {}, h('h2', {}, `${race.entries.filter((e) => e.ms != null).length} of ${race.entries.length} finished`),
        saving.size > 0 && h('p', {}, `${saving.size} saved on this phone, waiting for signal.`), board(list, me, race.host && going ? out : [])),
      plan(),
      race.host && h('div', { className: 'rows' },
        action('check', 'End the race', saving.size ? () => toast('Wait for signal so the saved times can send.') : out.length ? ask(`${out.length} still racing. End now and mark them as not finishing?`, () => act('end'), 'End the race') : busy(() => act('end'))),
        action('user-plus', team() ? 'Add a team' : 'Add someone without a phone', addForm),
        action('rotate-ccw', 'False start: restart', ask('Go back to the start and clear every time?', () => act('reset'), 'Clear times'))),
      going && h('div', { className: 'dock' }, n === 0 && h('p', {}, legs ? 'Tap when you’ve finished this part' : team() ? 'Tap when your last runner is in' : 'Tap as you cross the line'), h('div', {}, h('button', { id: 'finish', className: 'finish', onclick: legs && !last ? splitTap(me, n) : finishTap(me, true) }, legs && !last ? 'Done' : 'I’ve finished'))),
    ];
  }

  // The countdown fills the screen, beeps the last three seconds, then shouts go.
  let beat = null;
  function count(t) {
    const old = document.getElementById('count');
    if (t >= 900 || race.status !== 'running') { old?.remove(); return; }
    const n = t < 0 ? Math.ceil(-t / 1000) : 0, me = myEntry();
    const box = old || document.body.appendChild(h('div', { id: 'count', role: 'timer' }, h('p', {}, 'Get ready'), h('strong', {}), me && h('p', {}, me.name),
      h('p', { className: 'mute' }, 'Tap the screen for sound'), race.host && h('button', { onclick: busy(() => act('reset')) }, 'Stop the countdown')));
    box.querySelector('.mute').hidden = soundReady();
    if (n === beat) return;
    if (n === 0) { beep([[1320, 0.9]]); buzz(500); } else if (n <= 3) { beep([[660, 0.2]]); buzz(120); }
    beat = n;
    box.className = n === 0 ? 'go' : n <= 3 ? 'near' : '';
    box.querySelector('strong').textContent = n || 'GO';
  }

  function tick() {
    clearTimeout(tick.t);
    if (!live() || race.status !== 'running') return;
    const t = serverNow() - race.startAt, phase = document.getElementById('phase'), time = document.getElementById('time');
    count(t);
    if (phase && time) {
      phase.textContent = race.name;
      time.textContent = clock(t, true);
      const g = document.getElementById('gps'), far = g && trip.meters(race.startAt), said = g && (trip.trouble() || `${/^en-(US|GB)|^en$/.test(navigator.language) ? `${(far / 1609.344).toFixed(2)} mi` : `${km(far)} km`} by GPS. Keep this page open.`);
      if (g && g.textContent !== said) g.textContent = said;
      const f = document.getElementById('finish');
      if (f) f.disabled = t < 0 || Date.now() < guard;
      const leg = document.getElementById('legtime');
      if (leg) leg.textContent = clock(t - leg.dataset.from);
      for (const b of app.querySelectorAll('.tap')) b.disabled = t < 0;
    }
    tick.t = setTimeout(tick, t < 1000 ? 40 : 100);
  }

  const gpsBadge = (e) => { const v = verdict(e.gps, distance(race)); return v && h('small', { className: v.ok ? 'gps ok' : v.ok === false ? 'gps short' : 'gps' }, v.words); };
  // While the host is racing too, each person still out gets a small finish button here.
  const board = (list, me, out = []) => h('ol', { className: 'rows' }, list.map((e) => {
    const tap = e.id !== me?.id && out.some((o) => o.id === e.id), now = race.legs[e.splits.length] ?? 'Racing';
    return h('li', { className: e.id === me?.id ? 'me' : '' },
      h('b', { className: `rank r${e.place ?? 0}` }, e.place ?? '–'), bib(e.bib), h('span', {}, e.name, e.squad && h('small', {}, e.squad), tap && h('small', {}, now), pace(race, e.ms) && h('small', {}, pace(race, e.ms)), gpsBadge(e)),
      tap ? [h('button', { className: 'tap mini', 'aria-label': `${e.name} finished`, onclick: finishTap(e, false) }, 'Finished'), dropOut(e)]
        : h('time', {}, e.ms != null ? clock(e.ms, true) : e.dnf ? 'Did not finish' : now),
      race.host && (e.ms != null || e.dnf) && h('button', { className: 'round', 'aria-label': `Undo ${e.name}`, onclick: ask(`Clear ${e.name}’s result${race.status === 'done' ? ' and reopen the race' : ''}?`, () => act('undo', { id: e.id }), 'Clear result') }, icon('rotate-ccw')));
  }));

  function splitTable(me) {
    const legTimes = (e) => race.legs.map((_, i) => {
      const end = e.splits[i] ?? (i === race.legs.length - 1 && e.splits.length === i ? e.ms : null);
      return end == null ? null : end - (i ? e.splits[i - 1] : 0);
    });
    const mine = legTimes(me), all = race.entries.map(legTimes);
    const several = all.filter((t) => t.some((x) => x != null)).length > 1;
    return h('section', {}, h('h2', {}, 'Your splits'), several && h('p', { className: 'fine' }, 'A full yellow bar means you were the fastest. The shorter the bar, the more time there is to win back.'), h('ol', { className: 'splits' }, race.legs.map((l, i) => {
      const best = Math.min(...all.map((t) => t[i] ?? Infinity)), first = mine[i] != null && mine[i] === best;
      return h('li', { className: several && first ? 'best' : '' }, h('span', {}, l), h('b', {}, mine[i] == null ? '–' : clock(mine[i])),
        several && mine[i] != null && [h('div', {}, h('i', { style: `width:${Math.max(4, (100 * best) / Math.max(1, mine[i]))}%` })), h('small', {}, first ? 'Fastest' : mine[i] - best < 1000 ? 'Under 1 sec behind' : `${clock(mine[i] - best)} behind`)]);
    })));
  }

  // Shown once per phone, the first time it sees the final result.
  function celebrate(list, me) {
    const w = list[0];
    if (w?.ms == null || store.get(`cheered:${raceCode}`) === race.startAt) return;
    store.set(`cheered:${raceCode}`, race.startAt);
    const won = me?.place === 1;
    closeSheets();
    moment({
      image: 'win', top: race.name, title: won && !list[1] ? 'You did it!' : won ? (team() ? 'Your team won!' : 'You won!') : `${w.name} wins!`,
      detail: won ? (list[1]?.ms != null ? `${clock(list[1].ms - w.ms, true)} ahead of ${list[1].name}` : null) : me?.ms != null ? `You came ${ordinal(me.place)} in ${clock(me.ms, true)}` : null,
      extra: won && h('button', { className: 'primary', onclick: busy(() => shareCard(race, list, me)) }, icon('share'), list[1] ? 'Share my win' : 'Share my time'),
    }, h('div', { className: 'winner' }, bib(w.bib, w.name), h('strong', {}, clock(w.ms, true))));
  }

  function results() {
    const list = ranked(race.entries), me = list.find((e) => e.id === saved().entry?.id), winner = list[0], done = list.filter((e) => e.ms != null);
    const rematch = () => { leave(); createPage({ ...race, hostKey: saved().hostKey }); scrollTo(0, 0); };
    setTimeout(() => { if (live() && race.status === 'done') celebrate(list, me); });
    return [
      hero(me?.place === 1 ? 'win' : 'finish', { title: winner?.ms == null ? 'That’s a wrap.' : me?.place === 1 ? (list[1] ? 'You won.' : 'You did it.') : `${winner.name} takes it.`, sub: race.name, top: 'Results' }),
      stats(me?.ms != null
        ? [['Your time', clock(me.ms, true)], ['Your place', `${ordinal(me.place)} of ${list.length}`], pace(race, me.ms) ? ['Your pace', pace(race, me.ms)] : me.place === 1 ? (done[1] ? ['Won by', clock(done[1].ms - me.ms, true)] : ['Finished', new Date(race.startAt).toLocaleDateString([], { month: 'short', day: 'numeric' })]) : ['Behind first', `+${clock(me.ms - winner.ms, true)}`]]
        : [['Winning time', winner?.ms != null ? clock(winner.ms, true) : '–'], ['Finished', `${done.length} of ${list.length}`], ['Date', new Date(race.startAt).toLocaleDateString([], { month: 'short', day: 'numeric' })]]),
      squadTable(),
      h('section', {}, h('h2', {}, 'Leaderboard'), board(list, me), list.some((e) => e.gps != null) && h('p', { className: 'fine' }, 'Times come from tapping “I’ve finished”. GPS is measured by each racer’s own phone and can be a little short. If something looks wrong, the host can clear a result.')),
      me?.splits.length > 0 && splitTable(me),
      h('div', { className: 'rows' }, me?.ms != null && action('user', 'See all my races', () => go('/me'), 'Your times are saved to your account'), race.host && action('settings-2', 'Host settings', hostTools, 'Host link, changes and delete'), !race.host && action('plus', 'Host your own race', () => go('/new'))),
      h('div', { className: 'dock' }, h('div', {},
        h('button', { className: race.next || race.host ? '' : 'primary', onclick: busy(() => shareCard(race, list, me)) }, icon('share'), 'Share results'),
        race.next ? h('button', { className: 'primary', onclick: () => go(`/r/${race.next}`) }, 'See the rematch') : race.host && h('button', { className: 'primary', onclick: rematch }, 'Rematch'))),
    ];
  }
  function leave() { session++; trip.stop(); clearTimeout(timer); document.getElementById('count')?.remove(); document.body.classList.remove('racing', 'offline'); document.removeEventListener('visibilitychange', wake); }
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
  img.src = pic(me?.place === 1 ? 'win' : 'finish');
  await img.decode();
  const Y = '#ffd21f', W = '#fff', mine = list.find((e) => e.id === me?.id), star = mine?.ms != null ? mine : list[0];
  x.fillStyle = '#0c0e0d'; x.fillRect(0, 0, 1080, 1350);
  const s = 1080 / img.width;
  x.drawImage(img, 0, -90, 1080, img.height * s);
  const g = x.createLinearGradient(0, 120, 0, 760);
  g.addColorStop(0, 'rgba(12,14,13,.25)'); g.addColorStop(0.55, 'rgba(12,14,13,.72)'); g.addColorStop(1, '#0c0e0d');
  x.fillStyle = g; x.fillRect(0, 0, 1080, 760); x.fillStyle = '#0c0e0d'; x.fillRect(0, 759, 1080, 600);
  if (star) {
    x.save(); x.translate(850, 235); x.rotate(0.09);
    x.fillStyle = W; x.beginPath(); x.roundRect(-150, -120, 300, 240, 18); x.fill();
    x.fillStyle = Y; x.beginPath(); x.roundRect(-150, -120, 300, 52, [18, 18, 0, 0]); x.fill();
    x.fillStyle = '#14160f'; x.textAlign = 'center'; face(170); x.fillText(star.bib, 0, 75);
    x.fillStyle = '#0c0e0d'; for (const [a, b] of [[-128, -96], [128, -96], [-128, 98], [128, 98]]) { x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); }
    x.restore();
  }
  x.fillStyle = W; face(64); x.fillText(fit(race.name, 960), 60, 420);
  if (star?.ms != null) { x.fillStyle = Y; let size = 280; do { face(size); size -= 10; } while (x.measureText(clock(star.ms, true)).width > 960); x.fillText(clock(star.ms, true), 52, 660); }
  x.fillStyle = W; face(46, 600);
  x.fillText(fit([pace(race, star?.ms), star?.place && `${star.name}, ${ordinal(star.place)} of ${list.length}`, new Date(race.startAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })].filter(Boolean).join('  ·  '), 960), 60, 735);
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
        row('Boards still busy in week two', pct(s.boardsActiveInWeekTwo, s.boardsTwoWeeksOld), `${s.boardsActiveInWeekTwo} of ${s.boardsTwoWeeksOld} boards at least two weeks old. Busy means 3 or more people posted a score on days 8 to 14. ${s.boardsCreated} boards created in total.`),
        row('Streak groups still going in week two', pct(s.streakGroupsAlive, s.streakGroupsTwoWeeksOld), `${s.streakGroupsAlive} of ${s.streakGroupsTwoWeeksOld} groups at least two weeks old. ${s.streakPeopleReminded} of ${s.streakPeople} people have reminders on.`),
        row('Invites with 5 or more going', pct(s.eventsWithFiveGoing, s.eventsCreated), `${s.eventsWithFiveGoing} of ${s.eventsCreated} invites.`),
        row('Accounts', String(s.profiles), `${s.emailsConfirmed} confirmed their email. ${s.emailsAgreed} agreed to emails. ${s.publicRaces} public races and ${s.publicClubs} public clubs.`),
        row('Run clubs still running after a month', pct(s.clubsAlive, s.clubsMonthOld), `${s.clubsAlive} of ${s.clubsMonthOld} clubs at least four weeks old. ${s.clubsCreated} started in total.`));
      const list = h('div', { className: 'stack' }), admin = { 'x-admin-key': input.value };
      const draw = ({ listings }) => list.replaceChildren(h('h2', {}, 'Public listings'), ...listings.map((l) => h('section', { className: 'panel' }, h('a', { href: `/${l.kind === 'club' ? 'c' : 'e'}/${l.code}` }, l.name), h('p', {}, `${l.city}${l.blocked ? ' · Hidden' : ''} · ${plural(l.reports.length, 'report')}`), l.reports.map((r) => h('p', { className: 'fine' }, r.reason)), h('button', { onclick: busy(async () => draw(await api('/admin/block', { headers: admin, body: { kind: l.kind, code: l.code, on: !l.blocked } }))) }, l.blocked ? 'Put it back' : 'Hide it'))));
      draw(await api('/admin/list', { headers: admin }));
      out.prepend(await deskPanel(admin));
      out.append(list, h('button', { onclick: busy(async () => { const res = await fetch('/api/admin/emails', { headers: admin }), url = URL.createObjectURL(await res.blob()), a = h('a', { href: url, download: 'rematch-emails.csv' }); if (!res.ok) throw new Error('That didn’t download.'); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }) }, 'Download the email list'));
    }) }, field('Admin key', input), h('button', { className: 'primary' }, 'Show')), out);
}

function route() {
  if (route.ran) document.getElementById('notice')?.remove(); // said once is enough
  route.ran = true;
  closeSheets();
  racePage.leave?.();
  boardPage.leave?.();
  streakPage.leave?.();
  eventPage.leave?.();
  clubPage.leave?.();
  planPage.leave?.();
  createClubPage.leave?.();
  scrollTo(0, 0);
  document.title = 'Rematch';
  const m = location.pathname.match(/^\/r\/([a-z0-9]{8})$/);
  const b = location.pathname.match(/^\/b\/([a-z0-9]{8})(\/tv)?$/);
  const s = location.pathname.match(/^\/s\/([a-z0-9]{8})$/);
  const x = location.pathname.match(/^\/([ec])\/([a-z0-9]{8})$/);
  if (m) racePage(m[1]);
  else if (x) (x[1] === 'e' ? eventPage : clubPage)(x[2], missing);
  else if (location.pathname === '/plan') planPage();
  else if (location.pathname === '/club') createClubPage();
  else if (s) streakPage(s[1], missing);
  else if (location.pathname === '/streak') createStreakPage();
  else if (b) boardPage(b[1], !!b[2], missing);
  else if (location.pathname === '/challenge') createBoardPage();
  else if (location.pathname === '/stats') statsPage();
  else if (location.pathname === '/me') mePage();
  else if (location.pathname === '/find') findPage();
  else if (location.pathname === '/contact') contactPage();
  else if (location.pathname === '/new') createPage();
  else if (location.pathname === '/') homePage();
  else missing('Check the link, or start a new race.');
}
addEventListener('popstate', route);
route();
// What the app keeps on a phone, said once.
if (!store.get('notice')) store.set('notice', Date.now()), document.body.prepend(h('aside', { id: 'notice', 'aria-label': 'Cookies' }, h('p', {}, 'Rematch saves your sign-in and races on this phone so it works. No ads and no tracking. ', h('a', { href: '/privacy' }, 'Details')), h('button', { onclick: (e) => { store.set('notice', Date.now()); e.target.closest('aside').remove(); } }, 'OK')));
sync(true).then(() => { if (signedIn() && location.pathname === '/') route(); });
