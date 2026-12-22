// The directory: races and run clubs open to anyone.
import { api, app, ask, busy, cardPhoto, closeSheets, field, go, h, hero, icon, link as to, photo, sheet, store, swap, tabs, toast, when } from './ui.js';
import { plural } from './live.js';
import { RACES } from './races.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export async function findPage() {
  const asked = new URLSearchParams(location.search), out = h('div', { className: 'stack' }), input = h('input', { type: 'search', maxLength: 60, value: asked.get('q') || '', placeholder: 'City or name', 'aria-label': 'City or name' });
  let near = null, within = 80;
  const miles = /^en-(US|GB)|^en$/.test(navigator.language), away = (r) => (r.km == null ? '' : ` · ${r.km < 1.6 ? 'Close by' : `${Math.round(miles ? r.km / 1.609344 : r.km)} ${miles ? 'mi' : 'km'} away`}`);
  const reach = h('select', { 'aria-label': 'How far', onchange: () => { within = Number(reach.value); look(); } }, [16, 40, 80, 160, 400].map((k) => h('option', { value: k, selected: k === 80 }, `Within ${miles ? { 16: 10, 40: 25, 80: 50, 160: 100, 400: 250 }[k] : k} ${miles ? 'miles' : 'km'}`)));
  const nearBtn = h('button', { type: 'button', 'aria-pressed': 'false', onclick: busy(async () => {
    if (near) near = null; else {
      if (!navigator.geolocation) throw new Error('This browser can’t find where you are. Type a city instead.');
      // Rounded to about a kilometer before it leaves the phone.
      near = await new Promise((done, fail) => navigator.geolocation.getCurrentPosition(({ coords: c }) => done({ lat: c.latitude.toFixed(2), lon: c.longitude.toFixed(2) }), (e) => fail(new Error(e.code === 1 ? 'Location is blocked. Type a city instead.' : 'We couldn’t find you. Type a city instead.')), { timeout: 10_000, maximumAge: 600_000 }));
      input.value = '';
    }
    await look();
  }) }, icon('map-pin'), h('span', {}, 'Near me'));
  let type = ['races', 'clubs'].includes(asked.get('type')) ? asked.get('type') : 'all', turn = 0, wait;
  async function look() {
    if (!input.isConnected) return;
    const mine = ++turn;
    let found;
    try { found = await api(`/find?${new URLSearchParams({ q: input.value, type, within, ...near })}`); } catch (e) { if (mine === turn) out.replaceChildren(h('p', {}, e.message)); return; }
    if (mine !== turn || !input.isConnected) return; // they've gone to another page
    history.replaceState(null, '', `/find${input.value || type !== 'all' ? `?${new URLSearchParams({ q: input.value, type })}` : ''}`);
    const { races, clubs, from } = found;
    nearBtn.setAttribute('aria-pressed', String(!!near));
    nearBtn.className = near ? 'primary' : '';
    reach.hidden = !from;
    out.replaceChildren(...[
      from && from !== 'you' && h('p', { className: 'fine' }, `Showing what’s near ${from}.`),
      races.length > 0 && h('section', {}, h('h2', {}, 'Races and events'), races.map((r) => h('a', { className: 'card', href: `/e/${r.code}`, onclick: to(`/e/${r.code}`) }, cardPhoto(r.cover), h('span', { className: 'chip' }, RACES[r.kind]?.label ?? (r.kind === 'field' ? 'Field day' : 'Event')), h('strong', {}, r.name),
        h('span', {}, `${when(r.starts, r.tz)} · ${r.city} · ${r.going} going${r.cap && r.going >= r.cap ? ' · Full' : ''}${away(r)}`)))),
      clubs.length > 0 && h('section', {}, h('h2', {}, 'Run clubs'), h('div', { className: 'rows' }, clubs.map((c) => h('a', { className: 'action', href: `/c/${c.code}`, onclick: to(`/c/${c.code}`) }, icon('users'), h('span', {}, c.name, h('small', {}, `${c.city} · ${DAYS[c.weekday]}s${c.distance ? ` · ${c.distance}` : ''} · ${plural(c.members, 'member')}${away(c)}`)), icon('chevron-right'))))),
      !races.length && !clubs.length && h('section', { className: 'panel' }, h('h2', {}, from === 'you' ? 'Nothing near you yet' : input.value ? `Nothing for “${input.value}” yet` : 'Nothing listed yet'), h('p', {}, from ? 'Try a wider distance, or be the first. Plan a race or start a club, then make it public.' : 'Be the first. Plan a race or start a club, then make it public.'), h('button', { className: 'primary', onclick: () => go('/plan') }, 'Plan a race')),
    ].filter(Boolean));
  }
  input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(look, 300); });
  swap([
    hero('xc', { title: 'Find your next race.', sub: 'Public races and run clubs. Join with a tap.' }),
    h('form', { className: 'stack', onsubmit: (e) => { e.preventDefault(); look(); } }, input, h('div', { className: 'nearby' }, nearBtn, reach), h('fieldset', { className: 'pills' }, h('legend', { className: 'hide' }, 'Show'), [['all', 'Everything'], ['races', 'Races'], ['clubs', 'Run clubs']].map(([k, label]) => h('label', {}, h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => { type = k; look(); } }), h('span', {}, label))))),
    out, h('p', { className: 'fine' }, 'Hosts list these themselves, and Rematch doesn’t check them. Use your judgment, tell someone where you’re going, and report anything that looks wrong. City list by ', h('a', { href: 'https://www.geonames.org', target: '_blank', rel: 'noopener' }, 'GeoNames'), '.'), tabs('find'),
  ], false);
  await look();
}

