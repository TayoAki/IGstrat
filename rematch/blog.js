// Pages made to be read and found by search: the blog, the privacy page and the terms. Plain HTML, no scripts.
const POSTS = [
  { slug: 'plan-a-5k-with-friends', title: 'How to plan a 5K with friends', date: '2026-12-22', photo: 'park', about: 'A short plan for a park 5K: the course, permission, safety and race day.', body: `
<p>A 5K is 3.1 miles. The running is the easy part. For up to about 25 people you know, one to three weeks is enough time to plan it.</p>
<h2>Pick the course</h2>
<ul><li>Choose a park path or track with a wide start and few road crossings.</li><li>Check for parking, toilets and phone signal at the start.</li><li>Measure it with a running watch or map app, and tell people it’s approximate.</li><li>Walk it the week before. Look for potholes, roots and blind corners.</li></ul>
<h2>Ask before you announce</h2>
<p>Call the park office and ask: “What do you need for a run of about 20 people on this date?” Many parks want a permit above a certain group size. Get the answer in writing.</p>
<h2>Plan for a bad moment</h2>
<ul><li>Write down the exact address an ambulance would need.</li><li>Bring a first-aid kit and a charged phone. Have someone there who knows CPR.</li><li>Ask one person to stay behind the last runner, so nobody is left out there.</li><li>If you hear thunder, get everyone into a building or a closed car. The National Weather Service says to <a href="https://www.weather.gov/safety/lightning-tips">wait 30 minutes after the last thunder</a>.</li></ul>
<h2>On the day</h2>
<ul><li>Have water at the start and finish.</li><li>Tell everyone the turns, the hazards and who to call.</li><li>Count people out and count them back in.</li></ul>
<p>Inviting strangers, charging money or using a road makes it a public race. That needs much more: permits, insurance, medical cover and months of lead time.</p>` },
  { slug: 'cross-country-scoring', title: 'How cross country scoring works', date: '2026-12-22', photo: 'xc', about: 'Lowest score wins. Here is how five runners add up to a team score, with an example.', body: `
<p>In cross country, your place is your points. First place scores 1, second scores 2, and so on. Each team adds up its first five runners, and the <strong>lowest</strong> total wins.</p>
<h2>An example</h2>
<table><thead><tr><th>Team</th><th>Places of the first five</th><th>Score</th></tr></thead><tbody><tr><td>Eastside</td><td>1, 4, 5, 8, 9</td><td>27</td></tr><tr><td>River High</td><td>2, 3, 6, 7, 10</td><td>28</td></tr></tbody></table>
<p>Eastside wins by one point. The fifth runner matters as much as the first.</p>
<h2>Sixth and seventh runners</h2>
<p>A team’s sixth and seventh runners don’t add points, but they still take a place. If they beat another team’s scorers, that team’s score goes up. This is called displacing.</p>
<h2>Ties and small teams</h2>
<p>If two teams tie, a common rule compares their sixth runners. The better one wins. Runners without a full team still get their own place and time, but they’re left out of the team scoring.</p>
<h2>Racing with fewer people?</h2>
<p>Score three runners instead of five. Rematch lets you choose, and adds up the teams as people finish.</p>` },
  { slug: 'field-day-for-adults', title: 'A field day for grown-ups', date: '2026-12-22', photo: 'tug', about: 'Five games, simple points and a plan that keeps two hours moving.', body: `
<p>You need a park, two teams and about two hours. Everything here works with cheap gear.</p>
<h2>Five games that work</h2>
<ul><li><strong>Relay:</strong> four short legs. Pass a stick, a sock or a spoon.</li><li><strong>Sack race:</strong> old pillowcases are fine.</li><li><strong>Egg and spoon:</strong> it levels out the fast people.</li><li><strong>Water balloon toss:</strong> take a step back after each catch.</li><li><strong>Tug of war:</strong> save it for last. Use a thick rope on grass, and never wrap it around a hand.</li></ul>
<h2>Keep the points simple</h2>
<p>With two teams, give 2 points for a win and 1 for second. Add them up after each game so people always know the score.</p>
<h2>Make it easy to join in</h2>
<ul><li>Let people choose their games. Someone has to keep score and take photos.</li><li>Pick at least one game that isn’t about speed.</li><li>Ask about allergies before you plan the food.</li><li>Bring water, shade and a first-aid kit.</li></ul>` },
  { slug: 'start-a-run-club', title: 'How to start a run club people come back to', date: '2026-12-22', photo: 'run', about: 'Same day, same time, same place. The rest is making new people feel welcome.', body: `
<p>You don’t need to be fast to start a run club. You need to show up at the same place every week.</p>
<h2>Decide three things</h2>
<ul><li><strong>When:</strong> one day and one time. Don’t move it around.</li><li><strong>Where:</strong> somewhere easy to find, with a place to talk afterwards.</li><li><strong>How far:</strong> an easy loop with a shorter option.</li></ul>
<h2>Look after new people</h2>
<ul><li>Say hello first, and learn names.</li><li>Offer pace groups, and include a walk.</li><li>Put someone friendly at the back of every group.</li><li>Tell people the route before you leave.</li></ul>
<h2>Give people a reason to return</h2>
<p>Count runs, not speed. Someone’s tenth run deserves as much noise as someone’s best time. Post when you skip a week, so nobody turns up alone.</p>
<h2>Before it grows</h2>
<p>Ask the park about group limits. For a bigger club, ask about insurance too. Running associations such as the <a href="https://www.rrca.org/membership/">RRCA</a> have club memberships.</p>` },
];
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const privacy = (contact, mailer) => `<h1>Privacy and cookies</h1><p class="fine">Last changed ${day('2026-12-22')}. Rematch is in beta.</p>
<h2>What we keep</h2><ul>
<li><strong>Your account:</strong> name, email, phone if you add it, photo if you add it, and whether you agreed to our emails.</li>
<li><strong>What you do here:</strong> races, times, scores, invites you answer, clubs, streaks, awards, comments and any extra guests you name.</li>
<li><strong>Signed waivers:</strong> if a host asks for one, the names you type, the time, your account email and the words you signed. The host can download them. They’re kept as the host’s record, even if you leave the event or delete your account. They go when the host deletes the event.</li>
<li><strong>GPS distance:</strong> only if you turn it on for a race, or allow location in our app. Your phone works out how far you went and sends us that number. Your route stays on your phone. Anyone who can see the race can see the number.</li>
<li><strong>Messages you send us:</strong> your email and message, for up to 180 days.</li>
<li><strong>Emergency contacts:</strong> only for public events. Only you and the event’s host can see yours, and it’s erased 30 days after the event.</li>
<li><strong>Reminders:</strong> if you turn them on, the address your browser gives us to reach that phone.</li>
<li><strong>Your internet address:</strong> held briefly in memory to stop abuse, not saved in our database. Our hosting company may keep its own logs.</li></ul>
<h2>Who sees what</h2><ul>
<li>Your email and phone are never shown to other guests or hosts.</li>
<li>Anyone with a link to a private race, invite, club, streak or board can see the names on it. Races and boards also show times and scores.</li>
<li>Public events and clubs show their name, city, time, place and how many people are in. Names show only after you join.</li>
<li>Your profile shows your name and photo. Results show only if you turn that on.</li>
<li>We don’t sell your information or share it for ads. “Near me” sends your rough location, to about a kilometer, for that search only. We don’t save it. Railway hosts Rematch. ${mailer} sends our emails, when email is on. Your browser’s maker delivers reminders. In the app, Expo and then Apple or Google deliver nudges.</li></ul>
<h2>Cookies</h2><p>Rematch sets no cookies. It saves a few things in your browser’s own storage: your sign-in, your races, your name and that you closed our notice. The app needs these to work. There are no ad or tracking tools.</p>
<h2>Emails</h2><p>We send three kinds. <strong>Codes</strong> confirm your address or sign you in. <strong>Updates</strong> about races, clubs and streaks you joined go out when your phone can’t get messages, and only after you confirm your address. <strong>News and tips</strong> go only to people who agreed. You can turn off the last two from any email, or under You.</p><p>For news, in the US making an account means you agree, and the form says so. Elsewhere you tick a box.</p>
<h2>Your choices</h2><ul><li>Change your name, email, phone or photo under You.</li><li>Delete your account there too. That erases your email, phone and photo. Your name and times stay in races you ran, because other people’s results depend on them. A host can remove them.</li><li>Rematch isn’t for children under 13.</li></ul>
<h2>Contact</h2><p>${contact ? `Email <a href="mailto:${esc(contact)}">${esc(contact)}</a>.` : '<a href="/contact">Send us a message</a> and we’ll answer by email.'}</p>`;
const terms = (contact) => `<h1>Terms</h1><p class="fine">Last changed ${day('2026-12-22')}. Rematch is in beta.</p>
<h2>The short version</h2><p>Rematch helps people organize their own races, events and clubs. The host runs the event. We don’t organize, check, supervise or insure any of them.</p>
<h2>If you take part</h2><ul><li>Running, racing and training can cause injury or death. Decide for yourself whether you’re fit to take part, and ask a doctor if you’re unsure.</li><li>Challenges here are general ideas, not medical or coaching advice.</li><li>You must be 13 or older to have an account. If you’re under 18, a parent or guardian must agree to you taking part.</li></ul>
<h2>If you host</h2><ul><li>You’re responsible for your event, including permission, permits, insurance, safety and first aid.</li><li>Only make an event public if you’re allowed to hold it there.</li><li>Use guests’ details, including emergency contacts, only for the event.</li></ul>
<h2>Waivers</h2><p>Hosts can ask you to sign a waiver here. It’s between you and the host. We store it, but we didn’t write it for your event, and we don’t promise a court will accept it. Hosts should have a lawyer check theirs.</p>
<h2>Results</h2><p>Times come from people tapping their phones, and GPS distances from racers’ own phones. They’re for fun, not official records or prize money.</p>
<h2>Fair use</h2><ul><li>Use your own name and email.</li><li>Don’t post anything illegal, hateful, false or unsafe, and don’t send spam.</li><li>We can hide or remove listings and accounts that break these rules.</li></ul>
<h2>The beta</h2><p>Rematch is free for now. Things may break, change or be lost, so keep your own copy of anything important.</p>
<h2>Contact</h2><p>${contact ? `Email <a href="mailto:${esc(contact)}">${esc(contact)}</a>.` : '<a href="/contact">Send us a message</a> and we’ll answer by email.'}</p>`;

