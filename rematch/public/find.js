// The directory: races and run clubs open to anyone.
import { api, app, ask, busy, cardPhoto, closeSheets, field, go, h, hero, icon, link as to, photo, sheet, store, swap, tabs, toast, when } from './ui.js';
import { plural } from './live.js';
import { RACES } from './races.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export async function findPage() {
  const asked = new URLSearchParams(location.search), out = h('div', { className: 'stack' }), input = h('input', { type: 'search', maxLength: 60, value: asked.get('q') || '', placeholder: 'City or name', 'aria-label': 'City or name' });
  let type = ['races', 'clubs'].includes(asked.get('type')) ? asked.get('type') : 'all', turn = 0, wait;
  async function look() {
    if (!input.isConnected) return;
    const mine = ++turn;
    let found;
    try { found = await api(`/find?${new URLSearchParams({ q: input.value, type })}`); } catch (e) { if (mine === turn) out.replaceChildren(h('p', {}, e.message)); return; }
    if (mine !== turn || !input.isConnected) return; // they've gone to another page
    history.replaceState(null, '', `/find${input.value || type !== 'all' ? `?${new URLSearchParams({ q: input.value, type })}` : ''}`);
    const { races, clubs } = found;
    out.replaceChildren(...[
      races.length > 0 && h('section', {}, h('h2', {}, 'Races and events'), races.map((r) => h('a', { className: 'card', href: `/e/${r.code}`, onclick: to(`/e/${r.code}`) }, cardPhoto(r.cover), h('span', { className: 'chip' }, RACES[r.kind]?.label ?? (r.kind === 'field' ? 'Field day' : 'Event')), h('strong', {}, r.name),
        h('span', {}, `${when(r.starts, r.tz)} · ${r.city} · ${r.going} going${r.cap && r.going >= r.cap ? ' · Full' : ''}`)))),
      clubs.length > 0 && h('section', {}, h('h2', {}, 'Run clubs'), h('div', { className: 'rows' }, clubs.map((c) => h('a', { className: 'action', href: `/c/${c.code}`, onclick: to(`/c/${c.code}`) }, icon('users'), h('span', {}, c.name, h('small', {}, `${c.city} · ${DAYS[c.weekday]}s${c.distance ? ` · ${c.distance}` : ''} · ${plural(c.members, 'member')}`)), icon('chevron-right'))))),
      !races.length && !clubs.length && h('section', { className: 'panel' }, h('h2', {}, input.value ? `Nothing for “${input.value}” yet` : 'Nothing listed yet'), h('p', {}, 'Be the first. Plan a race or start a club, then make it public.'), h('button', { className: 'primary', onclick: () => go('/plan') }, 'Plan a race')),
    ].filter(Boolean));
  }
  input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(look, 300); });
  swap([
    hero('xc', { title: 'Find your next race.', sub: 'Public races and run clubs. Join with a tap.' }),
    h('form', { className: 'stack', onsubmit: (e) => { e.preventDefault(); look(); } }, input, h('fieldset', { className: 'pills' }, h('legend', { className: 'hide' }, 'Show'), [['all', 'Everything'], ['races', 'Races'], ['clubs', 'Run clubs']].map(([k, label]) => h('label', {}, h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => { type = k; look(); } }), h('span', {}, label))))),
    out, h('p', { className: 'fine' }, 'Hosts list these themselves, and Rematch doesn’t check them. Use your judgment, tell someone where you’re going, and report anything that looks wrong.'), tabs('find'),
  ], false);
  await look();
}

// Making something public, and taking it back.
export function publishSheet({ kind, act, data, onSafety }) {
  if (data.public) return sheet('It’s public', h('p', {}, data.blocked ? 'People reported this listing, so it’s hidden while we look at it.' : `Anyone can find it under ${data.city}.`), h('button', { className: 'danger', onclick: busy(async () => { await act('publish', { on: false }); closeSheets(); toast('It’s private again. People with the link can still open it.'); }) }, 'Take it down'));
  if (kind === 'event' && !data.safety) return sheet('First, a safety card', h('p', {}, 'Strangers will come, so they need the exact address, who’s in charge and who to call.'), h('button', { className: 'primary', onclick: () => { closeSheets(); onSafety(); } }, 'Fill in the safety card'));
  const city = h('input', { required: true, maxLength: 60, value: data.city || store.get('city') || '', placeholder: 'Austin, TX', autocomplete: 'address-level2' }), allowed = h('input', { type: 'checkbox', required: true });
  sheet('Make it public', h('form', { className: 'stack', onsubmit: busy(async () => { await act('publish', { on: true, city: city.value, allowed: allowed.checked }); store.set('city', city.value.trim()); closeSheets(); toast('It’s in the directory now.'); }) },
    h('p', {}, kind === 'event' ? 'Anyone can find it and join. They’ll see the date, place and how many are going, but not who. Each person gives you someone to call in an emergency.' : 'Anyone can find it and join. They’ll see when and where you meet and how many members you have, but not who.'),
    field('City', city), kind === 'event' && h('label', { className: 'check' }, allowed, h('span', {}, 'I’m allowed to hold it here', h('small', {}, 'I have any permit, permission and insurance the park or city asks for.'))), h('button', { className: 'primary' }, 'Put it in the directory')));
}
export const reportSheet = (kind, code) => () => {
  const why = h('textarea', { required: true, maxLength: 280, rows: 3 });
  sheet('Report this listing', h('form', { className: 'stack', onsubmit: busy(async () => { await api('/report', { body: { kind, code, reason: why.value } }); closeSheets(); toast('Thanks. We’ll look at it.'); }) }, field('What’s wrong?', why, 'Fake, unsafe, spam or something else. The host won’t see who reported it.'), h('button', { className: 'primary' }, 'Send the report')));
};
