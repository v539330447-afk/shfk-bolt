import { useCallback, useRef, useState } from 'react';

export interface UndoEntry {
  label: string;
  revert: () => Promise<void> | void;
  undo: () => Promise<void> | void;
}

const UNDO_MS = 60_000;

/** Плашка «Отменить» после действия (по умолчанию на 1 минуту). */
export function useUndo(ms: number = UNDO_MS) {
  const [entry, setEntry] = useState<UndoEntry | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = useCallback((next: UndoEntry) => {
    if (timer.current) clearTimeout(timer.current);
    setEntry(next);
    timer.current = setTimeout(() => setEntry(null), ms);
  }, [ms]);

  const undo = useCallback(async () => {
    if (!entry) return;
    if (timer.current) clearTimeout(timer.current);
    setEntry(null);
    await entry.undo();
  }, [entry]);

  const bar = entry ? (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-sm pl-4 pr-2 py-2 rounded-xl shadow-lg flex items-center gap-3">
      <span className="max-w-[60vw] truncate">{entry.label}</span>
      <button
        onClick={undo}
        className="bg-white text-slate-900 font-semibold rounded-lg px-3 py-1.5 text-xs"
      >
        Отменить
      </button>
    </div>
  ) : null;

  return { push, bar };
}
