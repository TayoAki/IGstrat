// The built-in rotation. kind: 'time' (seconds, lower wins), 'reps' or 'metres' (higher wins).
const c = (title, details, kind) => ({ title, details, kind });

export const NONE = [
  c('The Countdown', '50 squats, 40 lunges, 30 sit-ups, 20 push-ups, 10 burpees. In that order, as fast as you can with good form.', 'time'),
  c('Five-minute burpees', 'As many burpees as you can in 5 minutes. Chest to the floor every rep.', 'reps'),
  c('Squat ladder', '10 squats and 2 burpees, then 20 and 4, then 30 and 6.', 'time'),
  c('Seven-minute lunges', 'Alternating lunges for 7 minutes. Back knee touches down, stand tall. Count every lunge.', 'reps'),
  c('Triple fifteen', '3 rounds: 15 push-ups, 15 sit-ups, 15 squats.', 'time'),
  c('Bear crawl relay', '5 rounds: 10 m bear crawl, 10 squats, 10 mountain climbers each side.', 'time'),
  c('Push-up minutes', '3 rounds: 1 minute of push-ups, 1 minute of rest. Knees are fine, just mark it scaled. Add up all 3.', 'reps'),
  c('Eighty-metre burpees', '80 m of burpee broad jumps. Two feet together on every jump.', 'time'),
  c('Ten-minute circuit', 'As many reps as you can in 10 minutes: 10 squats, 8 lunges, 6 push-ups, 4 burpees, repeat.', 'reps'),
  c('Sit-up sprint', '100 sit-ups. Every time you stop, do 5 squats before you start again.', 'time'),
  c('Run and squat', '3 rounds: 400 m run, 30 squats.', 'time'),
];
export const GYM = [
  c('SkiErg 1,000 m', '1,000 m on the SkiErg. Pick your damper before you start.', 'time'),
  c('Wall ball hundred', '100 wall balls. Hips below knees, hit the target every rep.', 'time'),
  c('Ten-minute row', 'How far can you row in 10 minutes?', 'metres'),
  c('Carry and lunge', '3 rounds: 50 m farmers carry, 20 lunges holding one of the weights.', 'time'),
  c('Row and burpee', '3 rounds: 250 m row, 10 burpees over the rower.', 'time'),
  c('Four-minute wall balls', 'As many wall balls as you can in 4 minutes.', 'reps'),
  c('Sled there and back', '4 x 25 m sled push at a weight you can keep moving. Rest whenever you like, the clock keeps going.', 'time'),
  c('Kettlebell five', 'As many kettlebell swings as you can in 5 minutes. Put it down before your form goes.', 'reps'),
  c('Half and half', '500 m SkiErg, 500 m row, 50 wall balls.', 'time'),
  c('Five-minute ski', 'How far can you go on the SkiErg in 5 minutes?', 'metres'),
  c('Sandbag lunges', '100 m of sandbag lunges. The bag stays on both shoulders.', 'time'),
];
export const POOLS = { none: NONE, gym: GYM.flatMap((g, i) => [g, NONE[i]]) };
