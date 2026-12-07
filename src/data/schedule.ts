import { weeks, type Day, type Problem, type Week } from './plan';

export type Mode = 'full' | 'notice';

export type Block = {
  id: string;
  start: string;
  end: string;
  kind: 'dsa' | 'learn' | 'build' | 'review' | 'break' | 'job';
  title: string;
  detail?: string;
  problems?: Problem[];
  resKey?: string;
};

const jobTask = (w: Week) =>
  w.month === 1 ? 'Daily log: tick today’s blocks; LinkedIn — connect with 2 engineers at target companies'
    : w.month === 2 ? 'Daily log; LinkedIn — 1 post or comment about what you built this week'
    : w.month === 3 ? 'Daily log; 2 referral messages or applications'
    : 'Daily log; follow up on every open application';

export function blocksFor(weekIdx: number, dayIdx: number, mode: Mode): Block[] {
  const w = weeks[weekIdx];
  const id = (s: string) => `w${w.n}d${dayIdx}-${s}`;

  if (dayIdx === 6) {
    // Sunday
    const b: Block[] = [
      { id: id('contest'), start: '10:30', end: '12:00', kind: 'dsa', title: 'Virtual contest', detail: 'Pick any past LeetCode Weekly Contest → “Virtual”. 4 problems, 90 minutes, no hints.', resKey: 'leetcode' },
      { id: id('upsolve'), start: '12:00', end: '13:00', kind: 'review', title: 'Upsolve', detail: 'Solve the contest problems you missed, with the editorial.' },
      { id: id('lunch'), start: '13:00', end: '14:00', kind: 'break', title: 'Lunch' },
      { id: id('special'), start: '14:00', end: '15:30', kind: w.checkpoint ? 'review' : 'dsa', title: w.checkpoint ? 'Checkpoint test' : 'Week challenge', detail: w.sunday },
      { id: id('revise'), start: '15:30', end: '16:30', kind: 'review', title: 'Weekly revision', detail: 'Re-solve every problem you marked this week, without looking.' },
      { id: id('plan'), start: '16:30', end: '17:00', kind: 'job', title: 'Plan next week', detail: 'Check progress, move unfinished items, rest the evening.' },
    ];
    return b;
  }

  const d: Day = w.days[dayIdx];
  const probs = d.dsa;
  const notice = mode === 'notice' && dayIdx < 5;

  const firstHalf = probs.length > 2 ? probs.slice(0, Math.ceil(probs.length / 2)) : probs.slice(0, 1);
  const secondHalf = probs.length > 2 ? probs.slice(Math.ceil(probs.length / 2)) : probs.slice(1);

  const dsaBlocks = (s1: string, e1: string, s2: string, e2: string): Block[] =>
    probs.length === 0
      ? [{ id: id('dsa'), start: s1, end: e2, kind: 'dsa', title: 'DSA', detail: d.dsaTask }]
      : [
          { id: id('dsa1'), start: s1, end: e1, kind: 'dsa', title: 'DSA · block 1', problems: firstHalf, detail: '20 min alone first. Stuck? Read only the hint, then code it yourself.' },
          { id: id('dsa2'), start: s2, end: e2, kind: 'dsa', title: 'DSA · block 2', problems: secondHalf, detail: 'Write time/space complexity as a comment. Mark anything you needed help with.' },
        ];

  if (notice) {
    return [
      { id: id('warm'), start: '10:30', end: '11:00', kind: 'review', title: 'Revision', detail: 'Re-solve 1–2 problems marked for revision, without looking.' },
      ...dsaBlocks('11:00', '12:00', '12:00', '13:00'),
      { id: id('notes'), start: '13:00', end: '13:30', kind: 'review', title: 'Notes', detail: 'One line per problem: pattern + the trick. Then leave for office.' },
      { id: id('weekend'), start: '—', end: '—', kind: 'learn', title: 'Moved to weekend', detail: `Learn: ${d.learn}. Build: ${d.build}.`, resKey: d.learnRes },
    ];
  }

  return [
    { id: id('warm'), start: '10:00', end: '10:30', kind: 'review', title: 'Warm-up revision', detail: 'Re-solve 1 problem marked for revision, without looking.' },
    { id: id('concept'), start: '10:30', end: '11:00', kind: 'learn', title: 'Concept', detail: w.concept, resKey: w.conceptRes },
    ...dsaBlocks('11:00', '12:00', '12:00', '13:00'),
    { id: id('lunch'), start: '13:00', end: '14:00', kind: 'break', title: 'Lunch' },
    { id: id('compare'), start: '14:00', end: '15:00', kind: 'dsa', title: 'Compare + re-attempt', detail: probs.length ? 'Watch the NeetCode video for each problem. Re-code any where your approach was worse.' : 'Review today’s set: re-code anything you got wrong.' },
    { id: id('notes'), start: '15:00', end: '15:30', kind: 'review', title: 'Notes', detail: 'One line per problem: pattern + the trick.' },
    { id: id('learn'), start: '15:30', end: '17:00', kind: 'learn', title: 'Learn', detail: d.learn, resKey: d.learnRes },
    { id: id('break2'), start: '17:00', end: '17:30', kind: 'break', title: 'Break / walk' },
    { id: id('build'), start: '17:30', end: '18:30', kind: 'build', title: 'Build', detail: d.build },
    { id: id('job'), start: '18:30', end: '19:00', kind: 'job', title: 'Job search + log', detail: jobTask(w) },
  ];
}

export const DEFAULT_START = '2026-12-14';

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
