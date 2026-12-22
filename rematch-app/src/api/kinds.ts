import { coursesFor } from '@site/courses';
import { isRace, isRun, RACES } from '@site/races';

/** The website's kinds of race, minus field days, which are planned there. */
export const KINDS: Record<string, { label: string; name: string; details: string; cover: string }> = {
  ...Object.fromEntries(Object.entries(RACES).map(([k, r]) => [k, { ...r, cover: k }])),
  field: { label: 'Field day', name: 'Field day', details: '', cover: 'field' },
  other: { label: 'Anything', name: 'Hangout', details: '', cover: 'picnic' },
};
export const PLANNABLE = ['run', 'xc', 'trail', 'track', 'walk', 'mud', 'tri', 'fitness', 'relay', 'other'] as const;
export const COVERS = ['run', 'crew', 'park', 'trail', 'xc', 'track', 'walk', 'mud', 'tri', 'fitness', 'gym', 'relay', 'finish', 'win', 'picnic', 'tug', 'field'] as const;
export const kindOf = (kind: string) => KINDS[kind] ?? { label: 'Race', name: 'Our race', details: '', cover: 'crew' };
export const groupAsk = (kind: string) => (kind === 'xc' ? 'Which team?' : 'How are you doing it?');
export { coursesFor, isRace, isRun };
