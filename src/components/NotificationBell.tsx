import { useMemo, useState } from 'react';
import { Bell, CalendarChange, MessageCircle, Dumbbell, ClipboardX, Info } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { Role } from '@/lib/types';

interface Props {
  data: AppData;
  role: Role;
  /** Для родителя — id ребёнка, чей кабинет открыт. */
  studentId?: string | null;
}

const KIND_ICON: Record<string, typeof Bell> = {
  attendance: ClipboardX,
  extra: Dumbbell,
  message: MessageCircle,
  schedule: CalendarChange,
  info: Info,
};

/** Красный колокольчик: качается при непрочитанных, счётчик, список, «прочитать всё». */
export default function NotificationBell({ data, role, studentId = null }: Props) {
  const [open, setOpen] = useState(false);

  const relevant = useMemo(() => {
    return data.notifications.filter((n) => {
      if (n.recipient !== role) return false;
      if (role === 'parent' && studentId && n.student_id && n.student_id !== studentId) return false;
      return true;
    });
  }, [data.notifications, role, studentId]);

  const unread = relevant.filter((n) => !n.read);

  async function markAllRead() {
    const ids = unread.map((n) => n.id);
    if (ids.length === 0) return;
    const { error } = await supabase.from('notifications').update({ read: true }).in('id', ids);
    if (error) {
      console.error('mark read failed', error);
      alert('Не удалось отметить прочитанными: ' + error.message);
      return;
    }
    await data.refresh();
  }

  return (
    <div className="relative flex-shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Оповещения"
        className={`relative rounded-xl p-2 border ${unread.length > 0 ? 'bg-red-50 border-red-200 text-red-600' : 'bg-slate-50 border-slate-200 text-slate-400'}`}
      >
        <Bell size={17} className={unread.length > 0 ? 'bell-swing' : ''} />
        {unread.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-bold rounded-full px-1 min-w-[15px] text-center">
            {unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 max-w-[85vw] bg-white rounded-2xl border border-slate-200 shadow-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-semibold text-slate-800">Оповещения</p>
            {unread.length > 0 && (
              <button onClick={markAllRead} className="text-[11px] font-semibold text-sky-600 underline">Прочитать всё</button>
            )}
          </div>
          {relevant.length === 0 && <p className="text-xs text-slate-400 py-3 text-center">Пока пусто.</p>}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {relevant.slice(0, 30).map((n) => {
              const Icon = KIND_ICON[n.kind] ?? Info;
              return (
                <div key={n.id} className={`flex items-start gap-2 py-2 ${n.read ? 'opacity-50' : ''}`}>
                  <Icon size={14} className="mt-0.5 flex-shrink-0 text-sky-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-800">{n.body}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {new Date(n.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5 flex-shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
