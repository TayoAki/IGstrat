import { SIZES } from './checklist.js';
import { COURSES, coursesFor } from './courses.js';
import { RACES, isRace } from './races.js';
import { account, face } from './profile.js';
import { download, hostWaiver, waiverPanel } from './waiver.js';
import { publishSheet, reportSheet } from './find.js';
import { chosen, coverPicker, lines, livePage, nameField, openOnInvalid, paint, plural, tonePicker, tz } from './live.js';
import {
  action, api, ask, avatar, busy, closeSheets, copy, countdown, device, field, go, h, hero, icon, link as to, moment, ordinal, qr, sameName, shareLink, sheet, squadFields, store, swap, tabs, toast, when, whenField,
} from './ui.js';

const GAMES = [
  ['Sack race', 'One hop at a time, there and back. Pass the sack on.'], ['Tug of war', 'Best of three pulls.'], ['Three-legged race', 'Pairs, tied at the ankle.'],
  ['Egg and spoon', 'Drop it and go back to the start.'], ['Water balloon toss', 'Step back after each catch. Last dry pair wins.'], ['Relay race', 'Four runners a team.'],
];
const TYPES = {
  ...Object.fromEntries(Object.entries(RACES).map(([k, r]) => [k, { ...r, cover: k }])),
  field: { label: 'Field day', name: 'Field day', cover: 'field', details: 'Teams, silly games and snacks. Wear shoes you can run in.' },
  other: { label: 'Anything', name: 'Hangout', cover: 'picnic', details: '' },
};
const ORDER = ['run', 'xc', 'trail', 'track', 'walk', 'field', 'mud', 'tri', 'fitness', 'relay', 'other'];
const groupAsk = (kind) => (kind === 'xc' ? 'Which team?' : 'How are you doing it?');
const ANSWERS = { yes: ['🎉', 'Going'], maybe: ['🤔', 'Maybe'], no: ['😢', 'Can’t go'] };
const writeGames = (list) => list.map(([n, how]) => (how ? `${n}: ${how}` : n)).join('\n');
const readGames = (area) => lines(area).map((l) => { const i = l.indexOf(':'); return i < 0 ? { name: l } : { name: l.slice(0, i).trim(), how: l.slice(i + 1).trim() }; });

// The fields that can also change after the invite is out.
function planFields(e, onCover) {
  const name = h('input', { required: true, maxLength: 60, value: e.name, autocomplete: 'off' }), starts = whenField(e.starts, { required: true, name });
  const place = h('input', { maxLength: 120, value: e.place, placeholder: 'Riverside Park, main gate', autocomplete: 'off' }), details = h('textarea', { maxLength: 600, rows: 3, value: e.details });
  const cap = h('input', { type: 'number', inputMode: 'numeric', min: 2, max: 200, value: e.cap ?? '', placeholder: 'No limit' }), hide = h('input', { type: 'checkbox', checked: !!e.hidden });
  const squads = squadFields(e.groups, e.score);
  return {
    name, details, sync: starts.sync, main: [field('What’s it called?', name), starts.el, field('Where', place), ...(e.kind === 'xc' && !e.race ? squads.els : [])],
    more: [field('Details', details), field('Most people who can come', cap), h('label', { className: 'check' }, hide, h('span', {}, 'Hide the address', h('small', {}, 'Only people who say Going or Maybe see it.'))), coverPicker(e.cover, onCover), tonePicker(e.tone)],
    read: (form) => ({ ...(e.kind === 'xc' && !e.race && squads.get()), name: name.value, starts: starts.get(), place: place.value, details: details.value, cap: cap.value === '' ? null : Number(cap.value), hide: hide.checked, cover: chosen(form, 'cover'), tone: chosen(form, 'tone') }),
  };
}