// Making something public, and taking it back.
export function publishSheet({ kind, act, data, onSafety }) {
  if (data.public) return sheet('It’s public', h('p', {}, data.blocked ? 'People reported this listing, so it’s hidden while we look at it.' : `Anyone can find it under ${data.city}.`), h('button', { className: 'danger', onclick: busy(async () => { await act('publish', { on: false }); closeSheets(); toast('It’s private again. People with the link can still open it.'); }) }, 'Take it down'));
  if (kind === 'event' && !data.safety) return sheet('First, a safety card', h('p', {}, 'Strangers will come, so they need the exact address, who’s in charge and who to call.'), h('button', { className: 'primary', onclick: () => { closeSheets(); onSafety(); } }, 'Fill in the safety card'));
  const city = h('input', { required: true, maxLength: 60, value: data.city || store.get('city') || '', placeholder: 'Austin, TX', autocomplete: 'off' }), allowed = h('input', { type: 'checkbox', required: true });
  const list = h('datalist', { id: 'cities' });
  let wait, turn = 0;
  city.setAttribute('list', 'cities');
  city.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(async () => { const mine = ++turn, { cities } = await api(`/cities?${new URLSearchParams({ q: city.value })}`).catch(() => ({ cities: [] })); if (mine === turn) list.replaceChildren(...cities.map((c) => h('option', { value: c }))); }, 200); });
  sheet('Make it public', h('form', { className: 'stack', onsubmit: busy(async () => { const made = await act('publish', { on: true, city: city.value, allowed: allowed.checked }); store.set('city', city.value.trim()); closeSheets(); toast(made?.mapped === false ? 'It’s listed, but we don’t know that city, so distance search won’t show it.' : 'It’s in the directory now.'); }) },
    h('p', {}, kind === 'event' ? 'Anyone can find it and join. They’ll see the date, place and how many are going, but not who. Each person gives you someone to call in an emergency.' : 'Anyone can find it and join. They’ll see when and where you meet and how many members you have, but not who.'),
    field('City', city, 'Pick one from the list so people nearby can find it.'), list, kind === 'event' && h('label', { className: 'check' }, allowed, h('span', {}, 'I’m allowed to hold it here', h('small', {}, 'I have any permit, permission and insurance the park or city asks for.'))), h('button', { className: 'primary' }, 'Put it in the directory')));
}
export const reportSheet = (kind, code) => () => {
  const why = h('textarea', { required: true, maxLength: 280, rows: 3 });
  sheet('Report this listing', h('form', { className: 'stack', onsubmit: busy(async () => { await api('/report', { body: { kind, code, reason: why.value } }); closeSheets(); toast('Thanks. We’ll look at it.'); }) }, field('What’s wrong?', why, 'Fake, unsafe, spam or something else. The host won’t see who reported it.'), h('button', { className: 'primary' }, 'Send the report')));
};
