import {
  action, api, app, ask, avatar, busy, claimHost, clock, closeSheets, copy, device, field, forget, go, h, hero, icon, moment, ordinal, photo, qr,
  remember, scene, shareLink, sheet, stats, store, swap, tabs, toast,
} from './ui.js';
import { account } from './profile.js';

const KINDS = { time: 'Fastest time', reps: 'Most reps', metres: 'Furthest distance (m)' };
export const show = (kind, v) => (kind === 'time' ? clock(v * 1000) : kind === 'metres' ? `${v.toLocaleString()} m` : `${v.toLocaleString()} reps`);
const dayName = (day) => new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

export function createBoardPage() {
  const name = h('input', { required: true, maxLength: 60, placeholder: 'Southside Gym', autocomplete: 'organization' });
  let kit = 'gym';
  const acc = account();
  swap([
    hero('crew', { title: 'A new challenge on the wall every day.', sub: 'For gyms, run clubs, offices or a group chat. Members scan a code, do the challenge and post their score.' }),
    h('form', { className: 'stack', onsubmit: busy(async () => {
      await acc.ready();
      const res = await api('/boards', { body: { name: name.value, kit, device, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      store.set(`board:${res.code}`, { hostKey: res.hostKey });
      go(`/b/${res.code}`);
    }) },
    field('Gym or group name', name), ...acc.els,
    h('fieldset', { className: 'pills two' }, h('legend', {}, 'What do you have?'),
      [['gym', 'Full gym'], ['none', 'No equipment']].map(([k, label]) => h('label', {},
        h('input', { type: 'radio', name: 'kit', value: k, checked: k === kit, onchange: () => { kit = k; } }), h('span', {}, label)))),
    h('p', {}, 'We pick a challenge each day so you don’t have to. You can swap in your own whenever you like.'),
    h('button', { className: 'primary' }, 'Create the board'),
    h('p', { className: 'fine' }, 'Challenges are general ideas, not personal coaching. Coaches should check each one suits their members.')),
    tabs('challenge'),
  ], false);
}

export function boardPage(code, tv, missing) {
  const key = `board:${code}`, link = `${location.origin}/b/${code}`;
  let board, seen = '', timer, live = true;
  claimHost(key);
  const saved = () => store.get(key) || {};
  const accept = (next, keep = true) => {
    const sameDay = !board || board.today.day === next.today.day;
    board = next;
    const sig = JSON.stringify(next);
    if (sig === seen && keep) return;
    seen = sig;
    if (!tv) remember(`/b/${code}`, { ...next, host: false, members: undefined, tomorrow: undefined });
    document.title = board.name;
    swap(tv ? screen() : page(), keep && sameDay);
  };
  async function act(action, body = {}) {
    const res = await api(`/boards/${code}/${action}`, { body, hostKey: saved().hostKey });
    if (res.made?.key) store.set(key, { ...saved(), member: res.made });
    if (live && res.board) accept(res.board, false);
  }
  async function poll() {
    clearTimeout(timer);
    try {
      const next = await api(`/boards/${code}`, { hostKey: saved().hostKey });
      if (!live) return;
      accept(next);
    } catch (e) {
      if (!live) return;
      if (e.status === 404) { forget(`/b/${code}`); return missing(e.message); }
      if (!board) app.replaceChildren(h('p', { className: 'empty' }, e.message, ' Retrying…'));
    }
    clearTimeout(timer);
    timer = setTimeout(poll, document.hidden ? 60_000 : 10_000);
  }
  const wake = () => { if (!document.hidden) poll(); };
  document.addEventListener('visibilitychange', wake);
  document.body.classList.toggle('tv', tv);
  boardPage.leave = () => {
    live = false;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
    document.body.classList.remove('tv');
    boardPage.leave = null;
  };

  // Score inputs: minutes and seconds for a time, one number for anything else.
  function scoreInputs({ kind, day }) {
    const num = (label, max, required = true) => h('input', { type: 'number', inputMode: 'numeric', min: 0, max, required, 'aria-label': label, placeholder: label });
    const min = num('min', 239, false), sec = num('sec', 59), n = num(kind === 'metres' ? 'metres' : 'reps', 50_000);
    const scaled = h('input', { type: 'checkbox' });
    return {
      read: () => ({ value: kind === 'time' ? Number(min.value) * 60 + Number(sec.value) : Number(n.value), scaled: scaled.checked, day }),
      el: [h('div', { className: 'score' }, kind === 'time' ? [min, h('b', {}, ':'), sec] : n),
        h('label', { className: 'check' }, scaled, h('span', {}, 'Scaled', h('small', {}, 'Lighter, shorter or easier. Gets its own ranking.')))],
    };
  }

  function postSheet() {
    const me = saved().member, { today } = board, input = scoreInputs(today);
    const name = h('input', { required: true, maxLength: 30, value: store.get('name') || '', autocomplete: 'nickname' }), acc = me ? { els: [], ready: async () => {} } : account(name);
    sheet(today.title, h('form', { className: 'stack', onsubmit: busy(async () => {
      await acc.ready();
      if (!me) store.set('name', name.value.trim());
      try { await act('score', me ? { ...me, ...input.read() } : { name: name.value, ...input.read() }); } catch (e) {
        // The coach removed or unlinked this person, so let them add their name again.
        if (me && (e.status === 403 || e.status === 404)) { store.set(key, { hostKey: saved().hostKey }); closeSheets(); accept(board, false); }
        throw e;
      }
      closeSheets();
      const { place, group } = standing(saved().member), best = group?.[0];
      if (place === 1 && group.length > 1) {
        moment({ image: 'win', top: board.name, title: 'You’re in first!', detail: `Best ${best.scaled ? 'scaled ' : ''}score of ${group.length} so far today. Can anyone beat it?`, button: 'See the leaderboard' },
          h('div', { className: 'winner' }, h('strong', {}, show(board.today.kind, best.value))));
      } else toast('Score posted.');
    }) }, ...input.el, !me && field('Your name', name, 'A first name or nickname is enough. Anyone with the link can see it.'), ...acc.els, h('button', { className: 'primary' }, 'Post my score')));
  }
  function otherSheet() {
    const name = h('input', { required: true, maxLength: 30, autocomplete: 'off' }), input = scoreInputs(board.today);
    sheet('Post a score for someone', h('form', { className: 'stack', onsubmit: busy(async () => { await act('score', { forOther: true, name: name.value, ...input.read() }); closeSheets(); toast('Score posted.'); }) },
      field('Their name', name), ...input.el, h('button', { className: 'primary' }, 'Post their score')));
  }
  function daySheet(label, c) {
    const title = h('input', { required: true, maxLength: 60, value: c.title }), details = h('textarea', { required: true, maxLength: 300, rows: 4, value: c.details });
    const kind = h('select', {}, Object.entries(KINDS).map(([k, l]) => h('option', { value: k, selected: k === c.kind }, l)));
    sheet(label, h('form', { className: 'stack', onsubmit: busy(async () => { await act('setday', { day: c.day, title: title.value, details: details.value, kind: kind.value }); closeSheets(); toast('Challenge saved.'); }) },
      field('Challenge', title), field('What to do', details), field('Who wins', kind), h('button', { className: 'primary' }, 'Save')));
  }
  const memberSheet = () => sheet('Members', h('ul', { className: 'rows' }, board.members.map((m) => h('li', {}, avatar(m.name), h('span', {}, m.name),
    !!m.phone && h('button', { className: 'round', 'aria-label': `Unlink ${m.name}’s phone`, onclick: ask(`Unlink ${m.name}’s phone? They can then use the same name on a new one.`, () => act('unlink', { id: m.id }), 'Unlink') }, icon('rotate-ccw')),
    h('button', { className: 'round', 'aria-label': `Remove ${m.name}`, onclick: ask(`Remove ${m.name} and all their scores?`, () => act('remove', { id: m.id }), 'Remove') }, icon('x'))))),
  h('p', { className: 'fine' }, 'The arrow unlinks a lost or old phone.'));
  const settingsSheet = () => sheet('Board settings',
    h('button', { onclick: busy(() => copy(`${link}#host=${saved().hostKey}`, 'Coach link copied. Keep it private.')) }, 'Copy my coach link'),
    h('p', { className: 'fine' }, 'Use it to run this board from another device. Save it somewhere safe: without it, clearing this browser means losing control of the board.'),
    h('button', { className: 'danger', onclick: ask('Delete this board and every score? You can’t undo this.', async () => { await act('delete'); store.del(key); forget(`/b/${code}`); go('/'); }, 'Delete') }, 'Delete this board'));
  const qrSheet = () => sheet('Scan to post a score', qr(link, 'QR code for this board'), h('p', {}, 'Print this and put it on the wall. It stays the same every day.'),
    h('button', { onclick: shareLink(board.name, `Today’s challenge: ${board.today.title}`, link) }, icon('share'), 'Share the link'));

  const picture = () => scene(board.today.title, null) || scene(board.today.details, 'crew');
  // Full and scaled scores are ranked separately, so a time never sits under a slower one.
  function standing(me) {
    const mine = board.scores.find((s) => s.id === me?.id), group = mine && board.scores.filter((s) => s.scaled === mine.scaled);
    return { mine, group, place: mine && group.indexOf(mine) + 1 };
  }
  const ranks = (list, me) => h('ol', { className: 'rows' }, list.map((s, i) => h('li', { className: s.id === me?.id ? 'me' : '' },
    h('b', { className: `rank r${i + 1}` }, i + 1), avatar(s.name), h('span', {}, s.name), h('time', {}, show(board.today.kind, s.value)),
    !tv && (board.host || s.id === me?.id) && h('button', { className: 'round', 'aria-label': `Remove ${s.name}’s score`,
      onclick: ask(`Remove ${s.name}’s score?`, () => act('unscore', { id: s.id, key: me?.key, day: board.today.day }), 'Remove') }, icon('x')))));
  function leaderboards(me, top = Infinity, topScaled = Infinity) {
    const full = board.scores.filter((s) => !s.scaled), scaled = board.scores.filter((s) => s.scaled);
    if (!scaled.length) return [ranks(full.slice(0, tv ? 10 : Infinity), me)];
    return [full.length > 0 && h('h3', {}, 'Full challenge'), full.length > 0 && ranks(full.slice(0, top), me), h('h3', {}, 'Scaled'), ranks(scaled.slice(0, topScaled), me)];
  }

  const days = () => [...'MTWTFSS'].map((letter, i) => ({ letter, day: new Date(Date.parse(board.monday) + i * 86_400_000).toISOString().slice(0, 10) }));

  function page() {
    const me = saved().member, { today, scores, week, yesterday } = board, { mine, group, place } = standing(me);
    const done = week.find((w) => w.id === me?.id)?.dates || [];
    return [
      hero(picture(), { top: board.name, title: today.title, sub: today.details }, h('p', { className: 'chip' }, dayName(today.day))),
      stats([['Your place', mine ? `${ordinal(place)} of ${group.length}` : '–'], ['Best today', scores.length ? show(today.kind, scores[0].value) : '–'], ['Who wins', KINDS[today.kind].replace(' distance (m)', '')]]),
      h('button', { className: 'primary', onclick: postSheet }, mine ? 'Update my score' : 'Post my score'),
      me && h('section', {}, h('h2', {}, 'Your week'), h('ol', { className: 'week' }, days().map((d) => h('li', { className: `${done.includes(d.day) ? 'did' : ''}${d.day === today.day ? ' today' : ''}`, 'aria-label': `${dayName(d.day)}: ${done.includes(d.day) ? 'done' : 'not done'}` },
        h('span', {}, d.letter), h('i', {}, done.includes(d.day) ? icon('check') : d.day.slice(8).replace(/^0/, '')))))),
      h('section', {}, h('h2', {}, 'Today’s leaderboard'), scores.length ? leaderboards(me) : h('p', { className: 'panel' }, 'No scores yet. Go first.'),
        yesterday && h('p', { className: 'fine' }, `Yesterday’s best: ${yesterday.name}, ${show(yesterday.kind, yesterday.value)} in ${yesterday.title}.`)),
      week.length > 0 && h('section', {}, h('h2', {}, 'Showed up this week'), h('ol', { className: 'rows' }, week.slice(0, 20).map((w) =>
        h('li', { className: w.id === me?.id ? 'me' : '' }, avatar(w.name), h('span', {}, w.name), h('div', { className: 'dots', 'aria-hidden': 'true' }, days().map((d) => h('i', { className: w.dates.includes(d.day) ? 'on' : '' }))),
          h('time', {}, `${w.days} ${w.days === 1 ? 'day' : 'days'}`))))),
      board.host && h('section', {}, h('h2', {}, 'Coach tools'), h('div', { className: 'rows' },
        action('qr-code', 'QR code for the wall', qrSheet),
        action('tv', 'Open the TV screen', () => go(`/b/${code}/tv`)),
        action('pencil', 'Change today', () => daySheet('Change today', board.today), board.today.title),
        action('calendar', 'Change tomorrow', () => daySheet('Change tomorrow', board.tomorrow), board.tomorrow.title),
        action('plus', 'Post a score for someone', otherSheet),
        board.members.length > 0 && action('users', 'Members', memberSheet, `${board.members.length} on this board`),
        action('settings-2', 'Board settings', settingsSheet))),
      !board.host && h('div', { className: 'rows' }, action('share', 'Invite a friend', qrSheet), action('plus', 'Start a board for your gym', () => go('/challenge'))),
      tabs('challenge'),
    ];
  }

  function screen() {
    const { today, scores } = board;
    return [
      h('section', { className: 'tvleft' }, photo(picture()), h('p', { className: 'mark' }, board.name), h('h1', {}, today.title), h('p', { className: 'tvdetails' }, today.details),
        h('div', { className: 'scan' }, qr(link, 'QR code for this board'), h('p', {}, 'Scan to post your score'))),
      h('section', { className: 'tvright' }, h('h2', {}, 'Today’s leaderboard'), scores.length ? leaderboards(null, 6, 2) : h('p', { className: 'tvdetails' }, 'No scores yet. Go first.')),
    ];
  }

  app.replaceChildren(h('p', { className: 'empty' }, 'Loading the board…'));
  poll();
}
