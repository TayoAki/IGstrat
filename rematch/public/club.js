import { chosen, lines, livePage, nameField, openOnInvalid, paint, plural, tonePicker, tz } from './live.js';
import { action, api, ask, avatar, busy, closeSheets, copy, countdown, field, go, h, hero, icon, link as to, moment, qr, shareLink, sheet, stats, store, swap, tabs, toast, when } from './ui.js';
import { account } from './profile.js';
import { mailOn } from './remind.js';
import { hostWaiver } from './waiver.js';
import { publishSheet, reportSheet } from './find.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nice = (t) => new Date(`2020-01-01T${t}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const short = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
const BADGES = [1, 5, 10, 25, 50, 100, 200];
const EMBLEMS = { medal: 'Medal', star: 'Star', flame: 'Flame', trophy: 'Trophy', heart: 'Heart', zap: 'Lightning' };
const IDEAS = [['Runner of the month', 'trophy'], ['First 5K', 'medal'], ['Most improved', 'zap'], ['Best hype person', 'heart'], ['Rain or shine', 'star']];

function clubFields(c) {
  const name = h('input', { required: true, maxLength: 50, value: c.name, placeholder: 'Riverside Run Club', autocomplete: 'off' }), day = h('select', {}, DAYS.map((d, i) => h('option', { value: i, selected: i === c.weekday }, d)));
  const time = h('input', { type: 'time', required: true, value: c.time }), place = h('input', { required: true, maxLength: 120, value: c.place, placeholder: 'Coffee shop on Main Street', autocomplete: 'off' });
  const distance = h('input', { maxLength: 40, value: c.distance, autocomplete: 'off' }), about = h('textarea', { maxLength: 300, rows: 3, value: c.about }), groups = h('textarea', { rows: 4, value: c.groups.join('\n') });
  return {
    main: [field('Club name', name), field('Every', day), field('At', time), field('Meet at', place)],
    more: [field('Distance', distance), field('Pace groups, one per line', groups, 'People pick one when they say they’re coming.'), field('About the club', about), tonePicker(c.tone)],
    read: (form) => ({ name: name.value, weekday: Number(day.value), time: time.value, place: place.value, distance: distance.value, about: about.value, groups: lines(groups), tone: chosen(form, 'tone') }),
  };
}

export function createClubPage() {
  const f = clubFields({ name: '', weekday: 6, time: '08:00', place: '', distance: '5 km', about: 'Every pace is welcome. Nobody gets left behind.', groups: ['Easy', 'Steady', 'Fast', 'Walk'], tone: 'bib' });
  const who = h('input', { required: true, maxLength: 30, value: store.get('name') || '', autocomplete: 'nickname' });
  const acc = account(who), form = openOnInvalid(h('form', { className: 'stack', onsubmit: busy(async () => {
    await acc.ready();
    const res = await api('/clubs', { body: { ...f.read(form), hostName: who.value, tz: tz() } });
    store.set('name', who.value.trim());
    store.set(`club:${res.code}`, { hostKey: res.hostKey, me: res.me });
    go(`/c/${res.code}`);
  }) }, ...f.main, nameField(who), ...acc.els, h('details', { className: 'more' }, h('summary', {}, icon('settings-2'), h('span', {}, 'Make it yours', h('small', {}, 'Distance, pace groups, color'))), h('div', { className: 'stack' }, ...f.more)),
  h('button', { className: 'primary' }, 'Start the club'), h('p', { className: 'fine' }, 'Free while we’re in beta, up to 500 members. Everyone runs at their own risk.')));
  paint();
  createClubPage.leave = () => { paint(); createClubPage.leave = null; };
  swap([hero('run', { title: 'Start a run club.', sub: 'One link. Each week’s run is set up for you.' }), form, tabs('plan')], false);
}

