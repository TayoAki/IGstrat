import {
  action, api, app, ask, avatar, busy, claimHost, closeSheets, copy, field, forget, go, h, hero, icon, link as to, moment, qr,
  remember, shareLink, sheet, stats, store, swap, tabs, toast,
} from './ui.js';

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nice = (t) => new Date(`2020-01-01T${t}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayName = (d) => new Date(`${d}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const coach = (mood) => h('img', { className: 'coachpic', src: `/img/coach-${mood}.webp`, alt: '' });

const PLANS = {
  hard: { label: '75-day', name: 'Our 75-day challenge', days: 75, rule: 'restart',
    tasks: ['45-minute workout', 'Second 45-minute workout, outside', 'Stick to my food plan, no alcohol', 'Drink a gallon (3.8 L) of water', 'Read 10 pages', 'Take a progress photo'] },
  easy: { label: '30-day easier', name: 'Our 30-day challenge', days: 30, rule: 'continue',
    tasks: ['Move for 30 minutes', 'Eat one home-cooked meal', 'Drink water with every meal', 'Read 10 pages'] },
  own: { label: 'Make my own', name: 'Our challenge', days: 21, rule: 'continue', tasks: ['Move for 20 minutes'] },
};
const RULES = { restart: 'Back to day 1', continue: 'Keep going, the miss shows' };

export function createStreakPage() {
  let plan = 'hard';
  const name = h('input', { required: true, maxLength: 60 }), who = h('input', { required: true, maxLength: 30, value: store.get('name') || '', autocomplete: 'nickname' });
  const days = h('input', { type: 'number', inputMode: 'numeric', required: true, min: 3, max: 365 });
  const today = new Date(), start = h('input', { type: 'date', required: true, value: isoDay(today), min: isoDay(today), max: isoDay(new Date(+today + 89 * 86_400_000)) });
  const tasks = h('textarea', { required: true, rows: 7, oninput: () => preview() });
  const rule = h('select', {}, Object.entries(RULES).map(([k, l]) => h('option', { value: k }, l)));
  const lines = () => tasks.value.split('\n').map((l) => l.trim()).filter(Boolean);
  const list = h('ul', { className: 'rows ticks' }), note = h('p', { className: 'fine' });
  function preview() { list.replaceChildren(...lines().map((t) => h('li', {}, h('i', { className: 'box' }), h('span', {}, t)))); }
  function pick(k) {
    const p = PLANS[k];
    plan = k;
    name.value = p.name; days.value = p.days; tasks.value = p.tasks.join('\n'); rule.value = p.rule;
    note.textContent = k === 'hard' ? 'This one is a lot: two workouts and a gallon of water every day. Spread the water out, and check with a doctor first if you have a health condition. Change anything under “Customize”.' : 'General ideas, not medical advice. Pick things you can do every day.';
    preview();
  }
  const more = h('details', { className: 'more', open: false }, h('summary', {}, icon('settings-2'), h('span', {}, 'Customize', h('small', {}, 'The list, length, start day and missed days'))),
    h('div', { className: 'stack' }, field('Daily list', tasks, 'One per line, up to 10. It locks once someone ticks something.'), field('How many days', days), field('Start', start), field('If someone misses a day', rule), field('Group name', name)));
  const form = h('form', { className: 'stack', onsubmit: busy(async () => {
    const res = await api('/streaks', { body: { name: name.value, hostName: who.value, days: Number(days.value), start: start.value, tasks: lines(), rule: rule.value, tz: tz() } });
    store.set('name', who.value.trim());
    store.set(`streak:${res.code}`, { hostKey: res.hostKey, member: res.member });
    go(`/s/${res.code}`);
  }) },
  h('fieldset', { className: 'pills' }, h('legend', { className: 'hide' }, 'Which challenge?'), Object.entries(PLANS).map(([k, p]) => h('label', {},
    h('input', { type: 'radio', name: 'plan', value: k, checked: k === plan, onchange: () => { pick(k); more.open = k === 'own'; } }), h('span', {}, p.label)))),
  h('section', {}, h('h2', {}, 'Every day'), list), field('Your name', who, 'A first name or nickname is enough. Anyone with the link can see it.'), more,
  h('button', { className: 'primary' }, 'Create the group'), note);
  form.addEventListener('invalid', (e) => { if (more.contains(e.target)) more.open = true; }, true);
  pick(plan);
  swap([h('header', { className: 'coach' }, h('a', { className: 'round', href: '/', 'aria-label': 'Back', onclick: to('/') }, icon('arrow-left')),
    h('div', {}, h('h1', {}, 'Do the list. Keep the streak.'), h('p', {}, 'Your friends see if you did it. So does Coach Rewind.')), coach('happy')), form, tabs('streak')], false);
}

// ---------- Reminders ----------
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function pushState(on) {
  if (ios && !installed()) return 'install';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && on ? 'on' : 'off';
}
async function subscription(create) {
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const have = await reg.pushManager.getSubscription();
  if (have || !create) return have;
  const { key } = await api('/push');
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
}

export function streakPage(code, missing) {
  const key = `streak:${code}`, link = `${location.origin}/s/${code}`;
  let live = true, group, seen = '', timer;
  claimHost(key);
  document.querySelector('link[rel=manifest]').href = `/s/${code}/app.webmanifest`;
  const saved = () => store.get(key) || {};
  const headers = () => (saved().member ? { 'x-member': `${saved().member.id}.${saved().member.key}` } : {});
  function accept(next, keep = true) {
    const old = group;
    group = next;
    // This phone's link to a name can end: removed from the group, or replaced.
    if (saved().member && !next.me) store.set(key, { hostKey: saved().hostKey });
    const sig = JSON.stringify(next);
    if (sig === seen && keep) return;
    seen = sig;
    remember(`/s/${code}`, { ...next, host: false, me: undefined });
    document.title = group.name;
    swap(page(), keep && old?.me?.today === next.me?.today);
  }
  async function act(name, body = {}) {
    const res = await api(`/streaks/${code}/${name}`, { body: { ...saved().member, ...body }, hostKey: saved().hostKey, headers: headers() });
    if (name === 'join') store.set(key, { ...saved(), member: res.made });
    if (live && res.streak) { if (name === 'join') await load(); else accept(res.streak); }
    return res.made;
  }
  const load = async () => { const next = await api(`/streaks/${code}`, { hostKey: saved().hostKey, headers: headers() }); if (live) accept(next); };
  async function poll() {
    clearTimeout(timer);
    try { await load(); } catch (e) {
      if (!live) return;
      if (e.status === 404) { forget(`/s/${code}`); return missing(e.message); }
      if (!group) app.replaceChildren(h('p', { className: 'empty' }, e.message, ' Retrying…'));
    }
    if (live) timer = setTimeout(poll, document.hidden ? 60_000 : 15_000);
  }
  const wake = () => { if (!document.hidden) poll(); };
  document.addEventListener('visibilitychange', wake);
  streakPage.leave = () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); document.querySelector('link[rel=manifest]').href = '/app.webmanifest'; streakPage.leave = null; };

  const mine = () => group.members.find((m) => m.id === group.me?.id);
  const share = () => shareLink(group.name, `Join “${group.name}”: ${plural(group.days, 'day')}, same list, no hiding.`, link);

  // ---------- Ticking ----------
  const tick = (day, i) => async (e) => {
    const box = e.currentTarget, on = box.getAttribute('aria-checked') !== 'true', was = mine();
    if (box.disabled) return;
    box.disabled = true;
    box.setAttribute('aria-checked', on);
    navigator.vibrate?.(30);
    try {
      await act('tick', { day, task: i, on });
      const me = mine();
      if (on && day === group.me.today && !was.done && me.done) cheer(me);
    } catch (err) { box.setAttribute('aria-checked', !on); toast(err.message); } finally { box.disabled = false; }
  };
  const checklist = (day, ticks) => h('ul', { className: 'rows ticks' }, group.tasks.map((t, i) => h('li', {},
    h('button', { className: 'action', role: 'checkbox', 'aria-checked': String(ticks.includes(i)), onclick: tick(day, i) }, h('i', { className: 'box' }, icon('check')), h('span', {}, t)))));
  function cheer(me) {
    const others = group.members.filter((m) => m.id !== me.id && m.begun && !m.finished), left = others.filter((m) => !m.done);
    moment({
      tone: 'gold', top: group.name, title: me.finished ? 'You finished it!' : me.streak === 1 ? 'day done' : 'day streak',
      detail: me.finished ? `${plural(group.days, 'day')}. ${me.missed && group.rule === 'continue' ? `${me.missed} missed, and you still got here.` : 'Every single one.'}` : !others.length ? `Tomorrow makes ${me.streak + 1}.` : left.length ? `Tomorrow makes ${me.streak + 1}. Still going: ${left.slice(0, 3).map((m) => m.name).join(', ')}.` : `Everyone is done. Tomorrow makes ${me.streak + 1}.`,
      button: 'Back to the group', extra: h('button', { className: 'primary', onclick: shareLink(group.name, me.finished ? `I finished ${group.name}!` : `Day ${me.day} of ${group.days} done.`, link) }, icon('share'), 'Tell the group chat'),
      before: [coach('win'), h('strong', { className: 'huge' }, me.finished ? group.days : me.streak)],
    });
  }

  // ---------- People ----------
  function joinSheet(m) {
    sheet(`Are you ${m.name}?`, h('p', {}, 'Say yes if you joined from another browser, or just added this to your Home Screen.'),
      h('button', { className: 'primary', onclick: busy(async () => { await act('join', { id: undefined, key: undefined, name: m.name, claim: true, tz: tz() }); closeSheets(); }) }, 'Yes, that’s me'), h('button', { onclick: closeSheets }, 'No'));
  }
  function joinForm() {
    const input = h('input', { required: true, maxLength: 30, autocomplete: 'nickname', value: store.get('name') || '', 'data-keep': 'join' });
    return h('form', { className: 'panel stack', onsubmit: busy(async () => {
      const known = group.members.find((m) => m.name.toLowerCase() === input.value.trim().toLowerCase());
      if (known) return joinSheet(known);
      await act('join', { name: input.value, tz: tz() });
      store.set('name', input.value.trim());
    }) }, field('Your name', input, 'A first name or nickname is enough. Anyone with the link can see it.'), h('button', { className: 'primary' }, 'I’m in'));
  }
  const NUDGES = [['wave', 'Friendly', 'is waving at you'], ['watch', 'Impatient', 'is tapping their foot'], ['drama', 'Dramatic', 'has started pacing']];
  const nudgeSheet = (m) => () => (m.reachable
    ? sheet(`Nudge ${m.name}`, coach('watch'), h('p', {}, 'It pops up on their phone. One a day each, so make it count.'), h('div', { className: 'rows' }, NUDGES.map(([line, label, text]) =>
      action('bell', label, busy(async () => { const r = await act('nudge', { to: m.id, line }); closeSheets(); toast(r.sent ? `Nudged ${m.name}.` : `${m.name} has friend nudges off. Message them instead.`); }), `“${mine().name} ${text}”`))))
    : sheet(`Nudge ${m.name}`, h('p', {}, `${m.name} hasn’t turned on reminders, so send a message instead.`),
      h('button', { className: 'primary', onclick: shareLink(group.name, `${m.name}, ${plural(m.left, 'thing')} left today. We’re waiting!`, link) }, icon('share'), 'Send a message')));
  const state = (m) => (m.finished ? 'Finished!' : !m.begun ? 'Starts soon' : m.done ? 'Done today' : m.left === group.tasks.length ? 'Not started today' : `${m.left} left today`);
  const roster = () => h('ul', { className: 'rows' }, [...group.members].sort((a, b) => b.done - a.done || b.streak - a.streak || a.left - b.left).map((m) => h('li', { className: m.id === group.me?.id ? 'me' : '' },
    avatar(m.name), h('span', {}, m.name, h('small', { className: m.done ? 'good' : '' }, state(m))),
    h('b', { className: `flame${m.streak ? '' : ' out'}`, 'aria-label': plural(m.streak, 'day') + ' streak' }, icon('flame'), m.streak),
    group.me && m.id !== group.me.id && m.begun && !m.done && !m.finished && (group.me.nudged.includes(m.id) ? h('small', {}, 'Nudged') : h('button', { className: 'mini', onclick: nudgeSheet(m) }, 'Nudge')))));

  // ---------- Reminders ----------
  const enable = busy(async () => {
    if (await Notification.requestPermission() !== 'granted') { accept(group, false); throw new Error('Reminders are off. You can allow them in your browser settings.'); }
    let sub;
    try { sub = await subscription(true); } catch { throw new Error('This browser couldn’t turn on reminders. Try Chrome or Safari.'); }
    store.set(key, { ...saved(), push: true });
    await act('subscribe', { sub: sub.toJSON(), hello: true, tz: tz() });
    accept(group, false);
    toast('Reminders are on.');
  });
  const disable = busy(async () => {
    const sub = await subscription(false);
    if (sub) await act('unsubscribe', { endpoint: sub.endpoint });
    store.set(key, { ...saved(), push: false });
    closeSheets();
    accept(group, false);
    toast('Reminders are off on this phone.');
  });
  // Browsers sometimes swap the address they gave us, so send it again on each visit.
  async function refresh() {
    if (!saved().member || pushState(saved().push) !== 'on') return;
    try { await act('subscribe', { sub: (await subscription(true)).toJSON(), tz: tz() }); } catch { /* next visit */ }
  }
  function reminders() {
    const s = pushState(saved().push);
    if (s === 'on') return null;
    const head = (title, ...rest) => h('section', { className: 'panel remind' }, coach('watch'), h('div', { className: 'stack' }, h('h2', {}, title), ...rest));
    if (s === 'off') return head('Let me remind you', h('p', {}, 'I only check in when you’re not done, and your friends can nudge you.'), h('button', { className: 'primary', onclick: enable }, icon('bell'), 'Turn on reminders'));
    if (s === 'install') return head('Want reminders?', h('p', {}, 'iPhones only allow them from the Home Screen:'), h('ol', { className: 'steps' },
      ['Tap Share in Safari', 'Tap Add to Home Screen', 'Open it from there and tap your name'].map((t) => h('li', {}, h('span', {}, t)))));
    if (s === 'blocked') return head('Reminders are blocked', h('p', {}, 'Allow notifications for this site in your phone or browser settings, then come back.'));
    return head('No reminders here', h('p', {}, 'This browser can’t show them. Open the link in Chrome, or in Safari on an iPhone.'));
  }
  function reminderSheet() {
    const time = h('input', { type: 'time', required: true, value: group.me.remind || '18:00' }), daily = h('input', { type: 'checkbox', checked: !!group.me.remind }), friends = h('input', { type: 'checkbox', checked: group.me.friends });
    sheet('Reminders', h('form', { className: 'stack', onsubmit: busy(async () => { await act('remind', { remind: daily.checked ? time.value : null, friends: friends.checked }); closeSheets(); toast('Saved.'); }) },
      h('label', { className: 'check' }, daily, h('span', {}, 'Coach Rewind reminds me', h('small', {}, 'Only when I’m not done. He stops after three quiet days.'))), field('Remind me at', time),
      h('label', { className: 'check' }, friends, h('span', {}, 'Friends can nudge me', h('small', {}, 'And I hear when they finish, up to twice a day.'))), h('button', { className: 'primary' }, 'Save')),
    h('button', { className: 'danger', onclick: disable }, 'Turn off on this phone'));
  }

  // ---------- Host ----------
  function listSheet() {
    const tasks = h('textarea', { required: true, rows: 8, value: group.tasks.join('\n') });
    sheet('Change the daily list', h('form', { className: 'stack', onsubmit: busy(async () => { await act('tasks', { tasks: tasks.value.split('\n') }); closeSheets(); toast('List saved.'); }) }, field('One per line, up to 10', tasks), h('button', { className: 'primary' }, 'Save')));
  }
  const settingsSheet = () => sheet('Group settings',
    group.members.length > 1 && h('ul', { className: 'rows' }, group.members.filter((m) => m.id !== group.me?.id).map((m) => h('li', {}, avatar(m.name), h('span', {}, m.name),
      h('button', { className: 'round', 'aria-label': `Remove ${m.name}`, onclick: ask(`Remove ${m.name} and their streak?`, () => act('remove', { id: m.id, key: undefined }), 'Remove') }, icon('x'))))),
    h('button', { onclick: busy(() => copy(`${link}#host=${saved().hostKey}`, 'Host link copied. Keep it private.')) }, 'Copy my host link'),
    h('p', { className: 'fine' }, 'Use it to run this group from another device, including your Home Screen version.'),
    h('button', { className: 'danger', onclick: ask('Delete this group and everyone’s streaks? You can’t undo this.', async () => { await act('delete'); store.del(key); forget(`/s/${code}`); go('/'); }, 'Delete') }, 'Delete this group'));
  const inviteSheet = () => sheet('Invite friends', qr(link, 'QR code for this group'), h('button', { className: 'primary', onclick: share() }, icon('share'), 'Share the link'));

  // ---------- Page ----------
  function says(me) {
    const friend = group.members.find((m) => m.id !== me.id && m.done);
    if (me.finished) return ['win', 'You did it. I’m not crying, it’s the hairspray.'];
    if (!me.begun) return ['asleep', `We start ${dayName(group.me.start)}. Wake me up then.`];
    if (me.done) return ['win', 'Done for today. Hit pause and put your feet up.'];
    if (new Date().getHours() >= 20) return ['watch', `${plural(me.left, 'thing')} left, and midnight is coming.`];
    if (friend) return ['watch', `${friend.name} is already done. ${plural(me.left, 'thing')} left for you.`];
    return ['happy', me.left < group.tasks.length ? `Look at you go! ${plural(me.left, 'thing')} left.` : `Day ${me.day}! Leg warmers on, let’s go!`];
  }
  function page() {
    const me = mine(), my = group.me, [mood, line] = me ? says(me) : ['happy', `${plural(group.days, 'day')}. Same list. No hiding.`];
    const top = h('header', { className: 'coach' }, h('a', { className: 'round', href: '/', 'aria-label': 'Back', onclick: to('/') }, icon('arrow-left')), h('p', { className: 'where' }, group.name),
      h('div', {}, me && me.begun ? h('h1', {}, h('small', {}, 'Day'), me.day, h('small', {}, `of ${group.days}`)) : h('h1', { className: 'plain' }, group.name), h('p', { className: 'bubble' }, line)), coach(mood));
    return [
      top,
      !me && joinForm(),
      me?.begun && stats([['Streak', plural(me.streak, 'day')], ['Best', plural(me.best, 'day')], group.rule === 'restart' ? ['If you miss', 'Day 1'] : ['Missed', me.missed]]),
      my?.late && h('section', { className: 'panel late' }, h('h2', {}, 'Rewind! Yesterday is still open'), h('p', {}, 'Did it but forgot to tick it? You have until noon.'), checklist(my.late.day, my.late.ticks)),
      me && !me.finished && (me.begun
        ? h('section', {}, h('h2', {}, me.done ? 'Today: all done' : `Today: ${group.tasks.length - me.left} of ${group.tasks.length}`), checklist(my.today, my.ticks))
        : h('section', {}, h('h2', {}, 'The daily list'), h('ul', { className: 'rows ticks' }, group.tasks.map((t) => h('li', {}, h('i', { className: 'box' }), h('span', {}, t)))))),
      me && !me.finished && reminders(),
      h('section', {}, h('h2', {}, me ? 'The group' : 'Who’s in'), roster(), !me && group.members.length > 0 && h('div', { className: 'stack' }, h('p', {}, 'Already in? Tap your name.'), h('div', { className: 'names' }, group.members.map((m) => h('button', { onclick: () => joinSheet(m) }, m.name)))),
        me && h('button', { className: group.members.length < 2 ? 'primary' : '', onclick: inviteSheet }, icon('user-plus'), 'Invite friends')),
      me?.begun && h('section', {}, h('h2', {}, `Your ${group.days} days`), h('div', { className: 'cells', role: 'img', 'aria-label': `Day ${me.day} of ${group.days}` }, Array.from({ length: group.days }, (_, i) => h('i', { className: my.cells[i] || '' }))),
        h('p', { className: 'fine' }, group.rule === 'restart' ? 'Miss a day and the wall clears. Yesterday stays open until noon in case you forgot to tick it.' : 'Misses stay on the wall, and you keep going. Yesterday stays open until noon.')),
      !me && h('section', {}, h('h2', {}, 'The daily list'), h('ul', { className: 'rows ticks' }, group.tasks.map((t) => h('li', {}, h('i', { className: 'box' }), h('span', {}, t)))), h('p', { className: 'fine' }, `Miss a day: ${group.rule === 'restart' ? 'back to day 1' : 'you keep going, and the miss shows'}.`)),
      h('div', { className: 'rows' }, me && pushState(saved().push) === 'on' && action('bell', 'Reminders', reminderSheet, my.remind ? `Every day at ${nice(my.remind)} if you’re not done` : 'Friends’ nudges only'),
        group.host && !group.locked && action('pencil', 'Change the daily list', listSheet, 'Until someone ticks something'), group.host && action('settings-2', 'Group settings', settingsSheet),
        me && !group.host && action('x', 'Leave this group', ask('Leave and delete your streak?', () => act('remove'), 'Leave')), !group.host && action('plus', 'Start your own group', () => go('/streak'))),
      tabs('streak'),
    ];
  }
  app.replaceChildren(h('p', { className: 'empty' }, 'Loading the group…'));
  poll().then(refresh);
}
