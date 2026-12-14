/**
 * A turn's real helper agents, as an interactive view's `steps` reads them (`source: "run"`).
 *
 * The genui core imports nothing from the app; this is the small shape the chat hands it. Each helper
 * is one delegated agent run in this turn: its key, its title, whether it is still working, and the
 * first line of what it returned.
 */

export interface RunHelper {
  key: string;
  title?: string;
  status: 'running' | 'done' | 'failed';
  preview?: string;
}

export interface RunActivity {
  helpers: RunHelper[];
  /** The turn is still running (a helper may yet start). */
  live: boolean;
}

export function helperStatus(raw: string): RunHelper['status'] {
  if (raw === 'running') return 'running';
  return /fail|error|cancel|expired/i.test(raw) ? 'failed' : 'done';
}

const normalise = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export interface StepBinding {
  state: 'done' | 'running' | 'failed' | 'next' | 'queued';
  /** The helper's own result, when it has one. */
  out?: string | undefined;
}

/**
 * Which helper each step follows: the one whose key or title names the step's agent, else the next
 * unclaimed helper in order. Steps no helper has reached are queued; the first of them is next while
 * the turn is live.
 */
export function bindSteps(
  steps: readonly { title: string; agent?: string }[],
  activity: RunActivity,
): StepBinding[] {
  const unclaimed = [...activity.helpers];
  const claimed: (RunHelper | undefined)[] = steps.map((step) => {
    const want = normalise(step.agent ?? '');
    if (!want) return undefined;
    const index = unclaimed.findIndex((helper) => {
      const names = [helper.key, helper.title ?? ''].map(normalise);
      return names.some((name) => name && (name.includes(want) || want.includes(name)));
    });
    return index >= 0 ? unclaimed.splice(index, 1)[0] : undefined;
  });
  const bound = claimed.map((helper) => helper ?? unclaimed.shift());
  let nextGiven = false;
  return bound.map((helper) => {
    if (helper) {
      if (helper.status === 'running') return { state: 'running' };
      return { state: helper.status === 'failed' ? 'failed' : 'done', out: helper.preview };
    }
    if (activity.live && !nextGiven && !bound.some((h) => h?.status === 'running')) {
      nextGiven = true;
      return { state: 'next' };
    }
    return { state: 'queued' };
  });
}
