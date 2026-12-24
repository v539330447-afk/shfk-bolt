import { useState } from 'react';
import { CalendarCheck, Check, Plus, Undo2, X } from 'lucide-react';
import Modal from '@/components/Modal';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { ScheduleSlot } from '@/lib/types';

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

interface Props {
  data: AppData;
}

export default function DirectorSchedule({ data }: Props) {
  const [busy, setBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [day, setDay] = useState(1);
  const [time, setTime] = useState('18:00');
  const [title, setTitle] = useState('');
  const [groupNo, setGroupNo] = useState<number | null>(1);
  const [lastDeleted, setLastDeleted] = useState<ScheduleSlot | null>(null);

  const groups = [
    data.settings?.group1 ?? 'Группа 1',
    data.settings?.group2 ?? 'Группа 2',
    data.settings?.group3 ?? 'Группа 3',
  ];

  const slots = [...data.schedule].sort(
    (a, b) => a.day_of_week - b.day_of_week || (a.time || '').localeCompare(b.time || ''),
  );

  async function addSlot() {
    if (!title.trim()) return;
    setBusy(true);
    const { error } = await supabase.from('schedule').insert({
      day_of_week: day,
      time,
      title: title.trim(),
      group_no: groupNo,
      approved: false,
    });
    setBusy(false);
    if (error) {
      console.error('schedule insert failed', error);
      alert('Не удалось добавить занятие в расписание: ' + error.message);
      return;
    }
    setAddOpen(false);
    setTitle('');
    await data.refresh();
  }

  async function toggleApproved(slot: ScheduleSlot) {
    setBusy(true);
    const { error } = await supabase.from('schedule').update({ approved: !slot.approved }).eq('id', slot.id);
    setBusy(false);
    if (error) {
      console.error('schedule update failed', error);
      alert('Не удалось изменить утверждение: ' + error.message);
      return;
    }
    await data.refresh();
  }

  async function removeSlot(slot: ScheduleSlot) {
    setBusy(true);
    const { error } = await supabase.from('schedule').delete().eq('id', slot.id);
    setBusy(false);
    if (error) {
      console.error('schedule delete failed', error);
      alert('Не удалось удалить занятие: ' + error.message);
      return;
    }
    setLastDeleted(slot);
    await data.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-sky-700 uppercase tracking-wide flex items-center gap-2">
          <CalendarCheck size={17} /> Расписание школы
        </p>
        <button onClick={() => setAddOpen(true)} className="flex items-center gap-1 rounded-xl bg-sky-600 text-white text-xs font-semibold px-3 py-2">
          <Plus size={13} /> Добавить
        </button>
      </div>

      <div className="space-y-2">
        {slots.length === 0 && (
          <p className="text-sm text-sky-500 bg-white rounded-2xl border border-sky-100 p-4">Расписание пустое.</p>
        )}
        {slots.map((slot) => (
          <div key={slot.id} className={`bg-white rounded-2xl border p-4 flex items-center gap-3 ${slot.approved ? 'border-emerald-200' : 'border-amber-200'}`}>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sky-950 text-sm">
                {DAYS[slot.day_of_week - 1]} · {slot.time} · {slot.title}
              </p>
              <p className="text-xs text-sky-600/70">{slot.group_no ? groups[slot.group_no - 1] ?? '' : 'Все группы'}</p>
            </div>
            <span className={`text-[11px] font-semibold px-2 py-1 rounded-full flex-shrink-0 ${slot.approved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
              {slot.approved ? 'Утверждено' : 'На утверждении'}
            </span>
            <div className="flex gap-1.5 flex-shrink-0">
              <button onClick={() => toggleApproved(slot)} disabled={busy} aria-label={slot.approved ? 'Снять утверждение' : 'Утвердить'} className={`rounded-lg p-2 ${slot.approved ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                {slot.approved ? <Undo2 size={15} /> : <Check size={15} />}
              </button>
              <button onClick={() => removeSlot(slot)} disabled={busy} aria-label="Удалить" className="rounded-lg p-2 bg-rose-50 text-rose-600">
                <X size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {lastDeleted && (
        <button
          onClick={async () => {
            const slot = lastDeleted;
            setLastDeleted(null);
            const { error } = await supabase.from('schedule').insert({
              day_of_week: slot.day_of_week, time: slot.time, title: slot.title, group_no: slot.group_no, approved: slot.approved,
            });
            if (error) { alert('Не удалось восстановить: ' + error.message); return; }
            await data.refresh();
          }}
          className="w-full bg-slate-800 text-white rounded-xl py-2.5 text-sm font-semibold"
        >
          Восстановить удалённое занятие
        </button>
      )}

      <Modal open={addOpen} title="Новое занятие в расписании" onClose={() => setAddOpen(false)}>
        <div className="space-y-4">
          <div>
            <p className="text-sm text-slate-600 mb-1.5">День недели</p>
            <div className="flex gap-1.5 flex-wrap">
              {DAYS.map((d, i) => (
                <button key={d} onClick={() => setDay(i + 1)} className={`px-3 py-2 rounded-xl text-sm font-medium ${day === i + 1 ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{d}</button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">Новое занятие создаётся «на утверждении» — родитель увидит его только после утверждения.</p>
          </div>
          <label className="block">
            <span className="text-sm text-slate-600">Название</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Лёд / ОФП / Подкатки" className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-slate-500">Время
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
            </label>
            <label className="text-xs text-slate-500">Группа
              <select value={groupNo ?? ''} onChange={(e) => setGroupNo(e.target.value ? Number(e.target.value) : null)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5 text-sm">
                <option value="">Все группы</option>
                {groups.map((g, i) => <option key={g} value={i + 1}>{g}</option>)}
              </select>
            </label>
          </div>
          <button onClick={addSlot} disabled={busy || !title.trim()} className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40">
            {busy ? 'Сохранение...' : 'Добавить'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