export function makePages({ site = '', contact = '', css = '/style.css', mailer = 'Resend' }) {
  const shell = (path, title, about, main, photo = 'park') => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${esc(title)}</title><meta name="description" content="${esc(about)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="${site}/img/og-${photo}.jpg?v=2"><meta name="twitter:card" content="summary_large_image">${site ? `<link rel="canonical" href="${site}${path}">` : ''}<meta name="theme-color" content="#0c0e0d"><link rel="icon" type="image/png" href="/icon-180.png"><link rel="stylesheet" href="${css}"></head><body><main class="read"><nav class="readnav"><a class="mark" href="/">Rematch</a><a href="/blog">Blog</a><a href="/find">Find a race</a></nav>${main}<footer class="fine legal"><a href="/blog">Blog</a><a href="/privacy">Privacy and cookies</a><a href="/terms">Terms</a><a href="/contact">Contact</a></footer></main></body></html>`;
  // Built on request, because it needs a person's own link.
  const emailOff = (state, kind) => shell('/email-off', 'Email settings | Rematch', 'Turn Rematch emails off.', state === 'ask' ? `<h1>Turn off these emails?</h1><p>${kind === 'news' ? 'You won’t get news and tips from us any more.' : 'You won’t get emails when your plans change. Messages on your phone keep working.'}</p><form method="post"><button class="primary">Turn them off</button></form>` : state === 'done' ? '<h1>Done.</h1><p>Those emails are off. You can turn them back on under You.</p>' : '<h1>That link didn’t work.</h1><p>Open Rematch, tap You, and turn emails off in Settings.</p>').replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex">');
  const pages = new Map([
    ['/blog', shell('/blog', 'Rematch blog', 'Plain guides to planning races, field days and run clubs.', `<h1>Plan it well.</h1><p>Plain guides to races, field days and run clubs.</p>${POSTS.map((p) => `<a class="card" href="/blog/${p.slug}"><img class="photo" loading="lazy" src="/img/${p.photo}-s.webp?v=3" alt=""><strong>${p.title}</strong><span>${p.about}</span></a>`).join('')}`)],
    ['/privacy', shell('/privacy', 'Privacy and cookies | Rematch', 'What Rematch keeps, who sees it and how to delete it.', privacy(contact, mailer))],
    ['/terms', shell('/terms', 'Terms | Rematch', 'The rules for using Rematch.', terms(contact))],
    ...POSTS.map((p) => [`/blog/${p.slug}`, shell(`/blog/${p.slug}`, `${p.title} | Rematch`, p.about, `<article><img class="cover" fetchpriority="high" src="/img/${p.photo}.webp?v=3" alt=""><h1>${p.title}</h1><p class="fine">${day(p.date)}</p>${p.body}</article><a class="primary button" href="/plan">Plan yours</a>`, p.photo)]),
  ]);
  return {
    emailOff,
    get: (path) => pages.get(path),
    robots: () => `User-agent: *\nDisallow: /api/\n${site ? `Sitemap: ${site}/sitemap.xml\n` : ''}`,
    sitemap: () => `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/find', ...pages.keys()].map((p) => `<url><loc>${site}${p}</loc></url>`).join('')}</urlset>`,
  };
}
