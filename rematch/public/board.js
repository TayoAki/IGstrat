import { api, app, ask, busy, claimHost, clock, copy, device, field, go, h, homeLink, qr, shareLink, store, swap, tabs, toast } from './ui.js';

const KINDS = { time: 'Fastest time', reps: 'Most reps', metres: 'Furthest distance (m)' };
const show = (kind, v) => (kind === 'time' ? clock(v * 1000) : kind === 'metres' ? `${v.toLocaleString()} m` : `${v.toLocaleString()} reps`);
const dayName = (day) => new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

export function createBoardPage() {
  const name = h('input', { required: true, maxLength: 60, placeholder: 'Southside Gym', autocomplete: 'organization' });
  let kit = 'gym';
  app.replaceChildren(
    h('header', { className: 'hero' }, homeLink(), h('h1', {}, 'A new challenge on the wall every day.'),
      h('p', {}, 'For gyms, run clubs, offices or a group chat. Members scan a code, do the challenge and post their score.')),
    tabs('/challenge'),
    h('form', { className: 'stack', onsubmit: busy(async () => {
      const res = await api('/boards', { body: { name: name.value, kit, device, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      store.set(`board:${res.code}`, { hostKey: res.hostKey });
      go(`/b/${res.code}`);
    }) },
    field('Gym or group name', name),
    h('fieldset', { className: 'types' }, h('legend', {}, 'What do you have?'),
      [['gym', 'Full gym'], ['none', 'No equipment']].map(([k, label]) => h('label', {},
        h('input', { type: 'radio', name: 'kit', value: k, checked: k === kit, onchange: () => { kit = k; } }), h('span', {}, label)))),
    h('p', {}, 'We pick a challenge each day so you don’t have to. You can swap in your own whenever you like.'),
    h('button', { className: 'primary' }, 'Create the board'),
    h('p', { className: 'fine' }, 'Challenges are general ideas, not personal coaching. Coaches should check each one suits their members.')),
  );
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
      if (e.status === 404) return missing(e.message);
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
  function scoreInputs(kind, id) {
    const num = (label, max, k) => h('input', { type: 'number', inputMode: 'numeric', min: 0, max, required: k !== 'min', 'aria-label': label, placeholder: label, 'data-keep': `${id}-${k}` });
    const min = num('min', 239, 'min'), sec = num('sec', 59, 'sec'), n = num(kind === 'metres' ? 'metres' : 'reps', 50_000, 'n');
    const scaled = h('input', { type: 'checkbox', 'data-keep': `${id}-scaled` });
    return {
      read: () => ({ value: kind === 'time' ? Number(min.value) * 60 + Number(sec.value) : Number(n.value), scaled: scaled.checked, day: board.today.day }),
      el: [h('div', { className: 'score' }, kind === 'time' ? [min, h('b', {}, ':'), sec] : n),
        h('label', { className: 'check' }, scaled, h('span', {}, 'Scaled (lighter, shorter or easier)'))],
    };
  }

  const ranks = (scores, me, limit = Infinity) => h('ol', { className: 'board' }, scores.slice(0, limit).map((s, i) => h('li', { className: s.id === me?.id ? 'me' : '' },
    h('b', {}, i + 1), h('span', {}, s.name, s.scaled && h('small', {}, ' Scaled')), h('time', {}, show(board.today.kind, s.value)),
    !tv && (board.host || s.id === me?.id) && h('button', { className: 'quiet', 'aria-label': `Remove ${s.name}’s score`,
      onclick: ask(`Remove ${s.name}’s score?`, () => act('unscore', { id: s.id, key: me?.key, day: board.today.day })) }, 'Remove'))));

  function page() {
    const me = saved().member, { today, scores, week, yesterday } = board, mine = scores.find((s) => s.id === me?.id);
    const name = h('input', { required: true, maxLength: 30, value: store.get('name') || '', autocomplete: 'nickname', 'data-keep': 'name' });
    const input = scoreInputs(today.kind, 'me');
    const post = h('form', { className: 'stack', onsubmit: busy(async () => {
      if (!me) store.set('name', name.value.trim());
      try { await act('score', me ? { ...me, ...input.read() } : { name: name.value, ...input.read() }); } catch (e) {
        // The coach removed or unlinked this person, so let them add their name again.
        if (me && (e.status === 403 || e.status === 404)) { store.set(key, { hostKey: saved().hostKey }); accept(board, false); }
        throw e;
      }
      toast('Score posted.');
    }) }, !me && field('Your name', name, 'A first name or nickname is enough. Anyone with the link can see it.'),
    ...input.el, h('button', { className: 'primary' }, mine ? 'Update my score' : 'Post my score'));
    return [
      h('header', { className: 'hero' }, h('p', { className: 'mark' }, board.name), h('p', { className: 'when' }, dayName(today.day)),
        h('h1', {}, today.title), h('p', {}, today.details), h('p', { className: 'goal' }, KINDS[today.kind].replace(' (m)', ''), ' wins')),
      mine
        ? h('section', { className: 'panel' }, h('h2', {}, `You’re ${scores.indexOf(mine) + 1} of ${scores.length} today.`),
          h('details', { className: 'tools', 'data-keep': 'fix' }, h('summary', {}, 'Change my score'), post))
        : h('section', { className: 'panel' }, h('h2', {}, 'Done it? Post your score'), post),
      h('section', {}, h('h2', {}, 'Today'), scores.length ? ranks(scores, me) : h('p', {}, 'No scores yet. Go first.')),
      yesterday && h('p', {}, `Yesterday’s best: ${yesterday.name}, ${show(yesterday.kind, yesterday.value)} in ${yesterday.title}.`),
      week.length > 0 && h('section', {}, h('h2', {}, 'Showed up this week'), h('ol', { className: 'board' }, week.slice(0, 20).map((w) =>
        h('li', { className: w.id === me?.id ? 'me' : '' }, h('span', {}, w.name), h('time', {}, `${w.days} ${w.days === 1 ? 'day' : 'days'}`))))),
      h('button', { onclick: shareLink(board.name, `Today’s challenge: ${today.title}`, link) }, 'Share this board'),
      board.host && coach(),
      !board.host && h('button', { onclick: () => go('/challenge') }, 'Start a board for your gym'),
    ];
  }

  function dayForm(label, c, id) {
    const title = h('input', { required: true, maxLength: 60, value: c.title, 'data-keep': `${id}-title` });
    const details = h('textarea', { required: true, maxLength: 300, rows: 3, value: c.details, 'data-keep': `${id}-details` });
    const kind = h('select', { 'data-keep': `${id}-kind` }, Object.entries(KINDS).map(([k, l]) => h('option', { value: k, selected: k === c.kind }, l)));
    return h('details', { className: 'tools', 'data-keep': `${id}-day` }, h('summary', {}, `${label}: ${c.title}`),
      h('form', { className: 'stack', onsubmit: busy(async () => { await act('setday', { day: c.day, title: title.value, details: details.value, kind: kind.value }); toast('Challenge saved.'); }) },
        field('Challenge', title), field('What to do', details), field('Who wins', kind), h('button', { className: 'primary' }, 'Save')));
  }

  function coach() {
    const name = h('input', { required: true, maxLength: 30, autocomplete: 'off', 'data-keep': 'other-name' });
    const input = scoreInputs(board.today.kind, 'other');
    return h('section', { className: 'panel' }, h('h2', {}, 'Coach tools'),
      h('details', { className: 'tools', 'data-keep': 'qr' }, h('summary', {}, 'QR code and TV screen'),
        qr(link, 'QR code for this board'), h('p', {}, 'Print this and put it on the wall. It stays the same every day.'),
        h('button', { onclick: () => go(`/b/${code}/tv`) }, 'Open the TV screen')),
      dayForm('Change today', board.today, 'today'), dayForm('Change tomorrow', board.tomorrow, 'tomorrow'),
      h('details', { className: 'tools', 'data-keep': 'other' }, h('summary', {}, 'Post a score for someone'),
        h('form', { className: 'stack', onsubmit: busy(async () => { await act('score', { forOther: true, name: name.value, ...input.read() }); toast('Score posted.'); }) },
          field('Their name', name), ...input.el, h('button', {}, 'Post their score'))),
      board.members.length > 0 && h('details', { className: 'tools', 'data-keep': 'members' }, h('summary', {}, `Members (${board.members.length})`),
        h('ul', { className: 'bibs' }, board.members.map((m) => h('li', {}, h('span', {}, m.name),
          !!m.phone && h('button', { className: 'quiet', 'aria-label': `Unlink ${m.name}’s phone`, onclick: ask(`Unlink ${m.name}’s phone? They can then use the same name on a new one.`, () => act('unlink', { id: m.id })) }, 'New phone'),
          h('button', { className: 'quiet', 'aria-label': `Remove ${m.name}`, onclick: ask(`Remove ${m.name} and all their scores?`, () => act('remove', { id: m.id })) }, 'Remove'))))),
      h('details', { className: 'tools', 'data-keep': 'settings' }, h('summary', {}, 'Settings'),
        h('button', { onclick: busy(() => copy(`${link}#host=${saved().hostKey}`, 'Coach link copied. Keep it private.')) }, 'Copy my coach link'),
        h('p', { className: 'fine' }, 'Use it to run this board from another device. Save it somewhere safe: without it, clearing this browser means losing control of the board.'),
        h('button', { className: 'danger', onclick: ask('Delete this board and every score? You can’t undo this.', async () => { await act('delete'); store.del(key); go('/challenge'); }) }, 'Delete this board')));
  }

  function screen() {
    const { today, scores } = board;
    return [
      h('section', { className: 'tvleft' }, h('p', { className: 'mark' }, board.name), h('h1', {}, today.title), h('p', { className: 'tvdetails' }, today.details),
        h('div', { className: 'scan' }, qr(link, 'QR code for this board'), h('p', {}, 'Scan to post your score'))),
      h('section', { className: 'tvright' }, h('h2', {}, `Today, ${scores.length} in`), scores.length ? ranks(scores, null, 10) : h('p', { className: 'tvdetails' }, 'No scores yet. Go first.')),
    ];
  }

  app.replaceChildren(h('p', { className: 'empty' }, 'Loading the board…'));
  poll();
}
