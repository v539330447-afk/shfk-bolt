import type { CoachEntry, Settings } from './types';

export const COACH_ENTRY_KEY = 'section-coach-entry';

export const ENTRY_LABELS: Record<CoachEntry, string> = {
  coach1: 'Тренер 1',
  coach2: 'Тренер 2',
  coach3: 'Тренер 3',
  guest1: 'Гость 1',
  guest2: 'Гость 2',
  guest3: 'Гость 3',
};

export const ALL_ENTRIES: CoachEntry[] = ['coach1', 'coach2', 'coach3', 'guest1', 'guest2', 'guest3'];

export function isCoachEntry(v: string | null): v is CoachEntry {
  return v != null && (ALL_ENTRIES as string[]).includes(v);
}

export function entryCode(settings: Settings | null, entry: CoachEntry): string {
  if (!settings) return '';
  return String(settings[entry] ?? '');
}

/** Основной тренер группы (1..3) — номер входа coach1/coach2/coach3 по умолчанию: 1→1, 2→2, 3→3 */
export function groupMainEntry(settings: Settings | null, groupNo: number): CoachEntry {
  if (!settings) return `coach${groupNo}` as CoachEntry;
  const n = groupNo === 1 ? settings.group_coach1 : groupNo === 2 ? settings.group_coach2 : settings.group_coach3;
  return `coach${Math.max(1, Math.min(3, n))}` as CoachEntry;
}

/** Ставка зарплаты для входа: ключи rate_own (свой день), rate_extra30/45/60, rate_ofp */
export function payRate(settings: Settings | null, entry: CoachEntry, key: string): number | null {
  const rates = settings?.pay_rates ?? {};
  const v = rates[`${entry}:${key}`];
  return typeof v === 'number' ? v : null;
}
