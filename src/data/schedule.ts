import { weeks, type Problem, type Week } from './plan';
import { theoryFor } from './theory';
import { readingFor } from './reading';

// Working schedule: office is 2–11 PM on weekdays.
// Weekdays: 10:30 AM–1:00 PM (theory + DSA). Weekends: the long sessions (learning, building, contest).

export type Block = {
  id: string;
  start: string;
  end: string;
  kind: 'dsa' | 'learn' | 'build' | 'review' | 'break' | 'job';
  title: string;
  detail?: string;
  items?: string[];
  links?: { label: string; url: string; tag?: string }[];
  problems?: Problem[];
  resKey?: string;
};

const jobTask = (w: Week) =>
  w.month === 1 ? 'LinkedIn: connect with 3 engineers at target companies'
    : w.month === 2 ? 'LinkedIn: 1 post about what you built this week'
    : w.month === 3 ? '5 referral messages or applications'
    : 'Follow up on every open application';

export function blocksFor(weekIdx: number, dayIdx: number): Block[] {
  const w = weeks[weekIdx];
  const id = (s: string) => `w${w.n}d${dayIdx}-${s}`;
  const days = w.days;

  // Monday–Friday: 2 hours before office.
  if (dayIdx < 5) {
    const d = days[dayIdx];
    const th = theoryFor(weekIdx, dayIdx);
    return [
      ...(th ? [{ id: id('theory'), start: '10:30', end: '11:00', kind: 'learn' as const, title: `Theory · ${th.area}`, detail: th.topic, resKey: th.res }] : []),
      { id: id('rev'), start: '11:00', end: '11:15', kind: 'review', title: 'Quick revision', detail: dayIdx === 0 ? `This week: ${w.concept}. Skim it if you didn’t on Sunday.` : 'Re-read yesterday’s notes; re-code 1 marked problem if time.', resKey: dayIdx === 0 ? w.conceptRes : undefined },
      d.dsa.length
        ? { id: id('dsa'), start: '11:15', end: '12:45', kind: 'dsa', title: 'DSA', problems: d.dsa, detail: '20 min alone per problem. Stuck? Read only the hint, then watch the video and re-code it yourself.' }
        : { id: id('dsa'), start: '11:15', end: '12:45', kind: 'dsa', title: 'DSA', detail: d.dsaTask },
      { id: id('notes'), start: '12:45', end: '13:00', kind: 'review', title: 'Notes', detail: 'One line per problem: pattern + trick. Mark anything you needed help with. Then lunch and office.' },
    ];
  }

  // Saturday: long session — Saturday's DSA, then the week's learning.
  if (dayIdx === 5) {
    const d = days[5];
    return [
      d.dsa.length
        ? { id: id('dsa'), start: '10:30', end: '12:00', kind: 'dsa', title: 'DSA', problems: d.dsa, detail: '20 min alone per problem, then compare with the video.' }
        : { id: id('dsa'), start: '10:30', end: '12:00', kind: 'dsa', title: 'DSA', detail: d.dsaTask },
      { id: id('learn1'), start: '12:00', end: '13:00', kind: 'learn', title: 'Learn', detail: days[0].learn, resKey: days[0].learnRes },
      { id: id('lunch'), start: '13:00', end: '14:00', kind: 'break', title: 'Lunch' },
      { id: id('learn2'), start: '14:00', end: '15:00', kind: 'learn', title: 'Learn', detail: days[1].learn, resKey: days[1].learnRes },
      { id: id('learn3'), start: '15:00', end: '16:00', kind: 'learn', title: 'Learn', detail: days[2].learn, resKey: days[2].learnRes },
      { id: id('break'), start: '16:00', end: '16:30', kind: 'break', title: 'Break / walk' },
      { id: id('build'), start: '16:30', end: '18:00', kind: 'build', title: 'Build', items: [days[0].build, days[1].build, days[2].build], detail: 'Finish the first one properly; the others are bonus if time.' },
      { id: id('job'), start: '18:00', end: '18:30', kind: 'job', title: 'Job search', detail: jobTask(w) },
    ];
  }

  // Sunday: contest, rest of the week's learning, revision, plan.
  return [
    { id: id('contest'), start: '10:30', end: '12:00', kind: 'dsa', title: 'Virtual contest', detail: 'Any past LeetCode Weekly Contest → “Virtual”. 4 problems, 90 minutes, no hints.', resKey: 'leetcode' },
    { id: id('upsolve'), start: '12:00', end: '12:30', kind: 'review', title: 'Upsolve', detail: 'Solve one contest problem you missed, with the editorial.' },
    { id: id('learn4'), start: '12:30', end: '13:30', kind: 'learn', title: 'Learn', detail: days[3].learn, resKey: days[3].learnRes },
    { id: id('lunch'), start: '13:30', end: '14:30', kind: 'break', title: 'Lunch' },
    { id: id('learn5'), start: '14:30', end: '15:30', kind: 'learn', title: 'Learn', detail: `${days[4].learn} · then ${days[5].learn}`, resKey: days[4].learnRes },
    { id: id('build'), start: '15:30', end: '16:30', kind: 'build', title: 'Build', items: [days[3].build, days[4].build, days[5].build], detail: 'Finish the first one properly; the others are bonus if time.' },
    { id: id('special'), start: '16:30', end: '17:30', kind: w.checkpoint ? 'review' : 'dsa', title: w.checkpoint ? 'Checkpoint test' : 'Week challenge + revision', detail: w.checkpoint ? `${w.sunday}: ${w.checkpoint.join(' · ')}` : `${w.sunday}. Then re-solve the week’s marked problems.` },
    { id: id('read'), start: '17:30', end: '18:15', kind: 'learn', title: 'Engineering blogs', detail: 'Read how real companies built it. For each post write 3 lines: the problem, the design, the trade-off.', links: readingFor(w.n).map((p) => ({ label: p.title, url: p.url, tag: `${p.source} · ${p.kind}` })) },
    { id: id('plan'), start: '18:15', end: '18:30', kind: 'job', title: 'Plan next week', detail: weekIdx + 1 < weeks.length ? `Next week: ${weeks[weekIdx + 1].title}. Watch the intro: ${weeks[weekIdx + 1].concept}.` : 'Plan the next 4 weeks around your gaps.', resKey: weekIdx + 1 < weeks.length ? weeks[weekIdx + 1].conceptRes : undefined },
  ];
}

export const DEFAULT_START = '2026-12-28'; // Monday after the Dec 19–28 trip

export function dayIndexFromDate(start: string, now = new Date()): number {
  const s = new Date(start + 'T00:00:00');
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((t.getTime() - s.getTime()) / 86400000);
}

export function dateFor(start: string, absDay: number): Date {
  const s = new Date(start + 'T00:00:00');
  s.setDate(s.getDate() + absDay);
  return s;
}

export const TOTAL_DAYS = weeks.length * 7;
