import { Dumbbell } from 'lucide-react';
import Avatar from '@/components/Avatar';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import { formatDate, todayISO } from '@/lib/utils';

interface Props {
  data: AppData;
}

const statusLabel = { new: 'Новая', confirmed: 'Подтверждена', done: 'Проведена' };
const statusCls = {
  new: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-blue-100 text-blue-700',
  done: 'bg-emerald-100 text-emerald-700',
};

export function extraKindOf(duration: number): 'extra30' | 'extra45' | 'extra60' {
  if (duration <= 30) return 'extra30';
  if (duration <= 45) return 'extra45';
  return 'extra60';
}

export default function CoachExtras({ data }: Props) {
  const byId = new Map(data.students.map((s) => [s.id, s]));

  function priceOf(e: { duration: number }): number {
    const s = data.settings;
    if (!s) return 0;
    const kind = extraKindOf(e.duration ?? 60);
    return kind === 'extra30' ? s.price_extra30 : kind === 'extra45' ? s.price_extra45 : s.price_extra60;
  }

  async function setStatus(id: string, status: 'new' | 'confirmed' | 'done') {
    const { error } = await supabase.from('extra_requests').update({ status }).eq('id', id);
    if (error) {
      console.error('extra status save failed', error);
      alert('Не удалось сохранить статус заявки: ' + error.message);
      return;
    }
    if (status === 'done') {
      const req = data.extras.find((e) => e.id === id);
      const s = req && byId.get(req.student_id);
      if (s) {
        const { error: stErr } = await supabase.from('students').update({ extra_count: s.extra_count + 1, extra_paid: false }).eq('id', s.id);
        if (stErr) {
          console.error('student extra counter save failed', stErr);
          alert('Статус сохранён, но счётчик подкаток обновить не удалось: ' + stErr.message);
        }
      }
      const { error: paidErr } = await supabase.from('extra_requests').update({ paid: false }).eq('id', id);
      if (paidErr) {
        console.error('extra paid flag save failed', paidErr);
        alert('Не удалось отметить оплату подкатки: ' + paidErr.message);
      }
    }
  }

  const sorted = [...data.extras].sort((a, b) => {
    const order = { new: 0, confirmed: 1, done: 2 };
    return order[a.status] - order[b.status] || a.requested_date.localeCompare(b.requested_date);
  });

  return (
    <div className="space-y-3">
      {sorted.length === 0 && (
        <p className="text-center text-sm text-slate-400 mt-8">Заявок на подкатки пока нет</p>
      )}
      {sorted.map((e) => {
        const s = byId.get(e.student_id);
        return (
          <div key={e.id} className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center gap-3 mb-3">
              <Avatar url={s?.photo_url ?? null} name={s?.name ?? '?'} size={44} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900 truncate">{s?.name ?? 'Ученик'}</p>
                <p className="text-xs text-slate-400 font-mono">{s?.access_code}</p>
              </div>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusCls[e.status]}`}>
                {statusLabel[e.status]}
              </span>
            </div>
            <p className="text-sm text-slate-700">
              {formatDate(e.requested_date)} в {e.requested_time || '—'} · {e.duration ?? 60} мин
            </p>
            {e.comment && <p className="text-xs text-slate-500 mt-0.5">«{e.comment}»</p>}
            <div className="flex gap-2 mt-3">
              {e.status === 'new' && (
                <button
                  onClick={() => setStatus(e.id, 'confirmed')}
                  className="flex-1 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-semibold"
                >
                  Подтвердить
                </button>
              )}
              {e.status !== 'done' && (
                <button
                  onClick={() => setStatus(e.id, 'done')}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                >
                  <Dumbbell size={15} /> Подкатка проведена
                </button>
              )}
              {e.status === 'done' && (
                <span className={`flex-1 text-center py-2.5 rounded-xl text-sm font-semibold ${
                  e.paid ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                }`}>
                  {e.paid ? 'Оплачено' : 'Не оплачено'}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
