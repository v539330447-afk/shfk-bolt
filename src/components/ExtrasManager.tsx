import { useMemo, useState } from 'react';
import { CalendarPlus, Dumbbell } from 'lucide-react';
import Avatar from '@/components/Avatar';
import Modal from '@/components/Modal';
import { useUndo } from '@/components/UndoBar';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { ExtraRequest, ExtraStatus, Student } from '@/lib/types';
import { formatDate, formatMoney, generateAccessCode, todayISO } from '@/lib/utils';

export type Viewer = 'director' | 'coach' | 'parent';

interface Props {
  data: AppData;
  viewer: Viewer;
  /** For coach: his coach number (1..3); director: 0. */
  coachNo: number | null;
  /** Parent role: fixed student. */
  student?: Student | null;
}

export const EXTRA_STATUS_LABEL: Record<ExtraStatus, string> = {
  new: 'Новая заявка',
  confirmed: 'Назначен',
  done: 'Проведён',
  no_show: 'Не состоялся',
  cancelled: 'Отменён',
  pending_reschedule: 'Ожидает подтверждения',
};

const STATUS_CLS: Record<ExtraStatus, string> = {
  new: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-blue-100 text-blue-700',
  done: 'bg-emerald-100 text-emerald-700',
  no_show: 'bg-slate-200 text-slate-600',
  cancelled: 'bg-rose-100 text-rose-700',
  pending_reschedule: 'bg-purple-100 text-purple-700',
};

/** Активный подкаток: начисляет долг/списывает только в статусе done. */
export function isBilled(e: ExtraRequest): boolean {
  return e.status === 'done';
}

function priceOfExtra(data: AppData, duration: number): number {
  const s = data.settings;
  if (!s) return 0;
  const d = duration || 60;
  return d <= 30 ? s.price_extra30 : d <= 45 ? s.price_extra45 : s.price_extra60;
}