export function planPage() {
  const asked = new URLSearchParams(location.search).get('type'), sat = new Date();
  let type = Object.hasOwn(TYPES, asked) ? asked : 'run';
  sat.setDate(sat.getDate() + ((6 - sat.getDay() + 7) % 7 || 7));
  sat.setHours(10, 0, 0, 0);
  const top = h('div'), draw = () => top.replaceChildren(hero(chosen(form, 'cover') || TYPES[type].cover, { title: 'Get everyone there.', sub: 'Make the invite, send one link, see who’s in.' }));
  const f = planFields({ ...TYPES[type], starts: +sat, place: '', tone: 'bib' }, () => draw());
  const who = h('input', { required: true, maxLength: 30, value: store.get('name') || '', autocomplete: 'nickname' });
  const teams = h('select', {}, [2, 3, 4, 5, 6].map((n) => h('option', { value: n }, `${n} teams`)));
  const games = h('textarea', { rows: 8, value: writeGames(GAMES) }), length = h('select', {}), squads = squadFields();
  const fieldDay = h('div', { className: 'stack' }, field('Teams', teams, 'You shuffle people into teams on the day.')), gamesField = field('Games, one per line', games, 'Add how to play after a colon.'), course = field('The course', length), squadBox = h('div', { className: 'stack' }, ...squads.els);
  const pick = (k) => {
    for (const [input, prop] of [[f.name, 'name'], [f.details, 'details']]) if (sameName(input.value, TYPES[type][prop])) input.value = TYPES[k][prop];
    if (chosen(form, 'cover') === TYPES[type].cover) form.querySelector(`[name=cover][value=${TYPES[k].cover}]`).checked = true;
    type = k;
    f.sync();
    fieldDay.hidden = gamesField.hidden = k !== 'field';
    length.replaceChildren(...coursesFor(k).map(([id, c]) => h('option', { value: id }, c.label)));
    course.hidden = !length.options.length;
    squadBox.hidden = k !== 'xc';
    draw();
  };
  const acc = account(who), form = openOnInvalid(h('form', { className: 'stack', onsubmit: busy(async () => {
    await acc.ready();
    const res = await api('/events', { body: { ...f.read(form), kind: type, hostName: who.value, tz: tz(), teams: Number(teams.value), games: type === 'field' ? readGames(games) : [], legs: COURSES[length.value]?.legs ?? [], ...(type === 'xc' && squads.get()) } });
    store.set('name', who.value.trim());
    store.set(`event:${res.code}`, { hostKey: res.hostKey, me: res.me });
    go(`/e/${res.code}`);
  }) },
  h('fieldset', { className: 'pills' }, h('legend', { className: 'hide' }, 'What are you planning?'), ORDER.map((k) => [k, TYPES[k]]).map(([k, t]) => h('label', {}, h('input', { type: 'radio', name: 'kind', value: k, checked: k === type, onchange: () => pick(k) }), h('span', {}, t.label)))),
  ...f.main, nameField(who), ...acc.els, fieldDay, course, squadBox,
  h('details', { className: 'more' }, h('summary', {}, icon('settings-2'), h('span', {}, 'Make it yours', h('small', {}, 'Photo, color, details, games and limits'))), h('div', { className: 'stack' }, gamesField, ...f.more)),
  h('button', { className: 'primary' }, 'Make the invite'), h('p', { className: 'fine' }, 'Check your park’s rules before you invite a crowd. Everyone takes part at their own risk.')));
  pick(type);
  paint();
  planPage.leave = () => { paint(); planPage.leave = null; };
  swap([top, form, h('section', {}, h('h2', {}, 'Something that repeats?'), h('div', { className: 'rows' }, action('users', 'Start a run club', () => go('/club'), 'The same run every week'), action('flame', 'Start a group streak', () => go('/streak'), 'A daily list you all tick off'), action('trophy', 'Set up a challenge board', () => go('/challenge'), 'For gyms: one new challenge a day'))), tabs('plan')], false);
}

