// What Coach Rewind says. Playful, never mean, and never about bodies or food.
const s = (n) => (n === 1 ? '' : 's');
const things = (n) => `${n} thing${s(n)}`;
const pick = (list, seed) => list[seed % list.length];

export const reminder = ({ name, day, left, total, streak, friend, seed }) => pick([
  ...(friend ? [
    [`${friend} is done for today`, `You have ${things(left)} left. Just saying.`],
    [`${friend} finished. You’re up`, `${things(left)} between you and a smug evening.`],
  ] : []),
  ...(left < total ? [
    [`${things(left)} left today`, 'You already did the hard part, which was starting.'],
    ['Don’t you dare press stop', `${things(left)} to go on day ${day}.`],
  ] : [
    [`Day ${day}. ${things(total)}`, 'None of them are ticking themselves. I checked.'],
    [`${name}, your list misses you`, `${things(total)}, zero ticks. Fix that?`],
  ]),
  ...(streak > 1 ? [[`${streak} days in a row`, `Tick off ${things(left)} and make it ${streak + 1}.`]] : []),
], seed);

export const lastCall = ({ day, left, streak, seed }) => (streak > 0 ? pick([
  [`Your ${streak}-day streak is sweating`, `${things(left)} to go before midnight. I’ll wait up.`],
  [`${streak} day${s(streak)}. Gone at midnight?`, `Not if you do ${things(left)} first.`],
  ['I am tapping my watch', `${things(left)} left to save your ${streak}-day streak.`],
], seed) : [`Day ${day} is still up for grabs`, `${things(left)} left. Midnight is the finish line.`]);

export const morning = ({ left }) => ['Rewind! Yesterday is still open', `Did it but forgot to tick it? ${things(left)} left, and you have until noon.`];
export const bye = ({ group }) => ['I’m pressing pause', `These reminders aren’t helping, so I’ll go quiet. ${group} is here whenever you want back in.`];
export const friendDone = ({ from, day, left }) => [`${from} finished day ${day}`, `You have ${things(left)} left. They can see that.`];
export const fullHouse = ({ group }) => ['Full house!', `Everyone in ${group} finished today. That’s rare. Enjoy it.`];
export const welcome = ({ time }) => ['Coach Rewind here!', time ? `I’ll check in at ${time}, but only if you’re not done.` : 'Your friends can nudge you now. Good luck.'];

// Nudges are picked from a list, so nobody can use them to send something nasty.
export const NUDGES = {
  wave: { label: 'Friendly', say: (from, left) => [`${from} is waving at you`, `${things(left)} left today. You’ve got this.`] },
  watch: { label: 'Impatient', say: (from, left) => [`${from} is tapping their foot`, `${things(left)} left. The group can’t celebrate without you.`] },
  drama: { label: 'Dramatic', say: (from, left) => [`${from} has started pacing`, `Only ${things(left)} can calm them down.`] },
};
