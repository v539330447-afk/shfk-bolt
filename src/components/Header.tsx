import { LogOut } from 'lucide-react';
import NotificationBell from '@/components/NotificationBell';
import type { AppData } from '@/lib/data';
import type { Role } from '@/lib/types';

interface Props {
  role: Role;
  title: string;
  subtitle?: string;
  logo?: string | null;
  onLogout: () => void;
  data: AppData;
  studentId?: string | null;
}

const roleLabel: Record<Role, string> = { parent: 'Родитель', coach: 'Тренер', director: 'Директор' };

export default function Header({ role, title, subtitle, logo, onLogout, data, studentId = null }: Props) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-sky-100 text-sky-950 px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {logo && <img src={logo} alt="" className="w-9 h-9 rounded-xl object-contain bg-sky-50 border border-sky-100 p-0.5 flex-shrink-0" />}
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-sky-600 font-semibold">{roleLabel[role]}</p>
            <h1 className="text-lg font-bold truncate">{title}</h1>
            {subtitle && <p className="text-xs text-sky-700/60">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <NotificationBell data={data} role={role} studentId={studentId} />
          <button onClick={onLogout} className="flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-600 active:bg-rose-100" aria-label="Выйти"><LogOut size={15} /> Выйти</button>
        </div>
      </div>
    </header>
  );
}