export function eventPage(code, missing) {
  const it = livePage({ owner: eventPage, letter: 'e', kind: 'event', code, missing, draw: page });
  const { act, link } = it, ev = () => it.data;
  const share = (e) => shareLink(ev().name, `You’re invited: ${ev().name}, ${when(ev().starts)}`, link)(e);
  const over = () => ev().starts < Date.now() - 12 * 3_600_000;

  // ---------- RSVP ----------
  const rsvp = (answer) => busy(async () => {
    const me = ev().me;
    if (!me) return nameSheet(answer);
    if (answer === 'yes' && ev().public && !me.sos && !ev().host) return riskSheet(me);
    await act('rsvp', { rsvp: answer, plus: me.plus, pace: me.pace });
  });
  // Public races ask for someone to call and a plain "I know the risks".
  function risk() {
    const sosName = h('input', { required: true, maxLength: 40, autocomplete: 'off' }), sosPhone = h('input', { type: 'tel', required: true, maxLength: 20, autocomplete: 'off' }), box = h('input', { type: 'checkbox', required: true });
    return { els: [field('Emergency contact', sosName, 'Only the host sees this.'), field('Their phone number', sosPhone), h('label', { className: 'check' }, box, h('span', {}, 'I know the risks', h('small', {}, 'Running and racing can cause injury or worse. I’m well enough to take part, I’ll follow the host’s instructions, and I’m joining by choice.')))], read: () => ({ sosName: sosName.value, sosPhone: sosPhone.value, risk: box.checked }) };
  }
  function riskSheet(me) {
    const r = risk();
    sheet('Before you join', h('form', { className: 'stack', onsubmit: busy(async () => { await act('rsvp', { rsvp: 'yes', plus: me.plus, pace: me.pace, ...r.read() }); closeSheets(); toast('You’re in. See you there!'); }) }, ...r.els, h('button', { className: 'primary' }, 'Count me in')));
  }
  function nameSheet(answer) {
    const input = h('input', { required: true, maxLength: 30, autocomplete: 'nickname', value: store.get('name') || '' });
    const pace = ev().groups.length > 0 && h('select', {}, h('option', { value: '' }, 'Not sure yet'), ev().groups.map((g) => h('option', { value: g }, g)));
    const acc = account(input), r = ev().public && answer === 'yes' && risk();
    const send = async (claim) => {
      await acc.ready();
      try { await it.enter('rsvp', { name: input.value, rsvp: answer, pace: pace ? pace.value : null, claim, ...(r && r.read()) }); } catch (e) {
        if (claim || e.status !== 409 || !/already on the list/.test(e.message)) throw e;
        return sheet(`${input.value.trim()} is already on the list. Is that you?`, h('p', {}, 'Say yes if you answered from another browser or phone.'),
          h('button', { className: 'primary', onclick: busy(() => send(true)) }, 'Yes, that’s me'), h('button', { onclick: (e) => e.currentTarget.closest('dialog').close() }, 'No, use another name'));
      }
      store.set('name', input.value.trim());
      closeSheets();
      if (answer === 'yes') toast('You’re in. See you there!');
    };
    sheet(answer === 'yes' ? 'You’re going!' : answer === 'maybe' ? 'Maybe is fine' : 'Next time', h('form', { className: 'stack', onsubmit: busy(() => send(false)) }, nameField(input), ...acc.els, pace && field(groupAsk(ev().kind), pace), ...(r ? r.els : []), h('button', { className: 'primary' }, 'Send my answer')));
  }
  const setGuests = (n) => busy(() => act('rsvp', { rsvp: 'yes', plus: n, pace: ev().me.pace }));

  function namesSheet() {
    const { plus, names, pace } = ev().me, inputs = Array.from({ length: plus }, (_, i) => h('input', { maxLength: 30, autocomplete: 'off', value: names[i] || '', 'aria-label': `Guest ${i + 1}` }));
    sheet('Who’s coming with you?', h('form', { className: 'stack', onsubmit: busy(async () => { await act('rsvp', { rsvp: 'yes', plus, pace, names: inputs.map((i) => i.value) }); closeSheets(); toast('Saved.'); }) },
      ...inputs.map((i, n) => field(`Guest ${n + 1}`, i)), h('p', { className: 'fine' }, 'Names go on the start list, so they get their own time. Anyone with the link can see them.'), h('button', { className: 'primary' }, 'Save names')));
  }

  // ---------- Checklist and safety card ----------
  const daysLeft = () => (ev().starts - Date.now()) / 86_400_000;
  const due = (x) => { const d = daysLeft() - x.days; return d < 1 ? (x.days < 1 ? 'On the day' : 'Do this now') : `By ${new Date(ev().starts - x.days * 86_400_000).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`; };
  const item = (x, after) => h('li', { className: 'todo' }, h('label', {}, h('input', { type: 'checkbox', checked: x.done, onchange: async (e) => { try { await act('todo', { item: x.id, on: e.target.checked }); after?.(); } catch (err) { e.target.checked = x.done; toast(err.message); } } }),
    h('span', {}, x.title, h('small', {}, x.why), !x.done && h('small', { className: 'due' }, due(x)))), ['card', 'waiver'].includes(x.id) && !x.done && h('button', { className: 'mini', type: 'button', onclick: x.id === 'card' ? safetySheet : waivers }, x.id === 'card' ? 'Fill in' : 'Turn on'));
  const waivers = () => hostWaiver({ kind: 'event', act, data: ev() });
  const sizeSheet = () => sheet('How big is it?', ...Object.entries(SIZES).map(([k, s]) => h('button', { className: 'action pick', 'aria-pressed': String(ev().size === k), onclick: busy(async () => { await act('size', { size: k }); closeSheets(); }) }, h('span', {}, s.label, h('small', {}, s.note)), icon('chevron-right'))));
  const allSheet = () => sheet('The whole list', h('ul', { className: 'rows' }, ev().todo.map((x) => item(x))), h('button', { onclick: () => { closeSheets(); sizeSheet(); } }, `Size: ${SIZES[ev().size].label}. Change it`));
  function checklist(e) {
    if (!e.size) return h('section', { className: 'panel' }, h('h2', {}, 'Get a checklist'), h('p', {}, 'Tell me how big it is and I’ll list what to do, and when.'), h('button', { onclick: sizeSheet }, icon('check'), 'Make my checklist'));
    const left = e.todo.filter((x) => !x.done), s = SIZES[e.size];
    return h('section', {}, h('h2', {}, 'Your checklist'), h('p', { className: 'fine' }, `${e.todo.length - left.length} of ${e.todo.length} done. Only you can see this.`),
      s.lead > daysLeft() && left.some((x) => x.id === 'permit') && h('p', { className: 'warn' }, s.warn),
      left.length ? h('ul', { className: 'rows' }, left.slice(0, 3).map((x) => item(x))) : h('p', {}, 'All done. Have a great day out there.'), h('button', { onclick: allSheet }, 'See the whole list'));
  }
  function safetySheet() {
    const c = ev().safety || {}, f = Object.fromEntries(Object.entries({ address: [160, true, c.address ?? ev().place], lead: [40, true, c.lead ?? ev().by], phone: [20, true, c.phone], aed: [160, false, c.aed], shelter: [160, false, c.shelter], number: [20, true, c.number ?? '911'] })
      .map(([k, [maxLength, required, value]]) => [k, h('input', { maxLength, required, value: value || '', autocomplete: 'off', ...(['phone', 'number'].includes(k) && { type: 'tel' }) })]));
    sheet('Safety card', h('form', { className: 'stack', onsubmit: busy(async () => { await act('safety', Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value]))); closeSheets(); toast('Saved. Guests can see it now.'); }) },
      field('Exact address for an ambulance', f.address, 'Street and city, plus the gate or entrance to use.'), field('Who’s in charge', f.lead), field('Their phone number', f.phone, 'Only you and people who said Going or Maybe can see this.'),
      field('Nearest AED (heart restarter)', f.aed, 'Ask the park, gym or school. Check it’s unlocked that day.'), field('Shelter from a storm', f.shelter, 'A solid building or cars. Not trees or tents.'), field('Emergency number', f.number), h('button', { className: 'primary' }, 'Save the card')));
  }
  const tel = (n) => `tel:${n.replace(/[^+\d]/g, '')}`;
  const safetyCard = (e) => e.safety && h('details', { className: 'more safety', 'data-keep': 'safety' }, h('summary', {}, icon('shield'), h('span', {}, 'If someone gets hurt', h('small', {}, 'Address, AED and who to call'))), h('div', { className: 'stack' },
    h('a', { className: 'button primary', href: tel(e.safety.number) }, `Call ${e.safety.number}`),
    h('dl', {}, [['Tell them you’re at', e.safety.address], ['In charge', e.safety.lead], ['Nearest AED', e.safety.aed || 'Not known. Ask the host.'], ['Storm shelter', e.safety.shelter]].filter(([, v]) => v).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    h('a', { className: 'button', href: tel(e.safety.phone) }, `Call ${e.safety.lead}`), h('p', { className: 'fine' }, 'Thunder? Get to shelter and wait 30 minutes after the last one.'), e.host && h('button', { onclick: safetySheet }, icon('pencil'), 'Change the card')));

  // ---------- People ----------
  const swatch = (g) => g.team != null && h('i', { className: `swatch t${g.team}`, role: 'img', 'aria-label': `${ev().teams[g.team].name} team` });
  const line = (g) => h('li', { className: g.id === ev().me?.id ? 'me' : '' }, face(g), h('span', {}, g.name, (g.plus > 0 || g.unsigned || g.pace || g.here || g.host || g.sos) && h('small', {}, [g.sos && `Call ${g.sos.name} ${g.sos.phone}`, g.host && 'Host', g.plus > 0 && (g.names.some(Boolean) ? `Bringing ${g.names.filter(Boolean).join(', ')}${g.plus > g.names.filter(Boolean).length ? ` + ${g.plus - g.names.filter(Boolean).length}` : ''}` : `Bringing ${g.plus}`), g.pace, g.unsigned && 'Waiver not signed', g.here && 'Here'].filter(Boolean).join(' · '))), swatch(g),
    ev().host && !g.host && h('button', { className: 'round', 'aria-label': `Remove ${g.name}`, onclick: ask(`Remove ${g.name} from the list?`, () => act('remove', { guest: g.id }), 'Remove') }, icon('x')));
  const guestSheet = () => sheet('Guest list', ...Object.entries(ANSWERS).map(([k, [, label]]) => [label, ev().guests.filter((g) => g.rsvp === k)]).filter(([, list]) => list.length).map(([label, list]) => h('section', {}, h('h2', {}, `${label} ${list.reduce((n, g) => n + 1 + g.plus, 0)}`), h('ul', { className: 'rows' }, list.map(line)))));

  // ---------- Field day ----------
  function resultSheet(i) {
    const game = ev().games[i], order = [...(game.order || [])], box = h('div', { className: 'order' }), save = h('button', { className: 'primary', onclick: busy(async () => { await act('result', { game: i, order }); closeSheets(); celebrate(); }) }, 'Save the result');
    const paintOrder = () => {
      box.replaceChildren(...ev().teams.map((t, n) => h('button', { type: 'button', className: `t${n}`, 'aria-pressed': String(order.includes(n)), onclick: () => { if (order.includes(n)) order.splice(order.indexOf(n), 1); else order.push(n); paintOrder(); } }, t.name, h('b', {}, order.includes(n) ? ordinal(order.indexOf(n) + 1) : ''))));
      save.disabled = order.length !== ev().teams.length;
    };
    paintOrder();
    sheet(game.name, h('p', {}, 'Tap the teams in the order they finished.'), box, save, game.order && h('button', { onclick: busy(async () => { await act('result', { game: i, order: null }); closeSheets(); }) }, 'Clear this result'));
  }
  const winners = () => { const best = Math.max(...ev().teams.map((t) => t.points)); return ev().teams.filter((t) => t.points === best); };
  function celebrate() {
    if (ev()?.status !== 'done') return;
    it.save({ cheered: true });
    const top = winners(), n = ev().teams.indexOf(top[0]), names = ev().guests.filter((g) => g.team === n).map((g) => g.name);
    moment({ image: 'win', top: ev().name, title: top.length > 1 ? 'It’s a tie!' : `${top[0].name} team wins!`, detail: top.length > 1 ? `${top.map((t) => t.name).join(' and ')}, ${top[0].points} points each.` : `${plural(top[0].points, 'point')}. ${names.slice(0, 8).join(', ')}`, button: 'See the scores',
      extra: h('button', { className: 'primary', onclick: shareLink(ev().name, top.length > 1 ? `${ev().name} ended in a tie!` : `${top[0].name} team won ${ev().name}!`, link) }, icon('share'), 'Tell everyone') });
  }
  function moveSheet() {
    const list = h('ul', { className: 'rows' }, ev().guests.filter((g) => g.rsvp === 'yes').map((g) => h('li', {}, h('span', {}, g.name), h('select', { 'aria-label': `Team for ${g.name}`, style: 'width:130px', onchange: async (e) => { try { await act('move', { guest: g.id, team: Number(e.target.value) }); } catch (err) { toast(err.message); } } },
      g.team == null && h('option', { value: '' }, 'None'), ev().teams.map((t, i) => h('option', { value: i, selected: i === g.team }, t.name))))));
    sheet('Teams', list, h('button', { onclick: busy(async () => { await act('teams'); closeSheets(); toast('Shuffled.'); }) }, 'Shuffle again'));
  }
  function gamesSheet() {
    const area = h('textarea', { rows: 10, required: true, value: writeGames(ev().games.map((g) => [g.name, g.how])) });
    sheet('Change the games', h('form', { className: 'stack', onsubmit: busy(async () => { await act('games', { games: readGames(area) }); closeSheets(); }) }, field('One per line', area, 'Add how to play after a colon.'), h('button', { className: 'primary' }, 'Save')));
  }
  function fieldDay() {
    const e = ev(), started = e.games.some((g) => g.order), best = Math.max(...e.teams.map((t) => t.points)), made = e.guests.some((g) => g.team != null), my = e.me?.team;
    return [
      made && h('section', {}, h('h2', {}, my != null ? `You’re on ${e.teams[my].name}` : 'Teams'),
        h('div', { className: 'teams' }, e.teams.map((t, i) => h('div', { className: `team t${i}${i === my ? ' mine' : ''}` }, t.name, h('b', { 'aria-label': plural(t.points, 'point') }, t.points), h('span', {}, plural(e.guests.reduce((n, g) => n + (g.team === i ? 1 + g.plus : 0), 0), 'person').replace('persons', 'people'), started && t.points === best && e.teams.filter((x) => x.points === best).length === 1 && ' · Leading')))),
        e.host && h('button', { onclick: moveSheet }, 'Change teams')),
      !made && e.host && e.going > 1 && h('button', { onclick: busy(async () => { await act('teams'); toast('Teams are ready.'); }) }, icon('users'), 'Shuffle everyone into teams'),
      h('section', {}, h('h2', {}, 'The games'), h('ul', { className: 'rows' }, e.games.map((g, i) => h('li', {}, h('span', {}, g.name, g.how && h('small', {}, g.how)),
        g.order && h('b', {}, `${e.teams[g.order[0]].name} won`), e.host && made && e.status !== 'cancelled' && h('button', { className: 'mini', 'aria-label': `${g.order ? 'Change' : 'Add'} result for ${g.name}`, onclick: () => resultSheet(i) }, g.order ? 'Edit' : 'Result')))),
        e.host && !started && h('button', { onclick: gamesSheet }, icon('pencil'), 'Change the games'), h('p', { className: 'fine' }, e.teams.length > 2 ? '3 points for first, 2 for second, 1 for third.' : '3 points for a win, 1 for second.')),
    ];
  }

  // ---------- Host ----------
  function updateSheet() {
    const area = h('textarea', { required: true, maxLength: 280, rows: 4, placeholder: 'Bring water. Parking is on Elm Street.' });
    sheet('Message everyone', h('form', { className: 'stack', onsubmit: busy(async () => { await act('update', { body: area.value }); closeSheets(); toast('Posted. Phones with messages on will buzz.'); }) }, field('Your message', area, 'Goes to everyone who said Going or Maybe, and stays on this page.'), h('button', { className: 'primary' }, icon('send'), 'Send it')));
  }
  function editSheet() {
    const f = planFields(ev()), form = openOnInvalid(h('form', { className: 'stack', onsubmit: busy(async () => { await act('edit', f.read(form)); closeSheets(); toast('Saved.'); }) }, ...f.main, ...f.more, h('button', { className: 'primary' }, 'Save'), h('p', { className: 'fine' }, 'Guests get a message if the time or place changes.')));
    sheet('Change the plan', form);
  }
  const settings = () => sheet('Host settings', h('button', { onclick: busy(() => copy(`${link}#host=${it.saved().hostKey}`, 'Host link copied. Keep it private.')) }, 'Copy my host link'), h('p', { className: 'fine' }, 'Use it to run this from another phone. Anyone who has it can change everything.'),
    ev().status !== 'cancelled' && h('button', { className: 'danger', onclick: ask('Cancel it and tell everyone?', () => act('cancel'), 'Cancel the event') }, 'Cancel the event'),
    h('button', { className: 'danger', onclick: ask(`Delete this invite and its guest list? ${ev().signedBefore ? 'The signed waivers go too, so download them first. ' : ''}Nobody gets a message. You can’t undo this.`, async () => { await act('delete'); it.quit(); go('/'); }, 'Delete') }, 'Delete the invite'));
  // Take this phone's racer along, so nobody has to type their name again.
  async function toRace(c) {
    const saved = store.get(`race:${c}`) || {};
    if (ev().me?.rsvp === 'yes' && !saved.entry) try {
      const entry = await act('bib', { device });
      if (entry) store.set(`race:${c}`, { ...saved, entry });
    } catch { /* they can still add their name there */ }
    go(`/r/${c}`);
  }
  // A club's words are changed on the club page, but each run has its own signatures.
  const clubWaiver = () => sheet('Waiver', h('p', {}, unsigned() ? `${unsigned()} still to sign.` : 'Everyone going has signed.'), h('button', { onclick: busy(() => download(act, ev())) }, 'Download the signatures'), h('button', { onclick: () => { closeSheets(); go(`/c/${ev().club.code}`); } }, 'Change it on the club page'));
  const unsigned = () => ev().guests.reduce((n, g) => n + (g.unsigned || 0), 0);
  const openLine = () => ask(`Open the start line? Everyone who’s going lands on the start list.${unsigned() ? ` ${unsigned()} of them still ${unsigned() === 1 ? 'hasn’t' : 'haven’t'} signed the waiver.` : ''}`, async () => {
    const made = await act('race', { device });
    if (made.hostKey) store.set(`race:${made.code}`, { ...store.get(`race:${made.code}`), hostKey: made.hostKey });
    closeSheets();
    await toRace(made.code);
  }, 'Open the start line', false)();
  const inviteSheet = () => sheet('Invite people', qr(link, 'QR code for this invite'), h('button', { className: 'primary', onclick: share }, icon('share'), 'Share the link'));

  // ---------- Page ----------
  function chat() {
    const e = ev(), input = h('input', { required: true, maxLength: 280, placeholder: 'Say something', 'aria-label': 'Say something', 'data-keep': 'say', autocomplete: 'off' });
    if (!e.posts.length && !e.me) return null;
    return h('section', {}, h('h2', {}, 'Chat'), e.me && h('form', { className: 'say', onsubmit: busy(async () => { const body = input.value; input.value = ''; try { await act('comment', { body }); } catch (err) { input.value = body; throw err; } }) }, input, h('button', { className: 'primary', 'aria-label': 'Send' }, icon('send'))),
      e.posts.length > 0 && h('ul', { className: 'feed' }, e.posts.map((p) => h('li', { className: p.loud ? 'loud' : '' }, !p.loud && avatar(p.name || '?'), h('div', {}, h('small', {}, p.loud ? 'From the host' : p.name), p.body),
        (e.host || p.guest === e.me?.id && p.guest) && h('button', { className: 'round', 'aria-label': 'Delete this message', onclick: ask('Delete this message?', () => act('unpost', { post: p.id }), 'Delete') }, icon('x'))))));
  }
  function page(e) {
    const me = e.me, off = e.status === 'cancelled', yes = e.guests.filter((g) => g.rsvp === 'yes'), maybe = e.guests.filter((g) => g.rsvp === 'maybe').length, day = Date.now() > e.starts - 2 * 3_600_000 && !over();
    // Everyone else sees who won once, when they next look.
    if (e.status === 'done' && me && !e.host && !it.saved().cheered && !document.querySelector('dialog')) queueMicrotask(celebrate);
    const race = isRace(e.kind) && !off;
    return [
      hero(e.cover, { title: e.name, top: e.club ? e.club.name : TYPES[e.kind].label, back: e.club ? `/c/${e.club.code}` : '/' }, e.public && h('p', { className: 'chip' }, `Public · ${e.city}`), h('p', { className: 'chip' }, off ? 'Cancelled' : over() ? 'That was fun' : countdown(e.starts))),
      h('div', { className: 'facts' }, h('p', {}, icon('calendar'), when(e.starts, e.tz)),
        e.place ? h('a', { href: `https://maps.google.com/?q=${encodeURIComponent(e.place)}`, target: '_blank', rel: 'noopener' }, icon('map-pin'), e.place) : e.hidden && h('p', {}, icon('map-pin'), 'RSVP to see the address'), e.by && h('p', {}, icon('users'), `Hosted by ${e.by}`)),
      !off && !over() && h('section', {}, h('div', { className: 'rsvp', role: 'group', 'aria-label': 'Are you going?' }, Object.entries(ANSWERS).map(([k, [face, label]]) => h('button', { 'aria-pressed': String(me?.rsvp === k), onclick: rsvp(k) }, h('i', { 'aria-hidden': 'true' }, face), label))),
        e.cap && h('p', { className: 'fine' }, e.going >= e.cap ? 'It’s full. “Maybe” tells the host you’re keen.' : `${plural(e.cap - e.going, 'spot')} left`),
        me?.rsvp === 'yes' && h('ul', { className: 'rows' }, e.groups.length > 0 && h('li', {}, h('span', {}, groupAsk(e.kind)), h('select', { 'aria-label': groupAsk(e.kind), style: 'width:160px', onchange: async (x) => { try { await act('rsvp', { rsvp: 'yes', plus: me.plus, pace: x.target.value }); } catch (err) { toast(err.message); it.redraw(); } } }, h('option', { value: '' }, 'Not sure yet'), e.groups.map((g) => h('option', { value: g, selected: g === me.pace }, g)))), h('li', {}, h('span', {}, 'Bringing anyone?'), h('button', { className: 'round', 'aria-label': 'One fewer', disabled: me.plus < 1, onclick: setGuests(me.plus - 1) }, '−'), h('b', {}, me.plus), h('button', { className: 'round', 'aria-label': 'One more', disabled: me.plus > 4, onclick: setGuests(me.plus + 1) }, icon('plus'))),
          me.plus > 0 && h('li', {}, h('button', { className: 'add', onclick: namesSheet }, icon('pencil'), me.names.filter(Boolean).join(', ') || 'Add their names'))),
        me && me.rsvp !== 'no' && h('a', { className: 'button', href: `${it.path}/event.ics` }, icon('calendar'), 'Add to my calendar')),
      !off && !over() && waiverPanel({ act, get: ev }),
      me?.rsvp === 'yes' && day && !off && !e.waiver?.left && h('button', { className: me.here ? '' : 'primary', onclick: busy(async () => { await act('here', { on: !me.here }); if (!me.here) toast('Checked in. Have fun!'); }) }, icon('check'), me.here ? 'You’re checked in' : 'I’m here'),
      e.race && h('a', { className: 'button primary', href: `/r/${e.race.code}`, onclick: (x) => { x.preventDefault(); busy(() => toRace(e.race.code))(x); } }, icon('timer'), e.race.status === 'done' ? 'See the results' : 'Go to the start line'),
      safetyCard(e),
      e.host && !e.club && !off && !over() && checklist(e),
      h('section', {}, h('h2', {}, 'Who’s coming'), !e.inside ? h('p', {}, `${e.going} going. You’ll see who when you join.`) : yes.length ? h('button', { className: 'faces', onclick: guestSheet, 'aria-label': 'See the guest list' }, yes.slice(0, 6).map((g) => avatar(g.name, g.face)), h('b', {}, `${e.going} going${maybe ? ` · ${maybe} maybe` : ''}`)) : h('p', {}, 'Nobody yet. Go first.'),
        yes.some((g) => g.pace) && h('p', { className: 'fine' }, e.groups.map((p) => [p, yes.filter((g) => g.pace === p).length]).filter(([, n]) => n).map(([p, n]) => `${p}: ${n}`).join(' · '))),
      e.details && h('p', { style: 'white-space:pre-line' }, e.details),
      e.kind === 'field' && fieldDay(),
      e.legs.length > 0 && h('section', {}, h('h2', {}, 'The course'), h('ol', { className: 'course' }, e.legs.map((l) => h('li', {}, h('span', {}, l))))),
      me && me.rsvp !== 'no' && !off && !over() && !e.club && it.reminders('Want a heads-up?', 'I’ll tell you if the plan changes, and remind you the night before.'),
      chat(),
      h('div', { className: 'rows' }, !e.host && h('button', { className: 'action', onclick: () => go('/plan') }, icon('plus'), h('span', {}, 'Plan your own'), icon('chevron-right')),
        e.host && race && !e.race && action('timer', 'Open the start line', openLine, 'On the day: turns this invite into a timed race'), e.host && !off && action('send', 'Message everyone', updateSheet), e.host && !off && !e.safety && action('shield', 'Add a safety card', safetySheet, 'Address, AED and who to call'), e.host && (!e.club || e.waiver) && (!off || e.signedBefore) && action('pencil', e.waiver ? 'Waiver' : 'Ask for a signed waiver', e.club ? clubWaiver : waivers, e.waiver ? (unsigned() ? `${unsigned()} still to sign` : 'Everyone has signed') : 'People sign on their phones before check-in'), e.host && !off && !e.club && !over() && action('map-pin', e.public ? 'It’s public' : 'Make it public', () => publishSheet({ kind: 'event', act, data: ev(), onSafety: safetySheet }), e.public ? `Listed under ${e.city}` : 'Let anyone find it and join'), e.public && !e.host && action('x', 'Report this listing', reportSheet('event', code)), e.host && !off && action('pencil', 'Change the plan', editSheet), e.host && action('settings-2', 'Host settings', settings, off ? 'Host link and delete' : 'Host link, cancel or delete'),
        me && !e.guests.find((g) => g.id === me.id)?.host && action('x', 'Take me off the list', ask('Remove your name and messages?', async () => { await act('remove'); }, 'Remove me')), me && it.pushOn() && action('bell', 'Messages are on', ask('Turn off messages on this phone?', it.pushOff, 'Turn off'))),
      (e.host || me) && !off && !over() && h('div', { className: 'dock' }, h('div', {}, h('button', { className: 'primary', onclick: inviteSheet }, icon('share'), 'Invite people'))),
    ].flat();
  }
}
