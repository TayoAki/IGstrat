// The daily lists people can start from. The phone app uses this file too.
export const PLANS = {
  hard: { label: '75-day', name: 'Our 75-day challenge', days: 75, rule: 'restart',
    tasks: ['45-minute workout', 'Second 45-minute workout, outside', 'Stick to my food plan, no alcohol', 'Drink a gallon (3.8 L) of water', 'Read 10 pages', 'Take a progress photo'] },
  easy: { label: '30-day easier', name: 'Our 30-day challenge', days: 30, rule: 'continue',
    tasks: ['Move for 30 minutes', 'Eat one home-cooked meal', 'Drink water with every meal', 'Read 10 pages'] },
  own: { label: 'Make my own', name: 'Our challenge', days: 21, rule: 'continue', tasks: ['Move for 20 minutes'] },
};
export const RULES = { restart: 'Back to day 1', continue: 'Keep going, the miss shows' };
// Said before anyone starts.
export const CAREFUL = {
  hard: 'This one is a lot: two workouts and a gallon of water every day. Spread the water out, and check with a doctor first if you have a health condition. Change anything under “Customize”.',
  other: 'General ideas, not medical advice. Pick things you can do every day.',
};

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Coach Rewind's mood and line for where you are today.
export function says(group, me, hour, startDay) {
  const friend = group.members.find((m) => m.id !== me.id && m.done);
  if (me.finished) return ['win', 'You did it. I’m not crying, frogs are always damp.'];
  if (!me.begun) return ['asleep', `We start ${startDay}. Wake me up then.`];
  if (me.done) return ['win', 'Done for today. Hit pause and put your feet up.'];
  if (hour >= 20) return ['watch', `${plural(me.left, 'thing')} left, and midnight is coming.`];
  if (friend) return ['watch', `${friend.name} is already done. ${plural(me.left, 'thing')} left for you.`];
  return ['happy', me.left < group.tasks.length ? `Look at you go! ${plural(me.left, 'thing')} left.` : `Day ${me.day}! Leg warmers on, let’s hop to it!`];
}
export const state = (group, m) => (m.finished ? 'Finished!' : !m.begun ? 'Starts soon' : m.done ? 'Done today' : m.left === group.tasks.length ? 'Not started today' : `${m.left} left today`);
export const NUDGES = [['wave', 'Friendly', 'is waving at you'], ['watch', 'Impatient', 'is tapping their foot'], ['drama', 'Dramatic', 'has started pacing']];
