import { isRace } from './races.js';

// The host's checklist. Used by the page and by the server, which reminds the host when something is due.
// Each row: id, smallest size that needs it (1 friends, 2 community, 3 public), days before, what, why, then who it is for: "race", "fun" (not a race) or a list of race types.
export const SIZES = {
  friends: { level: 1, label: 'Friends', note: 'People you know, up to about 25' },
  community: { level: 2, label: 'Club, school or work', note: 'About 25 to 150, no closed roads', lead: 60, warn: 'Permits and insurance often take 2 months or more. Check the park’s deadline first.' },
  public: { level: 3, label: 'Open to the public', note: 'Strangers, a fee, or a closed road', lead: 180, warn: 'Public races usually need 6 to 12 months. Check the city’s deadline before you promise this date.' },
};
const ALL = [
  ['size', 3, 180, 'Set the budget and a break-even price', 'Fixed costs ÷ paid runners + cost per runner. Plan for a low turnout.'],
  ['city', 3, 180, 'Talk to the city, police and fire', 'Ask what they need for this many people, and the deadline. Get it in writing.'],
  ['quotes', 3, 150, 'Get quotes for police, timing, toilets and medical', 'Prices vary a lot by city, so do this before you set a fee.'],
  ['measure', 3, 120, 'Get the course measured', 'Records and rankings need a certified course.', 'race'],
  ['timer', 3, 120, 'Book chip timing', 'Phones are fine for fun. Use a timing company for awards or prize money.', 'race'],
  ['permit', 2, 60, 'Get the park’s permit', 'Ask about group size, fees and what isn’t allowed.'],
  ['insurance', 2, 60, 'Sort out insurance', 'The park or city may want a certificate that names them. Don’t assume home insurance covers it.'],
  ['waiver', 2, 45, 'Have a waiver ready', 'For everyone, volunteers too. A parent signs for under-18s. Have a lawyer check it. This app doesn’t collect signatures.'],
  ['helpers', 2, 30, 'Find your helpers', 'Turns, crossings, water, check-in, finish and cleanup. Ask a few more than you need.'],
  ['medical', 2, 30, 'Arrange first aid', 'A trained person and an AED on site. Public races also need a plan with local EMS.'],
  ['neighbors', 3, 30, 'Tell the neighbors', 'Date, times, streets and a phone number.'],
  ['toilets', 2, 21, 'Check toilets and parking', 'Open and stocked near the start.'],
  ['place', 1, 14, 'Pick a safe place', 'Few road crossings, room at the start, phone signal, and an ambulance can get in.'],
  ['rules', 1, 14, 'Check the park’s group rules', 'Some parks want a permit even for small groups.'],
  ['roles', 2, 7, 'Send helpers their jobs', 'Where, when, what to do, who to call and when they can leave.'],
  ['walk', 1, 5, 'Walk the course', 'Look for holes, mud, blind corners and wrong turns. Measure it too.', 'race'],
  ['look', 1, 5, 'Look over the ground', 'Clear away sticks, glass and holes where people will run.', 'fun'],
  ['guard', 1, 21, 'Book a lifeguard, or skip the swim', 'Open water needs lifeguards, a boat and a water check. A pool or a run-bike-run is far easier.', ['tri']],
  ['bikes', 1, 14, 'Keep bikes away from traffic and runners', 'A closed loop or a quiet path. Everyone wears a helmet.', ['tri']],
  ['walls', 1, 7, 'Test every obstacle', 'Soft landings, no sharp edges, and a way around each one.', ['mud']],
  ['flags', 1, 2, 'Mark every turn', 'Flags, cones or chalk. In cross country, red means turn left, yellow means turn right and blue means straight on.', ['xc', 'trail']],
  ['signal', 1, 2, 'Plan for no phone signal', 'Leave the route with someone at home, and agree when to call for help.', ['trail']],
  ['smooth', 1, 5, 'Check the route is step-free', 'Curbs, gravel, steep hills, gates, and an accessible toilet and parking.', ['walk']],
  ['card', 1, 3, 'Fill in the safety card', 'Exact address, nearest AED, and who’s in charge.'],
  ['map', 1, 3, 'Tell people the way', 'Message the turns or a photo of the map.', 'race'],
  ['weather', 1, 1, 'Check the weather', 'Thunder, ice or dangerous heat? Move the date. Everyone gets a message.'],
  ['pack', 1, 1, 'Pack the bag', 'Water, cups, first-aid kit, charged phone, trash bags.'],
  ['brief', 1, 0, 'Brief everyone', 'The route, traffic, water, where help is. Walkers start at the back.'],
  ['sweep', 1, 0, 'Pick someone to go last', 'Nobody gets left out there.', 'race'],
  ['count', 1, 0, 'Count people out and back', 'Don’t pack up until the numbers match.'],
];
export const itemsFor = (kind, size) => ALL.filter(([, level, , , , only]) => level <= (SIZES[size]?.level ?? 0) && (!only || (Array.isArray(only) ? only.includes(kind) : (only === 'race') === isRace(kind))))
  .map(([id, , days, title, why]) => ({ id, days, title, why }));
