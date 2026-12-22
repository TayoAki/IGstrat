// The website is plain JavaScript, so say what its shared files hold.
declare module '@site/races' {
  type Kind = { label: string; note: string; name: string; details: string };
  export const RACES: Record<string, Kind>;
  export const isRace: (kind: string) => boolean;
  export const isRun: (kind: string) => boolean;
  /** In km, or null when the words don't settle it. */
  export function distance(race: { type: string; name: string; details: string }): number | null;
  export function teamScores(entries: { id: number; bib: number; ms: number | null; squad: string | null }[], squads: string[], score: number): {
    table: { squad: string; places: number[]; points: number; rank: number }[];
    short: { squad: string; finished: number }[];
  };
  export function verdict(meters: number | null, km: number | null): { ok: boolean | null; words: string } | null;
}
declare module '@site/courses' {
  export function coursesFor(kind: string): [string, { kind: string; label: string; legs: string[] }][];
}
declare module '@site/consent' {
  export const optsInBySigningUp: (zone: string) => boolean;
  export const WORDS: { us: string; other: string; box: string };
}
