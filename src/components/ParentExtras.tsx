import { useState } from 'react';
import { Dumbbell, Plus } from 'lucide-react';
import Modal from '@/components/Modal';
import Avatar from '@/components/Avatar';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { Student } from '@/lib/types';
import { formatDate, formatMoney, nearestTrainingDate } from '@/lib/utils';

interface Props {
  student: Student;
  data: AppData;
}

export default function ParentExtras({ student, data }: Props) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(nearestTrainingDate());
  const [time, setTime] = useState('18:00');
  const [duration, setDuration] = useState(60);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);

  const mine = data.extras.filter((e) => e.student_id === student.id);
  const price = data.settings?.price_extra ?? 0;
  const debt = mine.filter((e) => e.status === 'done' && !e.paid).reduce((s, e) => {
    const st = data.settings;
    if (!st) return s;
    const d = e.duration ?? 60;
    return s + (d <= 30 ? st.price_extra30 : d <= 45 ? st.price_extra45 : st.price_extra60);
  }, 0);

  async function submit() {
    setSending(true);
    const { error } = await supabase.from('extra_requests').insert({
      student_id: student.id,
      requested_date: date,
      requested_time: time,
      duration,
      comment,
      status: 'new',
    });
    setSending(false);
    if (error) {
      console.error('extra request failed', error);
      alert('Заявку не удалось отправить: ' + error.message);
      return;
    }
    setOpen(false);
    setComment('');
  }

  const statusLabel = { new: 'Новая', confirmed: 'Подтверждена', done: 'Проведена' };

  return (
    <div className="space-y-4">
      <button
        onClick={() => setOpen(true)}
        className="w-full bg-amber-500 active:bg-amber-600 text-slate-900 font-semibold rounded-2xl py-4 flex items-center justify-center gap-2 shadow-md"
      >
        <Plus size={20} /> Запросить доп. тренировку
      </button>

      {debt > 0 && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4">
          <p className="font-semibold">Требуется оплата: {formatMoney(debt)}</p>
          <p className="text-sm">Оплатите тренеру за проведенные подкатки.</p>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {mine.length === 0 && (
          <p className="p-4 text-sm text-slate-400">Пока нет заявок на подкатки.</p>
        )}
        {mine.map((e) => (
          <div key={e.id} className="p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 flex-shrink-0">
              <Dumbbell size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-slate-800 text-sm">
                {formatDate(e.requested_date)} в {e.requested_time || '—'}
              </p>
              {e.comment && <p className="text-xs text-slate-500 truncate">{e.comment}</p>}
            </div>
            <div className="text-right flex-shrink-0">
              <p className={`text-xs font-semibold ${
                e.status === 'done' ? 'text-emerald-600' : e.status === 'confirmed' ? 'text-blue-600' : 'text-amber-600'
              }`}>
                {statusLabel[e.status]}
              </p>
              {e.status === 'done' && (
                <p className={`text-xs ${e.paid ? 'text-emerald-600' : 'text-red-600'}`}>
                  {e.paid ? 'Оплачено' : 'Не оплачено'}
                </p>
              )}
              <p className="text-[10px] text-slate-400">{e.duration ?? 60} мин</p>
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} title="Новая подкатка" onClose={() => setOpen(false)}>
        <div className="space-y-4">
          <div>
            <label className="text-sm text-slate-600">Дата</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5"
            />
          </div>
          <div>
            <label className="text-sm text-slate-600">Время</label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5"
            />
          </div>
          <div>
            <label className="text-sm text-slate-600">Длительность</label>
            <div className="flex gap-2 mt-1">
              {([30, 45, 60] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold ${
                    duration === d ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {d} мин
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Стоимость: {formatMoney(
                duration === 30 ? data.settings?.price_extra30 ?? 0
                : duration === 45 ? data.settings?.price_extra45 ?? 0
                : data.settings?.price_extra60 ?? 0
              )}
            </p>
          </div>
          <div>
            <label className="text-sm text-slate-600">Комментарий</label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="Что нужно отработать?"
              className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5 resize-none"
            />
          </div>
          <button
            onClick={submit}
            disabled={sending}
            className="w-full bg-amber-500 text-slate-900 font-semibold rounded-xl py-3 disabled:opacity-50"
          >
            {sending ? 'Отправка...' : 'Отправить заявку'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