export default function ExtrasManager({ data, viewer, coachNo, student = null }: Props) {
  const [filter, setFilter] = useState<'mine' | 0 | 1 | 2 | 3 | 'all'>(viewer === 'director' ? 'mine' : 'all');
  const [assignOpen, setAssignOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [moveFor, setMoveFor] = useState<ExtraRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const { push: pushUndo, bar: undoBar } = useUndo();

  const coachNames = [
    data.settings?.coach1 || 'Тренер 1',
    data.settings?.coach2 || 'Тренер 2',
    data.settings?.coach3 || 'Тренер 3',
  ];

  function coachLabel(n: number | null): string {
    if (n == null) return '—';
    if (n === 0) return 'Директор';
    return coachNames[n - 1] ?? `Тренер ${n}`;
  }

  const visible = useMemo(() => {
    let base = data.extras;
    if (viewer === 'parent' && student) {
      base = base.filter((e) => e.student_id === student.id);
    } else if (viewer === 'coach') {
      // Тренер видит свои (по номеру) подкатки; подкатки директора — нет
      base = base.filter((e) => e.coach_no === coachNo);
    } else {
      // Директор: фильтр «Мои» = coach_no 0; «Все» = все
      if (filter === 'mine') base = base.filter((e) => e.coach_no === 0);
      else if (filter !== 'all') base = base.filter((e) => e.coach_no === filter);
    }
    return base.sort((a, b) => b.requested_date.localeCompare(a.requested_date));
  }, [data.extras, viewer, coachNo, student, filter]);

  const debt = visible
    .filter((e) => e.status === 'done' && !e.paid && viewer === 'parent')
    .reduce((s, e) => s + priceOfExtra(data, e.duration), 0);

  async function setStatus(e: ExtraRequest, status: ExtraStatus) {
    const prev = { ...e };
    setBusy(true);
    const { error } = await supabase.from('extra_requests').update({ status }).eq('id', e.id);
    setBusy(false);
    if (error) {
      console.error('extra status failed', error);
      alert('Не удалось изменить статус: ' + error.message);
      return;
    }
    // Долг/счётчик ученика пересчитывается только для проведённого
    if (status === 'done' && prev.status !== 'done') {
      const s = data.students.find((st) => st.id === e.student_id);
      if (s) {
        await supabase.from('students').update({ extra_count: s.extra_count + 1, extra_paid: false }).eq('id', s.id);
      }
    }
    await data.refresh();
    pushUndo({
      label: `${studentName(e)} · ${EXTRA_STATUS_LABEL[status]}`,
      revert: async () => {},
      undo: async () => {
        const { error: err } = await supabase.from('extra_requests').update({ status: prev.status }).eq('id', prev.id);
        if (!err && status === 'done' && prev.status !== 'done') {
          const s = data.students.find((st) => st.id === e.student_id);
          if (s) {
            await supabase.from('students').update({ extra_count: Math.max(0, s.extra_count), extra_paid: s.extra_paid }).eq('id', s.id);
          }
        }
        await data.refresh();
      },
    });
  }

  function studentName(e: ExtraRequest): string {
    return data.students.find((s) => s.id === e.student_id)?.name ?? 'Ученик';
  }

  async function decideReschedule(e: ExtraRequest, approve: boolean) {
    if (!e.reschedule_date || !e.reschedule_time) return;
    setBusy(true);
    if (approve) {
      const { error } = await supabase.from('extra_requests').update({
        requested_date: e.reschedule_date,
        requested_time: e.reschedule_time,
        status: 'confirmed',
        reschedule_date: null,
        reschedule_time: null,
        reschedule_comment: '',
        reschedule_by: null,
        reschedule_status: null,
      }).eq('id', e.id);
      if (error) {
        setBusy(false);
        alert('Не удалось подтвердить перенос: ' + error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('extra_requests').update({
        status: 'confirmed',
        reschedule_date: null,
        reschedule_time: null,
        reschedule_comment: '',
        reschedule_by: null,
        reschedule_status: 'declined',
      }).eq('id', e.id);
      if (error) {
        setBusy(false);
        alert('Не удалось отклонить перенос: ' + error.message);
        return;
      }
    }
    setBusy(false);
    await data.refresh();
    pushUndo({
      label: approve ? `Перенос подтверждён: ${studentName(e)}` : `Перенос отклонён: ${studentName(e)}`,
      revert: async () => {},
      undo: async () => {
        await supabase.from('extra_requests').update({
          requested_date: e.requested_date,
          requested_time: e.requested_time,
          status: 'pending_reschedule',
          reschedule_date: e.reschedule_date,
          reschedule_time: e.reschedule_time,
          reschedule_comment: e.reschedule_comment,
          reschedule_by: e.reschedule_by,
          reschedule_status: 'pending',
        }).eq('id', e.id);
        await data.refresh();
      },
    });
  }

  return (
    <div className="space-y-4">
      {/* Фильтр директора */}
      {viewer === 'director' && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(['mine', 1, 2, 3, 'all'] as const).map((f) => (
            <button
              key={String(f)}
              onClick={() => setFilter(f)}
              className={`flex-shrink-0 px-3.5 py-2 rounded-xl text-sm font-medium ${
                filter === f ? 'bg-sky-600 text-white' : 'bg-white border border-sky-100 text-sky-700'
              }`}
            >
              {f === 'mine' ? 'Мои' : f === 'all' ? 'Все' : coachNames[f - 1]}
            </button>
          ))}
        </div>
      )}

      {/* Кнопка назначения / запроса */}
      {viewer !== 'parent' ? (
        <button
          onClick={() => setAssignOpen(true)}
          className="w-full bg-amber-500 active:bg-amber-600 text-slate-900 font-semibold rounded-2xl py-3.5 flex items-center justify-center gap-2 shadow-md"
        >
          <CalendarPlus size={19} /> Назначить подкатку
        </button>
      ) : (
        <button
          onClick={() => setRequestOpen(true)}
          className="w-full bg-amber-500 active:bg-amber-600 text-slate-900 font-semibold rounded-2xl py-3.5 flex items-center justify-center gap-2 shadow-md"
        >
          <CalendarPlus size={19} /> Запросить подкатку
        </button>
      )}

      {viewer === 'parent' && debt > 0 && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4">
          <p className="font-semibold">Требуется оплата: {formatMoney(debt)}</p>
          <p className="text-sm">За проведённые подкатки.</p>
        </div>
      )}

      {/* Список */}
      <div className="space-y-3">
        {visible.length === 0 && (
          <p className="text-center text-sm text-slate-400 bg-white rounded-2xl border border-slate-200 p-6">Подкаток нет.</p>
        )}
        {visible.map((e) => {
          const s = data.students.find((st) => st.id === e.student_id);
          const pendingIncoming = e.status === 'pending_reschedule' && e.reschedule_by !== viewer;
          const pendingMine = e.status === 'pending_reschedule' && e.reschedule_by === viewer;
          return (
            <div key={e.id} className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center gap-3 mb-2">
                <Avatar url={s?.photo_url ?? null} name={s?.name ?? '?'} size={40} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{s?.name ?? 'Ученик'}</p>
                  <p className="text-xs text-slate-500">{formatDate(e.requested_date)} в {e.requested_time || '—'} · {e.duration ?? 60} мин · {coachLabel(e.coach_no)}</p>
                </div>
                <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${STATUS_CLS[e.status]}`}>
                  {EXTRA_STATUS_LABEL[e.status]}
                </span>
              </div>

              {e.comment && e.status !== 'pending_reschedule' && <p className="text-xs text-slate-500">«{e.comment}»</p>}

              {pendingMine && (
                <p className="text-xs text-purple-700 bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 mt-2">
                  Отправлен запрос на перенос на {formatDate(e.reschedule_date ?? '')} {e.reschedule_time}. Ожидаем подтверждение.
                </p>
              )}
              {pendingIncoming && (
                <div className="text-xs bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 mt-2">
                  <p className="text-purple-900 font-medium">
                    Запрос на перенос: {formatDate(e.reschedule_date ?? '')} {e.reschedule_time} ({e.reschedule_by === 'parent' ? 'от родителя' : e.reschedule_by === 'coach' ? 'от тренера' : 'от директора'})
                  </p>
                  {e.reschedule_comment && <p className="text-purple-700 mt-0.5">«{e.reschedule_comment}»</p>}
                  <div className="flex gap-2 mt-2">
                    <button onClick={() => decideReschedule(e, true)} disabled={busy} className="flex-1 bg-emerald-500 text-white font-semibold rounded-lg py-1.5 disabled:opacity-40">Подтвердить</button>
                    <button onClick={() => decideReschedule(e, false)} disabled={busy} className="flex-1 bg-slate-100 text-slate-700 font-semibold rounded-lg py-1.5 disabled:opacity-40">Отклонить</button>
                  </div>
                </div>
              )}

              {e.status === 'done' && (
                <p className={`text-xs font-semibold mt-2 ${e.paid ? 'text-emerald-600' : 'text-red-600'}`}>
                  {e.paid ? 'Оплачено' : `Не оплачено · ${formatMoney(priceOfExtra(data, e.duration))}`}
                </p>
              )}

              {/* Действия */}
              <div className="flex flex-wrap gap-2 mt-3">
                {(viewer !== 'parent' && (e.status === 'new' || e.status === 'confirmed')) && (
                  <button onClick={() => setStatus(e, 'done')} disabled={busy} className="flex-1 min-w-[120px] py-2 rounded-xl bg-emerald-500 text-white text-sm font-semibold">
                    <Dumbbell size={14} className="inline mr-1" /> Проведён
                  </button>
                )}
                {(viewer !== 'parent' && (e.status === 'new' || e.status === 'confirmed')) && (
                  <button onClick={() => setStatus(e, 'no_show')} disabled={busy} className="flex-1 min-w-[120px] py-2 rounded-xl bg-slate-500 text-white text-sm font-semibold">
                    Не состоялся
                  </button>
                )}
                {(e.status === 'new' || e.status === 'confirmed') && (
                  <button onClick={() => setStatus(e, 'cancelled')} disabled={busy} className="flex-1 min-w-[100px] py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-sm font-semibold">
                    Отменить занятие
                  </button>
                )}
                {(e.status === 'confirmed' || e.status === 'pending_reschedule') && (
                  <button onClick={() => setMoveFor(e)} disabled={busy} className="flex-1 min-w-[100px] py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-sm font-semibold">
                    Перенести
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Назначение подкатки */}
      {assignOpen && (
        <AssignModal
          data={data}
          viewer={viewer}
          coachNo={coachNo}
          student={student}
          onClose={() => setAssignOpen(false)}
          pushUndo={pushUndo}
        />
      )}

      {/* Запрос родителя */}
      {requestOpen && (
        <RequestModal
          data={data}
          student={student}
          onClose={() => setRequestOpen(false)}
          pushUndo={pushUndo}
        />
      )}

      {/* Перенос */}
      {moveFor && (
        <MoveModal
          data={data}
          entry={moveFor}
          viewer={viewer}
          onClose={() => setMoveFor(null)}
          pushUndo={pushUndo}
        />
      )}

      {undoBar}
    </div>
  );
}

function RequestModal({ data, student, onClose, pushUndo }: {
  data: AppData;
  student: Student | null;
  onClose: () => void;
  pushUndo: (e: { label: string; revert: () => Promise<void> | void; undo: () => Promise<void> | void }) => void;
}) {
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('18:00');
  const [duration, setDuration] = useState<30 | 45 | 60>(60);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!student) return;
    setBusy(true);
    const { data: inserted, error } = await supabase.from('extra_requests').insert({
      student_id: student.id,
      requested_date: date,
      requested_time: time,
      duration,
      comment,
      status: 'new',
    }).select();
    setBusy(false);
    if (error) {
      console.error('extra request failed', error);
      alert('Заявку не удалось отправить: ' + error.message);
      return;
    }
    await data.refresh();
    pushUndo({
      label: `Заявка на подкатку: ${formatDate(date)} ${time}`,
      revert: async () => {},
      undo: async () => {
        if (inserted && inserted[0]) {
          await supabase.from('extra_requests').delete().eq('id', (inserted[0] as ExtraRequest).id);
          await data.refresh();
        }
      },
    });
    onClose();
  }

  return (
    <Modal open title="Запросить подкатку" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500">Дата
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-xs text-slate-500">Время
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
        </div>
        <div>
          <p className="text-sm text-slate-600 mb-1.5">Длительность</p>
          <div className="flex gap-2">
            {([30, 45, 60] as const).map((d) => (
              <button key={d} onClick={() => setDuration(d)} className={`flex-1 py-2 rounded-xl text-sm font-semibold ${duration === d ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{d} мин</button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="text-sm text-slate-600">Комментарий</span>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Что нужно отработать?" className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5 text-sm resize-none" />
        </label>
        <button onClick={submit} disabled={busy} className="w-full bg-amber-500 text-slate-900 font-semibold rounded-xl py-3 disabled:opacity-40">
          {busy ? 'Отправка...' : 'Отправить заявку'}
        </button>
      </div>
    </Modal>
  );
}

function AssignModal({ data, viewer, coachNo, student, onClose, pushUndo }: {
  data: AppData;
  viewer: Viewer;
  coachNo: number | null;
  student: Student | null;
  onClose: () => void;
  pushUndo: (e: { label: string; revert: () => Promise<void> | void; undo: () => Promise<void> | void }) => void;
}) {
  const candidates = viewer === 'parent' && student
    ? [student]
    : data.students;
  const [studentId, setStudentId] = useState(viewer === 'parent' && student ? student.id : '');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('18:00');
  const [duration, setDuration] = useState<30 | 45 | 60>(60);
  const [coachPick, setCoachPick] = useState<number>(viewer === 'coach' ? (coachNo ?? 1) : 0);
  const [busy, setBusy] = useState(false);
  const [newOnly, setNewOnly] = useState(false);
  const [newName, setNewName] = useState('');

  const coachNames = [
    data.settings?.coach1 || 'Тренер 1',
    data.settings?.coach2 || 'Тренер 2',
    data.settings?.coach3 || 'Тренер 3',
  ];

  async function assign() {
    setBusy(true);
    try {
      let targetId = studentId;
      const createdStudent = newOnly && newName.trim() && viewer !== 'parent';
      if (createdStudent) {
        // Ученик «только на подкатки»: без группы, в журналы не входит
        const { data: created, error: stErr } = await supabase.from('students').insert({
          name: newName.trim(),
          access_code: generateAccessCode(),
          group_no: 1,
          sub_type: 'none',
          balance: 0,
          extra_only: true,
        }).select();
        if (stErr) throw stErr;
        if (!created || !created[0]) throw new Error('Ученик не создан');
        targetId = (created[0] as Student).id;
      }
      if (!targetId) throw new Error('Выберите ученика');
      const assignedCoach = viewer === 'director' ? coachPick : (coachNo ?? 1);
      const { data: inserted, error } = await supabase.from('extra_requests').insert({
        student_id: targetId,
        requested_date: date,
        requested_time: time,
        duration,
        comment: viewer === 'director' ? 'Назначено директором' : 'Назначено тренером',
        status: 'confirmed',
        coach_no: assignedCoach,
      }).select();
      if (error) throw error;
      await data.refresh();
      const s = data.students.find((st) => st.id === targetId);
      const label = createdStudent ? newName.trim() : (s?.name ?? 'Ученик');
      pushUndo({
        label: `Подкатка: ${label} ${formatDate(date)} ${time}`,
        revert: async () => {},
        undo: async () => {
          if (inserted && inserted[0]) {
            await supabase.from('extra_requests').delete().eq('id', (inserted[0] as ExtraRequest).id);
          }
          if (createdStudent && inserted && inserted[0]) {
            await supabase.from('students').delete().eq('id', targetId);
          }
          await data.refresh();
        },
      });
      onClose();
    } catch (e) {
      console.error('assign extra failed', e);
      alert('Не удалось назначить подкатку: ' + (e instanceof Error ? e.message : 'неизвестная ошибка'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Назначить подкатку" onClose={onClose}>
      <div className="space-y-4">
        {viewer !== 'parent' && (
          <div className="space-y-2">
            {!newOnly && (
              <div>
                <label className="text-sm text-slate-600">Ученик</label>
                <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5 text-sm">
                  <option value="">Выберите ученика</option>
                  {candidates.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}{s.extra_only ? ' · только подкатки' : ''}</option>
                  ))}
                </select>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={newOnly} onChange={(e) => setNewOnly(e.target.checked)} className="w-4 h-4 accent-amber-500" />
              Новый ученик (только на подкатки, без группы)
            </label>
            {newOnly && (
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Имя ученика" className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500">Дата
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-xs text-slate-500">Время
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
        </div>
        <div>
          <p className="text-sm text-slate-600 mb-1.5">Длительность</p>
          <div className="flex gap-2">
            {([30, 45, 60] as const).map((d) => (
              <button key={d} onClick={() => setDuration(d)} className={`flex-1 py-2 rounded-xl text-sm font-semibold ${duration === d ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{d} мин</button>
            ))}
          </div>
        </div>
        {viewer === 'director' && (
          <div>
            <p className="text-sm text-slate-600 mb-1.5">Тренер</p>
            <div className="flex gap-2 flex-wrap">
              <button onClick={() => setCoachPick(0)} className={`px-3 py-2 rounded-xl text-sm font-semibold ${coachPick === 0 ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>Директор (себе)</button>
              {coachNames.map((n, i) => (
                <button key={n} onClick={() => setCoachPick(i + 1)} className={`px-3 py-2 rounded-xl text-sm font-semibold ${coachPick === i + 1 ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{n}</button>
              ))}
            </div>
            {coachPick === 0 && <p className="text-[11px] text-slate-400 mt-1">Подкатку увидит только директор.</p>}
          </div>
        )}
        <button onClick={assign} disabled={busy || (!newOnly && !studentId) || (newOnly && !newName.trim())} className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40">
          {busy ? 'Сохранение...' : 'Назначить'}
        </button>
      </div>
    </Modal>
  );
}

function MoveModal({ data, entry, viewer, onClose, pushUndo }: {
  data: AppData;
  entry: ExtraRequest;
  viewer: Viewer;
  onClose: () => void;
  pushUndo: (e: { label: string; revert: () => Promise<void> | void; undo: () => Promise<void> | void }) => void;
}) {
  const [date, setDate] = useState(entry.reschedule_date ?? entry.requested_date);
  const [time, setTime] = useState(entry.reschedule_time || entry.requested_time || '18:00');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  async function move() {
    setBusy(true);
    const { error } = await supabase.from('extra_requests').update({
      status: 'pending_reschedule',
      reschedule_date: date,
      reschedule_time: time,
      reschedule_comment: comment,
      reschedule_by: viewer,
      reschedule_status: 'pending',
    }).eq('id', entry.id);
    setBusy(false);
    if (error) {
      console.error('reschedule failed', error);
      alert('Не удалось отправить запрос на перенос: ' + error.message);
      return;
    }
    await data.refresh();
    pushUndo({
      label: `Запрос на перенос отправлен`,
      revert: async () => {},
      undo: async () => {
        await supabase.from('extra_requests').update({
          status: entry.status,
          reschedule_date: null,
          reschedule_time: null,
          reschedule_comment: '',
          reschedule_by: null,
          reschedule_status: null,
        }).eq('id', entry.id);
        await data.refresh();
      },
    });
    onClose();
  }

  return (
    <Modal open title="Перенести подкатку" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500">Новая дата
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-xs text-slate-500">Время
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
        </div>
        <label className="block">
          <span className="text-sm text-slate-600">Комментарий</span>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Причина переноса" className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5 text-sm resize-none" />
        </label>
        <button onClick={move} disabled={busy} className="w-full bg-blue-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40">
          {busy ? 'Отправка...' : 'Отправить запрос на перенос'}
        </button>
      </div>
    </Modal>
  );
}
