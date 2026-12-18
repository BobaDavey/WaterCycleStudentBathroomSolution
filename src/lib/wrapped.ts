// "Your breaks, Wrapped": pure, client-safe math and copy. No database access here.
import { classDateKey, effectiveTimeZone } from './time-zones';

export type WrappedCategory = 'restroom' | 'water' | 'combined';
export const WRAPPED_CATEGORIES: readonly WrappedCategory[] = ['restroom', 'water', 'combined'];
/** Forgotten "I'm Back" taps are capped so one bad trip cannot dominate a year. */
export const WRAPPED_TRIP_CAP_SECONDS = 30 * 60;

export interface WrappedStat { minutes: number; topPercent: number; }
export type WrappedTotals = Record<WrappedCategory, number>;
export interface WrappedTrip { studentId: string; classroomId: string; purpose: string | null; leftAt: string | Date; returnedAt: string | Date; }
export interface WrappedMember { studentId: string; classroomId: string; name?: string; }
export interface WrappedClass { id: string; timeZone: string | null; }

/** Calendar year and month of an instant in a class's own time zone. */
export function wrappedCalendar(now: Date, timeZone?: string | null): { year: number; month: number } {
 const [year, month] = classDateKey(now, effectiveTimeZone(timeZone)).split('-').map(Number);
 return { year, month };
}
/**
 * One-time exceptions: Wrapped for these years also stays up through the
 * following January. 2026's launched mid-December, so it runs through January 2027.
 * Every other year is December only.
 */
export const WRAPPED_JANUARY_EXTENSIONS: readonly number[] = [2026];
/** The Wrapped year being shown at this instant in a class's time zone, or null when none is in season. */
export function wrappedSeasonYear(now: Date, timeZone?: string | null): number | null {
 const { year, month } = wrappedCalendar(now, timeZone);
 if (month === 12) return year;
 if (month === 1 && WRAPPED_JANUARY_EXTENSIONS.includes(year - 1)) return year - 1;
 return null;
}
export function isWrappedSeason(now: Date, timeZone?: string | null): boolean {
 return wrappedSeasonYear(now, timeZone) !== null;
}

/** Seconds of one trip after the 30-minute cap; malformed negative durations count as zero. */
export function cappedTripSeconds(leftAt: string | Date, returnedAt: string | Date): number {
 const seconds = (new Date(returnedAt).getTime() - new Date(leftAt).getTime()) / 1000;
 if (!Number.isFinite(seconds)) return 0;
 return Math.min(WRAPPED_TRIP_CAP_SECONDS, Math.max(0, seconds));
}

/**
 * Per class, per approved student whole-minute totals for one calendar year.
 * Trips count toward the class they were taken in, in the year their departure
 * falls in using that class's time zone. Combined = restroom + water + any
 * legacy trips with no recorded purpose.
 */
export function classTotals(classes: WrappedClass[], members: WrappedMember[], trips: WrappedTrip[], year: number): Map<string, Map<string, WrappedTotals>> {
 const zones = new Map(classes.map(c => [c.id, effectiveTimeZone(c.timeZone)]));
 const seconds = new Map<string, Map<string, { restroom: number; water: number; other: number }>>();
 for (const c of classes) seconds.set(c.id, new Map());
 for (const m of members) seconds.get(m.classroomId)?.set(m.studentId, { restroom: 0, water: 0, other: 0 });
 for (const trip of trips) {
  const zone = zones.get(trip.classroomId);
  const bucket = seconds.get(trip.classroomId)?.get(trip.studentId);
  if (!zone || !bucket) continue; // Not an approved member of a class in scope.
  if (wrappedCalendar(new Date(trip.leftAt), zone).year !== year) continue;
  const value = cappedTripSeconds(trip.leftAt, trip.returnedAt);
  if (trip.purpose === 'restroom') bucket.restroom += value;
  else if (trip.purpose === 'water') bucket.water += value;
  else bucket.other += value;
 }
 const result = new Map<string, Map<string, WrappedTotals>>();
 for (const [classId, students] of seconds) {
  const totals = new Map<string, WrappedTotals>();
  for (const [studentId, s] of students) {
   const restroom = Math.round(s.restroom / 60), water = Math.round(s.water / 60);
   totals.set(studentId, { restroom, water, combined: restroom + water + Math.round(s.other / 60) });
  }
  result.set(classId, totals);
 }
 return result;
}

/**
 * More minutes = better rank (intentional). Ties share the better rank.
 * Top % = rank ÷ class size × 100, rounded up, minimum 1%. Zero minutes is always Top 100%.
 */
export function topPercent(minutes: number, classMinutes: readonly number[]): number {
 if (minutes <= 0 || classMinutes.length === 0) return 100;
 const rank = 1 + classMinutes.filter(value => value > minutes).length;
 return Math.min(100, Math.max(1, Math.ceil((rank / classMinutes.length) * 100)));
}
/** Plain average of per-class Top % values, rounded up, minimum 1%. */
export function averageTopPercent(values: readonly number[]): number {
 if (!values.length) return 100;
 return Math.min(100, Math.max(1, Math.ceil(values.reduce((sum, value) => sum + value, 0) / values.length)));
}

