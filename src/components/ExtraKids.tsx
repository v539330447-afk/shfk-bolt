import { useMemo, useState } from 'react';
import Avatar from '@/components/Avatar';
import { useUndo } from '@/components/UndoBar';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { ExtraStatus, Student } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { ENTRY_LABELS, type CoachEntry } from '@/lib/coachEntry';

export type ExtraViewer = 'director' | 'coach';

interface Props {
  data: AppData;
  viewer: ExtraViewer;
  /** Вход тренера (coach1..3, guest1..3); для директора не нужен. */
  entry: CoachEntry | null;
  /** Номер группы тренера (1..3) или null для гостей/директора. */
  coachGroup: number | null;
}

const STATUS_LABEL: Record<ExtraStatus, string> = {
  new: 'Новая заявка',
  confirmed: 'Назначен',
  done: 'Состоялся',
  no_show: 'Не состоялся',
  cancelled: 'Отменён',
  pending_reschedule: 'Перенос',
  sick: 'Заболел',
};

const STATUS_CLS: Record<ExtraStatus, string> = {
  new: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-blue-100 text-blue-700',
  done: 'bg-emerald-100 text-emerald-700',
  no_show: 'bg-slate-200 text-slate-600',
  cancelled: 'bg-rose-100 text-rose-700',
  pending_reschedule: 'bg-purple-100 text-purple-700',
  sick: 'bg-sky-100 text-sky-700',
};

const NEXT_STATUS: { id: ExtraStatus; label: string; cls: string }[] = [
  { id: 'done', label: 'Состоялся', cls: 'bg-emerald-500 text-white' },
  { id: 'sick', label: 'Заболел', cls: 'bg-sky-500 text-white' },
  { id: 'no_show', label: 'Не состоялся', cls: 'bg-slate-500 text-white' },
  { id: 'cancelled', label: 'Отменён', cls: 'bg-rose-100 text-rose-700' },
];

/** Вкладка «Дети на подкатке»: только ученики extra_only, статусы подкаток и заметка. */
export default function ExtraKids({ data, viewer, entry, coachGroup }: Props) {
  const [noteFor, setNoteFor] = useState<Student | null>(null);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const { push: pushUndo, bar: undoBar } = useUndo();

  const names = [
    data.settings?.coach1 || 'Тренер 1',
    data.settings?.coach2 || 'Тренер 2',
    data.settings?.coach3 || 'Тренер 3',
  ];

  const kids = useMemo(() => data.students.filter((s) => s.extra_only), [data.students]);

  const rows = useMemo(() => {
    return kids.map((kid) => {
      let kidExtras = data.extras.filter((e) => e.student_id === kid.id);
      if (viewer === 'coach') {
        // Тренер видит только своих: подкатки на его номер или на его вход
        kidExtras = kidExtras.filter((e) => e.coach_no === coachGroup);
      } else {
        // Директор видит все, «свои» (coach_no 0) тоже
        kidExtras = kidExtras;
      }
      kidExtras.sort((a, b) => b.requested_date.localeCompare(a.requested_date));
      const nearest = kidExtras.find((e) => e.status === 'confirmed' || e.status === 'pending_reschedule')
        ?? kidExtras.find((e) => e.status === 'new') ?? kidExtras[0] ?? null;
      return { kid, nearest, count: kidExtras.length };
    });
  }, [kids, data.extras, viewer, coachGroup]);

  async function saveNote(kid: Student) {
    const text = noteText.trim();
    setBusy(true);
    const { error } = await supabase.from('students').update({ extra_note: text }).eq('id', kid.id);
    setBusy(false);
    if (error) {
      console.error('note save failed', error);
      alert('Не удалось сохранить заметку: ' + error.message);
      return;
    }
    setNoteFor(null);
    await data.refresh();
    pushUndo({
      label: `Заметка: ${kid.name}`,
      revert: async () => {},
      undo: async () => {
        await supabase.from('students').update({ extra_note: kid.extra_note }).eq('id', kid.id);
        await data.refresh();
      },
    });
  }

  async function setStatus(extraId: string, status: ExtraStatus, prev: ExtraStatus, label: string, revertCounters: () => Promise<void>, applyCounters: () => Promise<void>) {
    setBusy(true);
    const { error } = await supabase.from('extra_requests').update({ status }).eq('id', extraId);
    if (error) {
      setBusy(false);
      console.error('extra status failed', error);
      alert('Не удалось изменить статус: ' + error.message);
      return;
    }
    await applyCounters();
    await data.refresh();
    setBusy(false);
    pushUndo({
      label,
      revert: async () => {},
      undo: async () => {
        await supabase.from('extra_requests').update({ status: prev }).eq('id', extraId);
        await revertCounters();
        await data.refresh();
      },
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-sky-700 bg-sky-50 border border-sky-100 rounded-xl px-3 py-2">
        Дети, которые ходят только на подкатки. В групповых журналах их нет.
      </p>

      {rows.length === 0 && (
        <p className="text-center text-sm text-slate-400 bg-white rounded-2xl border border-slate-200 p-6">Таких детей пока нет. Создайте их при назначении подкатки.</p>
      )}

      {rows.map(({ kid, nearest }) => {
        const nearestExtra = nearest;
        return (
          <div key={kid.id} className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center gap-3 mb-2">
              <Avatar url={kid.photo_url} name={kid.name} size={42} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900 truncate">{kid.name}</p>
                <p className="text-xs text-slate-500">
                  {nearestExtra
                    ? <>Ближайшая: {formatDate(nearestExtra.requested_date)} {nearestExtra.requested_time || '—'} · <span className={`font-semibold px-1.5 py-0.5 rounded ${STATUS_CLS[nearestExtra.status]}`}>{STATUS_LABEL[nearestExtra.status]}</span></>
                    : 'Подкаток не назначено'}
                </p>
              </div>
              <button onClick={() => { setNoteFor(kid); setNoteText(kid.extra_note); }} className="flex-shrink-0 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                Заметка
              </button>
            </div>
            {kid.extra_note && <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">«{kid.extra_note}»</p>}

            {nearestExtra && viewer !== 'parent' && (
              <div className="flex flex-wrap gap-2 mt-3">
                {NEXT_STATUS.filter((b) => b.id !== nearestExtra.status).map((b) => (
                  <button
                    key={b.id}
                    disabled={busy}
                    onClick={() => {
                      const prev = nearestExtra.status;
                      void setStatus(
                        nearestExtra.id, b.id, prev,
                        `${kid.name} · ${STATUS_LABEL[b.id]}`,
                        async () => {},
                        async () => {},
                      );
                    }}
                    className={`flex-1 min-w-[110px] py-2 rounded-xl text-xs font-semibold disabled:opacity-40 ${b.cls}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {noteFor && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setNoteFor(null)} />
          <div className="relative bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5">
            <h2 className="font-bold text-slate-900 mb-1">Заметка — {noteFor.name}</h2>
            <p className="text-xs text-slate-400 mb-3">Видят тренер и директор.</p>
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              rows={3}
              placeholder="Что отрабатывать, самочувствие, пожелания..."
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm resize-none"
            />
            <button onClick={() => saveNote(noteFor)} disabled={busy} className="w-full mt-3 bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40">
              {busy ? 'Сохранение...' : 'Сохранить заметку'}
            </button>
            <button onClick={() => setNoteFor(null)} className="w-full mt-2 text-slate-500 text-sm py-2">Закрыть</button>
          </div>
        </div>
      )}
      {undoBar}
    </div>
  );
}
