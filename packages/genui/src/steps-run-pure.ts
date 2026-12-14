/**
 * The timeline of a `steps` list when it is played (PLAN-2026-11-16-genui-diagrams-simulator, M9):
 * steps run one after another; consecutive steps sharing a `par` value run together, and the next
 * one waits for all of them. Like the simulator's clock (`flow-run-pure.ts`), every state is a
 * function of time, so play, pause, reset and resume-after-reload are one number.
 */

export const STEP_MS = 700;

export interface StepsTimeline {
  start: number[];
  end: number[];
  total: number;
}

export function stepsTimeline(
  steps: { par?: string | number; ms?: number }[],
  delay = STEP_MS,
): StepsTimeline {
  const start: number[] = [];
  const end: number[] = [];
  let cursor = 0;
  let i = 0;
  while (i < steps.length) {
    const group = steps[i].par;
    let j = i + 1;
    if (group !== undefined && group !== '') while (j < steps.length && steps[j].par === group) j++;
    let groupEnd = cursor;
    for (let k = i; k < j; k++) {
      const duration = Math.max(150, steps[k].ms ?? delay);
      start[k] = cursor;
      end[k] = cursor + duration;
      groupEnd = Math.max(groupEnd, end[k]);
    }
    cursor = groupEnd;
    i = j;
  }
  return { start, end, total: cursor };
}

export type StepRunState = 'queued' | 'next' | 'running' | 'done';

/** Step `i`'s state at `t` ms into the run (`t < 0`: not started — the first group is "next"). */
export function stepStateAt(timeline: StepsTimeline, i: number, t: number): StepRunState {
  if (t >= timeline.end[i]) return 'done';
  if (t >= timeline.start[i] && t >= 0) return 'running';
  const next = t < 0 ? 0 : Math.min(...timeline.start.filter((s) => s > t));
  return timeline.start[i] === next ? 'next' : 'queued';
}

/** Old saved views stored how many steps had played; the run time that matches it. */
export function timeForPlayedCount(timeline: StepsTimeline, played: number): number {
  if (played <= 0) return -1;
  return timeline.end[Math.min(played, timeline.end.length) - 1] ?? -1;
}
