/** What the website's server sends. */
export type RaceType = 'run' | 'xc' | 'trail' | 'track' | 'walk' | 'mud' | 'tri' | 'fitness' | 'relay';
export type Rsvp = 'yes' | 'maybe' | 'no';

export type Home = {
  invites: { code: string; name: string; kind: string; cover: string; starts: number; tz: string; status: string; race: string | null; host: boolean; rsvp: Rsvp | null; going: number }[];
  races: { code: string; name: string; type: string; starts: number | null; status: RaceStatus; made: number; host: boolean; racers: number; ms: number | null }[];
  streaks: ChallengeRow[];
};
/** One of your challenges, in a line. `me` is null when you set it up but aren't doing it. */
export type ChallengeRow = {
  code: string; name: string; days: number; tasks: number; host: boolean; people: number;
  me: { start: string; date: string; remind: string | null; begun: boolean; day: number; streak: number; left: number; done: boolean; finished: boolean } | null;
};

/** `reachable` means the website can send them a nudge. */
export type Member = { id: number; name: string; day: number; streak: number; best: number; missed: number; finished: boolean; done: boolean; left: number; reachable: boolean; begun: boolean };
export type Challenge = {
  host: boolean; code: string; name: string; days: number; start: string; tasks: string[]; rule: 'restart' | 'continue'; members: Member[]; locked: boolean;
  /** Days are written like "2027-01-09". `late` is yesterday, while it can still be ticked. */
  me: { id: number; name: string; start: string; today: string; cells: ('did' | 'miss' | 'now')[]; ticks: number[]; late: { day: string; ticks: number[] } | null; remind: string | null; friends: boolean; nudged: number[] } | null;
};

export type Face = { code: string; pic: number | null };
export type Guest = { id: number; name: string; face?: Face; rsvp: Rsvp; plus: number; names: string[]; pace: string | null; team: number | null; here: boolean; host: boolean };
export type Post = { id: number; body: string; loud: boolean; at: number; guest: number | null; name: string | null };
export type Invite = {
  host: boolean; code: string; kind: string; name: string; cover: string; starts: number; tz: string; place: string; hidden: boolean; details: string; cap: number | null;
  groups: string[]; legs: string[]; status: string; going: number; club: { code: string; name: string } | null; race: { code: string; status: RaceStatus } | null;
  by: string | null; public: boolean; city: string;
  /** You've answered yes or maybe, or you're the host. Until then the guests, the chat and the race stay hidden. */
  inside: boolean;
  guests: Guest[]; posts: Post[];
  safety: { address: string; lead: string; phone: string; aed: string; shelter: string; number: string } | null;
  waiver: { body: string; version: string; mine: { person: string }[]; left: number } | null;
  teams: { name: string; points: number }[];
  me: { id: number; name: string; rsvp: Rsvp; plus: number; names: string[]; pace: string | null; team: number | null; here: boolean; sos: boolean } | null;
};

export type RaceStatus = 'open' | 'running' | 'done';
/** `dnf` is set when someone didn't finish. */
export type Entry = { id: number; bib: number; name: string; squad: string | null; ms: number | null; splits: number[]; dnf: boolean; gps: number | null };
export type Race = {
  now: number; host: boolean; code: string; name: string; type: RaceType | 'custom'; legs: string[]; squads: string[]; score: number; details: string; place: string;
  starts: number | null; status: RaceStatus; startAt: number | null; next: string | null; invite: string | null; entries: Entry[];
};

export type Me = {
  code: string; name: string; email: string; phone: string; news: boolean; mail: boolean; confirmed: boolean; alerts: boolean;
  bests: { label: string; ms: number; at: number; code: string }[];
  races: { code: string; name: string; type: string; at: number; ms: number; place: number; of: number }[];
  totals: { races: number; wins: number; runs: number };
};