/** One student's story: minutes summed across classes, Top % averaged across classes. */
export function studentWrappedStats(studentId: string, totals: Map<string, Map<string, WrappedTotals>>): Record<WrappedCategory, WrappedStat> {
 const stats = {} as Record<WrappedCategory, WrappedStat>;
 for (const category of WRAPPED_CATEGORIES) {
  let minutes = 0; const percents: number[] = [];
  for (const students of totals.values()) {
   const mine = students.get(studentId);
   if (!mine) continue;
   minutes += mine[category];
   percents.push(topPercent(mine[category], [...students.values()].map(t => t[category])));
  }
  stats[category] = { minutes, topPercent: averageTopPercent(percents) };
 }
 return stats;
}

export interface RankedStudent { rank: number; studentId: string; name: string; minutes: number; }
/** Teacher leaderboard by combined minutes; ties share rank; stable by name. */
export function rankStudents(entries: { studentId: string; name: string; minutes: number }[]): RankedStudent[] {
 const sorted = [...entries].sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name) || a.studentId.localeCompare(b.studentId));
 return sorted.map(entry => ({ ...entry, rank: 1 + sorted.filter(other => other.minutes > entry.minutes).length }));
}

// ───────────────────────────── Copy ─────────────────────────────
export type WrappedTier = 'top10' | 'top25' | 'top50' | 'top75' | 'top100' | 'zero';
export function wrappedTier(minutes: number, top: number): WrappedTier {
 if (minutes <= 0) return 'zero';
 return top <= 10 ? 'top10' : top <= 25 ? 'top25' : top <= 50 ? 'top50' : top <= 75 ? 'top75' : 'top100';
}
export const WRAPPED_COPY = {
 studentBanner: { title: 'Your breaks, Wrapped is here 🎁', detail: 'Tap to see your year in hall passes.' },
 teacherBanner: { title: 'Your class\u2019s breaks, Wrapped 🎁', detail: 'See who\u2019s been living in the hallway.' },
 intro: (year: number) => ({ title: 'Your breaks, Wrapped.', lines: [`${year}. A whole year of \u2018I\u2019ll be right back.\u2019`, 'Let\u2019s see the receipts.'] }),
 headline: {
  restroom: (minutes: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} in the restroom.`,
  water: (minutes: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} at the water fountain.`,
  combined: (minutes: number) => `${minutes} total ${minutes === 1 ? 'minute' : 'minutes'} out of class.`,
 } satisfies Record<WrappedCategory, (minutes: number) => string>,
 jokes: {
  restroom: {
   top10: 'Legendary. At this point the restroom should be listed as your second classroom.',
   top25: 'Frequent flyer. The hall monitor has started waving at you.',
   top50: 'Your kidneys clocked in and did their job. Respect.',
   top75: 'Calm. Balanced. Homeostasis has entered the chat.',
   top100: 'Low-key and efficient. Your excretory system said \u2018I got this.\u2019',
   zero: 'Zero minutes. Either you\u2019re superhuman or you have a really good schedule.',
  },
  water: {
   top10: 'Absolute hydration icon. The fountain should name a button after you.',
   top25: 'Osmosis who? You ARE the concentration gradient.',
   top50: 'Solidly hydrated. Your cells are sending thank-you notes.',
   top75: 'Steady sipper. Not flashy, just doing the hydration thing.',
   top100: 'Quick and to the point. A water bottle might be your next big upgrade.',
   zero: 'Zero fountain trips. Your water bottle is clearly carrying the team.',
  },
  combined: {
   top10: 'Elite. Generational. Main character of the hallway.',
   top25: 'Certified side-quest enjoyer. The main storyline misses you.',
   top50: 'Perfect balance: in class enough to learn, out enough to stretch your legs.',
   top75: 'Model student with the occasional plot twist.',
   top100: 'You basically never left. Your seat has your outline in it.',
   zero: 'Zero minutes out. Not a single hall pass. Unreal commitment.',
  },
 } satisfies Record<WrappedCategory, Record<WrappedTier, string>>,
 outro: (year: number) => `That\u2019s a wrap on ${year}. Stay hydrated, and see you in class (mostly).`,
 teacherTotals: (minutes: number) => ({
  headline: `Your class spent ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} out this year.`,
  detail: `That\u2019s ${(minutes / 60).toFixed(1)} hours of \u2018can I go real quick?\u2019`,
 }),
 teacherRankingHeader: 'The Hall of Fame (Hallway Edition)',
 teacherChampion: (name: string, minutes: number) => `👑 ${name}: ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}. Hallway royalty.`,
} as const;
export function wrappedJoke(category: WrappedCategory, stat: WrappedStat): string {
 return WRAPPED_COPY.jokes[category][wrappedTier(stat.minutes, stat.topPercent)];
}
