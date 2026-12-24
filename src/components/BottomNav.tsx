import { GraduationCap, ClipboardList, Dumbbell, Crown, MessageCircle, CalendarCheck } from 'lucide-react';
import type { Role } from '@/lib/types';

export type Tab = 'main' | 'extras' | 'journal' | 'chats' | 'notes' | 'schedule';

interface Props {
  role: Role;
  active: Tab;
  onChange: (t: Tab) => void;
  unread?: number;
}

const items: Record<Role, { id: Tab; label: string; icon: typeof GraduationCap }[]> = {
  parent: [
    { id: 'main', label: 'Абонемент', icon: GraduationCap },
    { id: 'extras', label: 'Подкатки', icon: Dumbbell },
    { id: 'notes', label: 'Справки', icon: ClipboardList },
    { id: 'chats', label: 'Чаты', icon: MessageCircle },
  ],
  coach: [
    { id: 'journal', label: 'Журнал', icon: ClipboardList },
    { id: 'extras', label: 'Подкатки', icon: Dumbbell },
    { id: 'chats', label: 'Чаты', icon: MessageCircle },
  ],
  director: [
    { id: 'main', label: 'Ученики', icon: Crown },
    { id: 'extras', label: 'Подкатки', icon: Dumbbell },
    { id: 'schedule', label: 'Расписание', icon: CalendarCheck },
    { id: 'notes', label: 'Справки', icon: ClipboardList },
    { id: 'chats', label: 'Чаты', icon: MessageCircle },
  ],
};

export default function BottomNav({ role, active, onChange, unread }: Props) {
  const list = items[role];
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-40 pb-[env(safe-area-inset-bottom)]">
      <div className="flex">
        {list.map((it) => (
          <button
            key={it.id}
            onClick={() => onChange(it.id)}
            className={`flex-1 flex flex-col items-center py-2 gap-0.5 transition-colors ${
              active === it.id ? 'text-amber-600' : 'text-slate-400'
            }`}
          >
            <span className="relative">
              <it.icon size={22} strokeWidth={active === it.id ? 2.4 : 2} />
              {it.id === 'chats' && unread != null && unread > 0 && (
                <span className="absolute -top-1 -right-2 bg-red-500 text-white text-[9px] rounded-full px-1 min-w-[14px]">
                  {unread}
                </span>
              )}
            </span>
            <span className="text-[10px] font-medium">{it.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
