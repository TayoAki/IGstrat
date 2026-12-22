// The contact page, and the owner's side of it on /stats.
import { api, busy, field, go, h, hero, sheet, closeSheets, swap, tabs, toast } from './ui.js';
import { plural } from './live.js';
import { legal } from './profile.js';

export function contactPage() {
  const email = h('input', { type: 'email', required: true, maxLength: 254, autocomplete: 'email' }), body = h('textarea', { required: true, maxLength: 2000, rows: 6 });
  swap([hero('park', { title: 'Talk to us.', sub: 'Questions, problems, or anything about your data.' }),
    h('form', { className: 'panel stack', onsubmit: busy(async () => { await api('/contact', { body: { email: email.value, body: body.value } }); swap([hero('park', { title: 'Got it.', sub: 'We’ll answer by email.' }), h('button', { className: 'primary', onclick: () => go('/') }, 'Go to home'), tabs('')], false); }) },
      field('Your email', email, 'So we can answer.'), field('Your message', body), h('button', { className: 'primary' }, 'Send it')),
    h('p', { className: 'fine' }, 'To report a race or club, open it and tap “Report this listing”. In an emergency, call your local emergency number.'), legal(), tabs('')], false);
}

export async function deskPanel(headers) {
  const box = h('div', { className: 'stack' });
  const draw = (d) => box.replaceChildren(h('h2', {}, 'Messages to you'), ...(d.messages.length ? d.messages.map((m) => h('section', { className: 'panel' }, h('p', { style: 'white-space:pre-line;overflow-wrap:anywhere' }, m.body), h('p', { className: 'fine' }, `${m.email} · ${new Date(m.at).toLocaleString()}`),
    h('a', { className: 'button', href: `mailto:${encodeURIComponent(m.email).replace('%40', '@')}` }, 'Answer by email'), h('button', { onclick: busy(async () => draw(await api('/admin/done', { headers, body: { id: m.id } }))) }, 'Mark as done'))) : [h('p', {}, 'None waiting.')]),
  h('h2', {}, 'Email everyone'), h('p', {}, !d.mail ? 'Email isn’t set up yet. The README says how.' : !d.canNews ? 'Reminders and codes are being sent. News emails also need a postal address by law, so add POSTAL_ADDRESS.' : `Goes to ${plural(d.readers, 'person').replace('persons', 'people')} who agreed and confirmed their email.${d.waiting ? ` ${plural(d.waiting, 'email')} waiting to go out.` : ''}`),
  d.canNews && h('button', { onclick: () => write(d) }, 'Write an email'), ...d.news.map((n) => h('p', { className: 'fine' }, `${n.subject} · ${n.people} sent · ${new Date(n.at).toLocaleDateString()}`)));
  function write(d) {
    const subject = h('input', { required: true, maxLength: 120 }), body = h('textarea', { required: true, maxLength: 8000, rows: 10 }), test = h('input', { type: 'email', maxLength: 254 });
    const form = h('form', { className: 'stack', onsubmit: busy(async () => {
      const msg = { subject: subject.value, body: body.value };
      if (test.value) { await api('/admin/news', { headers, body: { ...msg, test: test.value } }); test.value = ''; return toast('Test sent. Check it, then send it to everyone.'); }
      sheet(`Send “${msg.subject}” to ${plural(d.readers, 'person').replace('persons', 'people')}?`, h('p', {}, 'You can’t take it back.'), h('button', { className: 'primary', onclick: busy(async () => { const r = await api('/admin/news', { headers, body: msg }); closeSheets(); toast(`On its way to ${r.people}.`); draw(await api('/admin/desk', { headers })); }) }, 'Send it'), h('button', { onclick: (e) => e.currentTarget.closest('dialog').close() }, 'Not yet'));
    }) }, field('Subject', subject), field('Email', body, 'Leave a blank line between paragraphs. We add the link to turn emails off, and your address.'), field('Send a test first to', test, 'Fill this in to send only yourself a copy.'), h('button', { className: 'primary' }, 'Send'));
    sheet('Write an email', form);
  }
  draw(await api('/admin/desk', { headers }));
  return box;
}
