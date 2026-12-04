import { tours } from './tour-registry';
import type { TourId } from './tour-registry';

type TourPreference = {
  invited: true;
  completed: boolean;
};

const sessionFallback = new Map<string, TourPreference>();

export function preferenceKey(userId: number, tourId: TourId, version = tours[tourId].version) {
  return `sigad:tour:${userId}:${tourId}:v${version}`;
}

export function readPreference(key: string): TourPreference | undefined {
  const fallback = sessionFallback.get(key);

  if (fallback) return fallback;

  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');

    if (
      stored &&
      typeof stored === 'object' &&
      'invited' in stored &&
      stored.invited === true &&
      'completed' in stored &&
      typeof stored.completed === 'boolean'
    ) {
      return { invited: true, completed: stored.completed };
    }
  } catch {
    return undefined;
  }
}

export function recordPreference(key: string, completed = false) {
  const preference: TourPreference = { invited: true, completed: completed || readPreference(key)?.completed === true };

  try {
    window.localStorage.setItem(key, JSON.stringify(preference));
    sessionFallback.delete(key);
  } catch {
    sessionFallback.set(key, preference);
  }
}