export function clubPage(code, missing) {
  const it = livePage({ owner: clubPage, letter: 'c', kind: 'club', code, missing, draw: page }), { act, link } = it, club = () => it.data;
  const share = (e) => shareLink(club().name, `Run with us: ${club().name}, ${DAYS[club().weekday]}s at ${nice(club().time)}`, link)(e);

  // ---------- Joining and this week's run ----------
  // The run's own page should know this person too, without a second sign-up.
  const linkRun = (guest) => { const key = `event:${club().run.code}`; store.set(key, { ...store.get(key), ...(it.saved().hostKey && { hostKey: it.saved().hostKey }), ...(guest && { me: { id: guest, key: it.saved().me.key } }) }); };
  const openRun = () => { linkRun(club().me?.guest); go(`/e/${club().run.code}`); };
  const rsvp = (answer) => busy(async () => { const r = await act('rsvp', { rsvp: answer, plus: club().me.plus, pace: club().me.pace }); linkRun(r.guest); if (answer === 'yes') toast('You’re in. See you there!'); });
  function joinForm() {
    const c = club(), input = h('input', { required: true, maxLength: 30, autocomplete: 'nickname', value: store.get('name') || '', 'data-keep': 'join' }), pace = c.groups.length > 0 && h('select', {}, h('option', { value: '' }, 'Not sure yet'), c.groups.map((g) => h('option', { value: g }, g)));
    const acc = account(input), join = async (claim) => {
      await acc.ready();
      try { await it.enter('join', { name: input.value, pace: pace ? pace.value : null, claim }); } catch (e) {
        if (claim || e.status !== 409 || !/already in/.test(e.message)) throw e;
        return sheet(`${input.value.trim()} is already in the club. Is that you?`, h('p', {}, 'Say yes if you joined from another browser, or just added this to your Home Screen.'), h('button', { className: 'primary', onclick: busy(() => join(true)) }, 'Yes, that’s me'), h('button', { onclick: closeSheets }, 'No, use another name'));
      }
      store.set('name', input.value.trim());
      closeSheets();
      toast(`Welcome to ${club().name}!`);
    };
    return h('form', { className: 'panel stack', onsubmit: busy(() => join(false)) }, nameField(input), ...acc.els, pace && field('Your pace', pace), h('button', { className: 'primary' }, 'Join the club'));
  }
  function nextRun() {
    const c = club(), me = c.me, r = c.run, day = Date.now() > r.starts - 2 * 3_600_000, yes = r.going.filter((g) => g.rsvp === 'yes');
    return h('section', {}, h('h2', {}, 'Next run'), c.off.length > 0 && h('p', { className: 'fine' }, `No run on ${c.off.map(short).join(', ')}.`),
      h('div', { className: 'facts' }, h('p', {}, icon('calendar'), `${when(r.starts)} · ${countdown(r.starts)}`), h('p', {}, icon('map-pin'), r.place), c.distance && h('p', {}, icon('flame'), c.distance)),
      me && h('div', { className: 'rsvp', role: 'group', 'aria-label': 'Are you running?' }, [['yes', '🏃', 'I’m in'], ['maybe', '🤔', 'Maybe'], ['no', '😴', 'Not this week']].map(([k, face, label]) => h('button', { 'aria-pressed': String(me.rsvp === k), onclick: rsvp(k) }, h('i', { 'aria-hidden': 'true' }, face), label))),
      me?.unsigned > 0 && h('div', { className: 'panel stack' }, h('p', {}, 'The club needs a signed waiver before you check in.'), h('button', { className: 'primary', onclick: openRun }, icon('pencil'), 'Read and sign')),
      me?.rsvp === 'yes' && day && !me.unsigned && h('button', { className: me.here ? '' : 'primary', onclick: busy(async () => {
        await api(`/events/${r.code}/here`, { body: { id: me.guest, key: it.saved().me.key, on: !me.here } });
        await it.load();
        cheer();
      }) }, icon('check'), me.here ? 'You’re checked in' : 'I’m here, check me in'),
      h('button', { className: 'faces', onclick: openRun, 'aria-label': 'Open this run' }, yes.slice(0, 6).map((g) => avatar(g.name)), h('b', {}, `${plural(r.count, 'runner')} so far`)),
      h('button', { onclick: openRun }, 'Open this run: chat, calendar and guests'));
  }

  // ---------- Badges and awards ----------
  const badge = (n, on = true) => h('div', {}, h('i', { className: `emblem${on ? '' : ' off'}` }, n), h('span', {}, on ? plural(n, 'run') : `At ${n}`));
  const prize = (a) => h('div', {}, h('i', { className: 'emblem' }, icon(a.emblem)), h('span', {}, a.title));
  // New badges and awards get their moment once on each phone.
  function cheer() {
    const c = club(), me = c?.me;
    if (!me || document.querySelector('dialog')) return;
    const old = it.saved().cheered, won = c.awards.filter((a) => a.member === me.id), got = BADGES.filter((n) => n <= me.runs);
    it.save({ cheered: { award: won[0]?.id ?? old?.award ?? 0, runs: got.at(-1) ?? 0 } });
    const a = won.find((x) => x.id > (old?.award ?? 0)), n = got.at(-1) > (old?.runs ?? 0) ? got.at(-1) : 0;
    if (!a && !n) return;
    moment({ tone: 'gold', top: c.name, title: a ? a.title : n === 1 ? 'First run done!' : `${n} runs!`, detail: a ? a.note || `Awarded to ${c.members.find((m) => m.id === me.id).name}.` : 'That’s a new badge.', button: 'Back to the club', before: [h('i', { className: 'emblem' }, a ? icon(a.emblem) : n)],
      extra: h('button', { className: 'primary', onclick: shareLink(c.name, a ? `I won “${a.title}” at ${c.name}!` : `${plural(n, 'run')} with ${c.name}!`, link) }, icon('share'), 'Show it off') });
  }
  function awardSheet(m) {
    const title = h('input', { required: true, maxLength: 40, autocomplete: 'off' }), note = h('input', { maxLength: 140, autocomplete: 'off', placeholder: 'Never missed a rainy Tuesday' });
    const form = h('form', { className: 'stack', onsubmit: busy(async () => { await act('award', { member: m.id, title: title.value, note: note.value, emblem: chosen(form, 'emblem') }); closeSheets(); toast(`${m.name} has a new award.`); }) },
      h('div', { className: 'names' }, IDEAS.map(([t, e]) => h('button', { type: 'button', onclick: () => { title.value = t; form.querySelector(`[value=${e}]`).checked = true; } }, t))),
      field('Award', title), h('fieldset', { className: 'dotset' }, h('legend', {}, 'Badge'), Object.entries(EMBLEMS).map(([e, label], i) => h('label', { className: 'emblem' }, icon(e), h('input', { type: 'radio', name: 'emblem', value: e, checked: i === 0, 'aria-label': label })))), field('Say why', note), h('button', { className: 'primary' }, 'Give the award'));
    sheet(`Award for ${m.name}`, form);
  }

  // ---------- Members ----------
  function memberSheet(m) {
    const c = club(), won = c.awards.filter((a) => a.member === m.id), top = closeSheets;
    sheet(m.name, stats([['Runs', m.runs], ['Awards', won.length], c.host ? ['Last run', m.last ? short(m.last) : 'None yet'] : ['Pace', m.pace || 'Any']]),
      (m.badges.length > 0 || won.length > 0) && h('div', { className: 'badges' }, won.map(prize), m.badges.toReversed().map((n) => badge(n))),
      c.host && won.length > 0 && h('ul', { className: 'rows' }, won.map((a) => h('li', {}, icon(a.emblem), h('span', {}, a.title, a.note && h('small', {}, a.note)), h('button', { className: 'round', 'aria-label': `Take back ${a.title}`, onclick: ask(`Take back “${a.title}”?`, () => act('unaward', { award: a.id }), 'Take it back') }, icon('x'))))),
      c.host && h('p', { className: 'fine' }, `Joined ${short(m.joined)}${m.pace ? `, runs ${m.pace}` : ''}. ${m.phone ? 'Gets your messages.' : 'Hasn’t turned on messages.'}`),
      c.host && h('button', { className: 'primary', onclick: () => { top(); awardSheet(m); } }, icon('medal'), 'Give an award'),
      c.host && m.host !== 1 && h('button', { onclick: ask(m.host ? `Stop ${m.name} helping to lead?` : `Let ${m.name} help lead? They can message everyone, give awards and remove people.`, () => act('lead', { member: m.id, on: !m.host }), m.host ? 'Stop' : 'Make co-leader', false) }, m.host ? 'Remove as co-leader' : 'Make co-leader'),
      c.host && m.host !== 1 && m.id !== c.me?.id && h('button', { className: 'danger', onclick: ask(`Remove ${m.name} and their awards?`, () => act('remove', { member: m.id }), 'Remove') }, 'Remove from the club'));
  }
  const memberRow = (m, i) => h('li', { className: m.id === club().me?.id ? 'me' : '' }, h('button', { className: 'action', style: 'padding:0;min-height:46px', onclick: () => memberSheet(m) }, avatar(m.name, m.face), h('span', {}, m.name, h('small', {}, [m.host === 1 ? 'Leader' : m.host ? 'Co-leader' : null, plural(m.runs, 'run'), club().awards.filter((a) => a.member === m.id).length ? plural(club().awards.filter((a) => a.member === m.id).length, 'award') : null].filter(Boolean).join(' · '))), icon('chevron-right')));
  const ranked = () => [...club().members].sort((a, b) => b.runs - a.runs || a.id - b.id);
  function membersSheet() {
    const list = h('ul', { className: 'rows' }), find = h('input', { type: 'search', placeholder: 'Find someone', 'aria-label': 'Find someone', oninput: () => fill() });
    const fill = () => list.replaceChildren(...ranked().filter((m) => m.name.toLowerCase().includes(find.value.trim().toLowerCase())).map(memberRow));
    fill();
    sheet(plural(club().members.length, 'member'), find, list);
  }

  // ---------- Leader ----------
  function blastSheet() {
    const g = club().groupsOf, label = { all: 'Everyone', going: 'Running this week', quiet: 'Haven’t answered', away: 'Not seen in 3 weeks' }, area = h('textarea', { required: true, maxLength: 280, rows: 4, placeholder: 'Rain or shine, we’re on. Coffee after.' });
    const to = h('select', { onchange: () => tell() }, Object.entries(label).map(([k, l]) => h('option', { value: k }, `${l} (${g[k].people})`))), reach = h('p', { className: 'fine' });
    const tell = () => { const x = g[to.value]; reach.textContent = `${!x.people ? 'Nobody fits this right now.' : !x.phones ? 'Nobody here can get messages yet, so you’ll get a link to share instead.' : `${x.phones} of ${x.people} will get it on their phone${mailOn ? ' or by email' : ''}.`}${to.value === 'all' ? ' It also goes on the club page.' : ''}`; };
    tell();
    sheet('Send a message', h('form', { className: 'stack', onsubmit: busy(async () => {
      const body = area.value, r = await act('update', { body, group: to.value });
      closeSheets();
      if (r.phones === r.people) return toast(`Sent to ${r.phones === 1 ? '1 person' : `${r.phones} people`}.`);
      sheet(r.phones ? `Sent to ${r.phones === 1 ? '1 person' : `${r.phones} people`}` : 'Now share it yourself', h('p', {}, `${plural(r.people - r.phones, 'member')} ${r.people - r.phones === 1 ? 'hasn’t' : 'haven’t'} turned on messages yet. Send it to your group chat so they see it.`), h('button', { className: 'primary', onclick: shareLink(club().name, body, link) }, icon('share'), 'Share it'), h('button', { onclick: closeSheets }, 'Done'));
    }) }, field('Who gets it', to), field('Message', area), reach, h('button', { className: 'primary' }, icon('send'), 'Send it')));
  }
  function editSheet() {
    const f = clubFields(club()), form = h('form', { className: 'stack', onsubmit: busy(async () => { await act('edit', f.read(form)); closeSheets(); toast('Saved.'); }) }, ...f.main, ...f.more, h('button', { className: 'primary' }, 'Save'), h('p', { className: 'fine' }, 'Runners who said yes or maybe get a message if the time or place changes.'));
    sheet('Change the club', form);
  }
  const settings = () => sheet('Club settings', h('p', {}, `${club().members.length} of ${club().limit} members. Free while we’re in beta.`),
    it.saved().hostKey && [h('button', { onclick: busy(() => copy(`${link}#host=${it.saved().hostKey}`, 'Leader link copied. Keep it private.')) }, 'Copy my leader link'), h('p', { className: 'fine' }, 'Use it to run the club from another phone. For helpers, make them a co-leader instead.'),
      h('button', { className: 'danger', onclick: ask('Delete the club, its runs, awards and any signed waivers? You can’t undo this.', async () => { await act('delete'); it.quit(); go('/'); }, 'Delete') }, 'Delete the club')].flat());

  // ---------- Page ----------
  function page(c) {
    const me = c.me, mine = me && c.members.find((m) => m.id === me.id), won = me ? c.awards.filter((a) => a.member === me.id) : [], named = new Map(c.members.map((m) => [m.id, m.name]));
    queueMicrotask(cheer);
    return [
      hero('run', { title: c.name, sub: `${DAYS[c.weekday]}s at ${nice(c.time)} · ${plural(c.count, 'member')}`, top: c.public ? `Run club · ${c.city}` : 'Run club' }),
      !me && h('p', {}, c.about),
      !me && joinForm(),
      c.posts.length > 0 && h('ul', { className: 'feed' }, c.posts.slice(0, 3).map((p) => h('li', { className: 'loud' }, h('div', {}, h('small', {}, `From the leaders, ${short(p.at)}`), p.body), c.host && h('button', { className: 'round', 'aria-label': 'Delete this message', onclick: ask('Delete this message?', () => act('unpost', { post: p.id }), 'Delete') }, icon('x'))))),
      nextRun(),
      me && it.reminders('Never miss a run', 'I’ll pass on messages from your club and check if you’re in the night before.'),
      c.host && h('section', {}, h('h2', {}, 'Lead the club'), h('div', { className: 'rows' }, action('send', 'Send a message', blastSheet, `Everyone, or just who you pick. ${c.groupsOf.all.phones} of ${c.groupsOf.all.people} can get them`), action('medal', 'Members and awards', membersSheet, 'Tap someone to give an award or a role'),
        action('calendar', 'Skip the next run', ask(`Cancel ${when(c.run.starts)}? Everyone who answered gets a message.`, () => act('skip'), 'Skip it')), action('pencil', 'Change the club', editSheet, 'Day, time, place and pace groups'), action('map-pin', c.public ? 'It’s public' : 'Make it public', () => publishSheet({ kind: 'club', act, data: club() }), c.public ? `Listed under ${c.city}` : 'Let anyone find it and join'), action('pencil', c.waiver ? 'Waiver' : 'Ask for a signed waiver', () => hostWaiver({ kind: 'club', act, data: club() }), c.waiver ? 'Members sign it once a year' : 'Members sign on their phones'), action('settings-2', 'Club settings', settings))),
      mine && h('section', {}, h('h2', {}, `Your badges: ${plural(me.runs, 'run')}`), h('div', { className: 'badges' }, won.map(prize), mine.badges.toReversed().map((n) => badge(n)), me.next && badge(me.next, false)), h('p', { className: 'fine' }, 'Check in at each run to count it.')),
      c.awards.length > 0 && h('section', {}, h('h2', {}, 'Latest awards'), h('ul', { className: 'rows' }, c.awards.slice(0, 4).map((a) => h('li', {}, h('i', { className: 'emblem' }, icon(a.emblem)), h('span', {}, a.title, h('small', {}, `${named.get(a.member)}${a.note ? `: ${a.note}` : ''}`)))))),
      (me || !c.public || c.host) && h('section', {}, h('h2', {}, 'Members'), h('ul', { className: 'rows' }, ranked().slice(0, 8).map(memberRow)), c.members.length > 8 && h('button', { onclick: membersSheet }, `See all ${c.members.length}`)),
      c.past.length > 0 && h('section', {}, h('h2', {}, 'Past runs'), h('ul', { className: 'rows' }, c.past.map((p) => h('li', {}, h('span', {}, short(p.starts)), h('b', {}, `${p.here} ran`))))),
      h('div', { className: 'rows' }, me && it.pushOn() && action('bell', 'Messages are on', ask('Turn off messages on this phone?', it.pushOff, 'Turn off')), me && mine.host !== 1 && action('x', 'Leave the club', ask('Leave and lose your badges and awards?', () => act('remove'), 'Leave')), c.public && !c.host && action('x', 'Report this listing', reportSheet('club', code)), action('plus', 'Start your own club', () => go('/club'))),
      me && h('div', { className: 'dock' }, h('div', {}, h('button', { className: 'primary', onclick: () => sheet('Invite runners', qr(link, 'QR code for this club'), h('button', { className: 'primary', onclick: share }, icon('share'), 'Share the link')) }, icon('share'), 'Invite runners'))),
    ];
  }
}
