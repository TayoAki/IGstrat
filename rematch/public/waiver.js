// Waivers: the host writes one, everyone coming signs it by typing their name, and the host can download the lot.
import { action, ask, busy, closeSheets, field, h, icon, sheet, toast } from './ui.js';
import { plural } from './live.js';

export const template = (name, host) => `Waiver and release: ${name}

1. I know this activity has risks. They include falls, collisions, weather, uneven ground, traffic, heart problems, serious injury and death.

2. I'm choosing to take part. I'm well enough to do it, and I'll stop if I feel unwell. I'll follow the organizer's instructions and the rules of the place.

3. I accept these risks and I'm responsible for my own safety and my own things.

4. As far as the law allows, I give up the right to make a claim against ${host || 'the organizer'}, the helpers and the owner of the place for injury, loss or damage from taking part, including from their ordinary carelessness. This doesn't cover gross negligence or harm done on purpose.

5. If I need medical help and can't say so myself, the organizer may call for it. I'll pay for my own care.

6. If I'm signing for a child, I'm their parent or legal guardian, and I agree to all of this for them.`;

const day = (ms) => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const WHO = { me: 'signed for themselves', adult: 'adult guest, signed for themselves', child: 'under 18' };
export function save(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  h('a', { href: url, download: `${name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 50)}.txt` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
const receipt = (s) => `${s.person} (${WHO[s.kind]})\nSigned by: ${s.signer}${s.email ? `\nAccount email: ${s.email}` : ''}\nWhen: ${new Date(s.at).toISOString()}${s.version ? `\nWaiver version: ${s.version}` : ''}`;

// ---------- Host ----------
export function hostWaiver({ act, data, kind }) {
  const now = typeof data.waiver === 'string' ? data.waiver : data.waiver?.body, run = kind === 'club', open = () => editor({ act, data, kind, now });
  if (!now) return open();
  const yes = (data.guests || []).filter((g) => g.rsvp === 'yes'), left = yes.reduce((n, g) => n + (g.unsigned || 0), 0), total = yes.reduce((n, g) => n + 1 + g.plus, 0);
  return sheet('Waiver', run ? h('p', {}, 'Members sign it before they check in. One signature lasts a year. Open a run to see who has signed.') : h('p', {}, `${total - left} of ${total} people have signed.`),
    !run && left > 0 && h('ul', { className: 'rows' }, yes.filter((g) => g.unsigned).map((g) => h('li', {}, h('span', {}, g.name, h('small', {}, `${g.unsigned} to sign`))))),
    h('div', { className: 'rows' }, !run && action('share', 'Download the signatures', busy(() => download(act, data)), 'Names, times and the words they signed'),
    action('pencil', 'Change the words', () => { closeSheets(); open(); }, 'Everyone has to sign again')),
    h('button', { className: 'danger', onclick: ask('Stop asking for a waiver? Signatures you have are kept.', () => act('waiver', { body: null }), 'Turn it off') }, 'Turn it off'));
}
function editor({ act, data, now, kind }) {
  const area = h('textarea', { rows: 14, required: true, maxLength: 8000, value: now || template(data.name, kind === 'club' ? data.name : data.by) });
  sheet(now ? 'Change the waiver' : 'Ask people to sign a waiver', h('form', { className: 'stack', onsubmit: busy(async () => { await act('waiver', { body: area.value }); closeSheets(); toast('Saved. People sign it before they check in.'); }) },
    h('p', { className: 'warn' }, 'This is a starting point, not legal advice. Rules differ by place, and some don’t accept waivers for children. Ask a lawyer to check it.'),
    field('The words', area), now && h('p', { className: 'fine' }, 'If you change anything, everyone has to sign again.'), h('button', { className: 'primary' }, now ? 'Save the new words' : 'Turn on the waiver')));
}
export async function download(act, data) {
  const list = await act('signatures');
  if (!list.length) throw new Error('Nobody has signed yet.');
  const texts = new Map(list.map((s) => [s.version, s.body]));
  save(`${data.name} waivers`, [`${data.name}\n${plural(list.length, 'signature')}, downloaded ${new Date().toISOString()}`, ...list.map(receipt), ...[...texts].map(([v, b]) => `===== Waiver version ${v} =====\n\n${b}`)].join('\n\n-----\n\n'));
}

// ---------- Signing ----------
export function signSheet({ act, get }) {
  const e = get(), w = e.waiver, first = !w.mine.length, open = e.me.names.filter((n) => n && !w.mine.some((s) => s.person.toLowerCase() === n.toLowerCase()));
  const kind = h('select', {}, [['me', 'Me'], ['adult', 'An adult I’m bringing, here with me now'], ['child', 'A child under 18']].filter(([k]) => first ? k !== 'adult' : k !== 'me').map(([k, l]) => h('option', { value: k }, l)));
  const child = h('input', { maxLength: 80, autocomplete: 'off', value: first ? '' : open[0] || '' }), signer = h('input', { required: true, maxLength: 80, autocomplete: first ? 'name' : 'off', className: 'signature' }), agree = h('input', { type: 'checkbox', required: true }), age = h('input', { type: 'checkbox', required: true });
  const childField = field('The child’s full name', child), ageWords = h('span', {}), nameLabel = field('Type your full name to sign', signer);
  const swap = () => { const c = kind.value === 'child'; childField.hidden = !c; child.required = c; ageWords.textContent = c ? 'I’m this child’s parent or legal guardian' : 'I’m 18 or older'; nameLabel.querySelector('span')?.replaceChildren(kind.value === 'adult' ? 'They type their full name to sign' : 'Type your full name to sign'); };
  kind.addEventListener('change', swap);
  swap();
  sheet('Sign the waiver', h('div', { className: 'legalese', tabIndex: 0, role: 'region', 'aria-label': 'The waiver' }, w.body), h('form', { className: 'stack', onsubmit: busy(async () => {
    await act('sign', { kind: kind.value, person: child.value, signer: signer.value, agree: agree.checked, adult: kind.value !== 'child' && age.checked, guardian: kind.value === 'child' && age.checked, version: w.version });
    closeSheets();
    const next = get(), left = next.waiver?.left ?? 0;
    sheet('Signed', h('p', {}, left ? `${plural(left, 'more person').replace('persons', 'people')} in your group still ${left === 1 ? 'needs' : 'need'} to sign.` : 'That’s everyone. You’re ready to go.'),
      left > 0 && h('button', { className: 'primary', onclick: () => { closeSheets(); signSheet({ act, get }); } }, 'Sign the next one'), h('button', { onclick: () => myCopy(next) }, 'Save a copy'), h('button', { onclick: closeSheets }, 'Done'));
  }) }, field('Who is this for?', kind), childField, h('label', { className: 'check' }, age, ageWords), h('label', { className: 'check' }, agree, h('span', {}, 'I’ve read it and I agree', h('small', {}, 'Typing the name below counts as a signature.'))), nameLabel, h('p', { className: 'fine' }, 'The host gets the name, the time, your account email and these exact words.'), h('button', { className: 'primary' }, icon('pencil'), 'Sign it')));
}
const myCopy = (e) => save(`${e.name} waiver`, [e.name, ...e.waiver.mine.map(receipt), e.waiver.body].join('\n\n-----\n\n'));
// The panel on the invite.
export function waiverPanel({ act, get }) {
  const e = get(), w = e.waiver;
  if (!w || e.me?.rsvp !== 'yes') return null;
  if (w.left) return h('section', { className: 'panel' }, h('h2', {}, 'Sign the waiver'), h('p', {}, w.mine.length ? `${plural(w.left, 'more person').replace('persons', 'people')} in your group still ${w.left === 1 ? 'needs' : 'need'} to sign.` : e.guests.length && e.me.plus ? 'The host needs one from each of you before check-in.' : 'The host needs this before you check in.'), h('button', { className: 'primary', onclick: () => signSheet({ act, get }) }, icon('pencil'), 'Read and sign'));
  return h('p', { className: 'signed' }, icon('check'), h('span', {}, `Waiver signed ${day(w.mine.at(-1).at)}`), h('button', { className: 'mini quiet', onclick: () => myCopy(e) }, 'Save a copy'));
}
