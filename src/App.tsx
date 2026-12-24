import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, UserPlus } from 'lucide-react';
import LoginScreen from '@/components/LoginScreen';
import BottomNav, { type Tab } from '@/components/BottomNav';
import type { Role } from '@/lib/types';
import Header from '@/components/Header';
import ParentMain from '@/components/ParentMain';
import ParentExtras from '@/components/ParentExtras';
import ParentNotes from '@/components/ParentNotes';
import ParentChats from '@/components/ParentChats';
import CoachJournal from '@/components/CoachJournal';
import ExtrasManager from '@/components/ExtrasManager';
import DirectorTable from '@/components/DirectorTable';
import DirectorSchedule from '@/components/DirectorSchedule';
import DirectorNotes from '@/components/DirectorNotes';
import DirectorChats from '@/components/DirectorChats';
import InstallPrompt from '@/components/InstallPrompt';
import { supabase } from '@/lib/supabase';
import { useAppData } from '@/lib/data';

const ROLE_KEY = 'section-role';
const STUDENT_KEY = 'section-student-id';
const FAMILY_KEY = 'section-family-ids';
const COACH_GROUP_KEY = 'section-coach-group';

export default function App() {
  const data = useAppData();
  const [role, setRole] = useState<Role | null>(null);
  const [familyIds, setFamilyIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(FAMILY_KEY) ?? '[]') as string[]; } catch { return []; }
  });
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
  const [coachGroup, setCoachGroup] = useState<number | null>(() => {
    const raw = localStorage.getItem(COACH_GROUP_KEY);
    return raw ? Number(raw) : null;
  });
  const [asGuest, setAsGuest] = useState(false);
  const [tab, setTab] = useState<Tab>('main');
  const [ready, setReady] = useState(false);
  const [splash, setSplash] = useState(true);
  const [addIdOpen, setAddIdOpen] = useState(false);
  const [addIdValue, setAddIdValue] = useState('');
  const [addIdError, setAddIdError] = useState<string | null>(null);

  // Splash: 1 секунда с логотипом
  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 1000);
    return () => clearTimeout(t);
  }, []);

  async function resolveCode(code: string): Promise<string | null> {
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/students?access_code=eq.${encodeURIComponent(code)}&select=id`,
      { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY } }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { id: string }[];
    return rows[0]?.id ?? null;
  }

  // Boot: restore session or auto-login via ?id=JSR-XXXX
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams(location.search);
      const urlId = params.get('id');
      const savedRole = localStorage.getItem(ROLE_KEY) as Role | null;

      if (urlId) {
        const id = await resolveCode(urlId.trim().toUpperCase());
        if (!cancelled && id) {
          const fam = JSON.parse(localStorage.getItem(FAMILY_KEY) ?? '[]') as string[];
          if (!fam.includes(id)) fam.push(id);
          localStorage.setItem(FAMILY_KEY, JSON.stringify(fam));
          localStorage.setItem(ROLE_KEY, 'parent');
          setFamilyIds(fam);
          setRole('parent');
          setActiveStudentId(id);
          history.replaceState(null, '', location.pathname);
        }
      } else if (savedRole === 'parent') {
        const fam = JSON.parse(localStorage.getItem(FAMILY_KEY) ?? '[]') as string[];
        const savedStudent = localStorage.getItem(STUDENT_KEY);
        setRole('parent');
        setFamilyIds(fam.length > 0 ? fam : savedStudent ? [savedStudent] : []);
        setActiveStudentId(fam[0] ?? savedStudent ?? null);
      } else if (savedRole === 'coach' || savedRole === 'director') {
        const savedGroup = localStorage.getItem(COACH_GROUP_KEY);
        setRole(savedRole);
        setCoachGroup(savedRole === 'coach' && savedGroup ? Number(savedGroup) : null);
        setTab(savedRole === 'coach' ? 'journal' : 'main');
      }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function login(nextRole: Role, nextStudent: string | null, nextCoachGroup: number | null = null, guest = false) {
    setRole(nextRole);
    setAsGuest(guest);
    setCoachGroup(nextCoachGroup);
    setTab(nextRole === 'coach' ? 'journal' : 'main');
    localStorage.setItem(ROLE_KEY, nextRole);
    if (nextCoachGroup != null) localStorage.setItem(COACH_GROUP_KEY, String(nextCoachGroup));
    else if (nextRole !== 'coach') localStorage.removeItem(COACH_GROUP_KEY);
    if (nextRole === 'parent' && nextStudent) {
      setActiveStudentId(nextStudent);
      const fam = familyIds.includes(nextStudent) ? familyIds : [...familyIds, nextStudent];
      setFamilyIds(fam);
      localStorage.setItem(FAMILY_KEY, JSON.stringify(fam));
      localStorage.setItem(STUDENT_KEY, nextStudent);
    }
  }

  function logout() {
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(STUDENT_KEY);
    localStorage.removeItem(COACH_GROUP_KEY);
    setRole(null);
    setActiveStudentId(null);
    setCoachGroup(null);
    setAsGuest(false);
  }

  async function addToFamily() {
    const id = await resolveCode(addIdValue.trim().toUpperCase());
    if (!id) {
      setAddIdError('Код не найден. Проверьте ID у тренера.');
      return;
    }
    const fam = familyIds.includes(id) ? familyIds : [...familyIds, id];
    setFamilyIds(fam);
    localStorage.setItem(FAMILY_KEY, JSON.stringify(fam));
    setActiveStudentId(id);
    setAddIdOpen(false);
    setAddIdValue('');
    setAddIdError(null);
  }

  const logo = data.settings?.logo_base64 ?? null;

  // Splash screen 1s
  if (splash) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-100 to-white flex flex-col items-center justify-center gap-4">
        {logo ? (
          <img src={logo} alt="Логотип" className="w-28 h-28 rounded-3xl object-contain bg-white/10 p-2" />
        ) : (
          <div className="w-28 h-28 rounded-3xl bg-sky-100 flex items-center justify-center">
            <span className="text-sky-600 font-extrabold text-2xl">С</span>
          </div>
        )}
        <Loader2 size={22} className="animate-spin text-sky-500" />
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-sky-50 flex items-center justify-center">
        <Loader2 size={36} className="animate-spin text-sky-500" />
      </div>
    );
  }

  if (!role) {
    return <LoginScreen onLogin={login} logo={logo} />;
  }

  // Определяем код тренера из настроек (какой из кодов был введён — решает LoginScreen через coachGroup)
  const student = data.students.find((s) => s.id === activeStudentId) ?? null;
  if (role === 'parent' && familyIds.length === 0) {
    return <LoginScreen onLogin={login} logo={logo} />;
  }
  if (role === 'parent' && !student) {
    // Первый из семейного списка
    const first = data.students.find((s) => s.id === familyIds[0]) ?? null;
    if (!first) return <LoginScreen onLogin={login} logo={logo} />;
  }

  const family = familyIds
    .map((id) => data.students.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  const activeStudent = student ?? family[0] ?? null;

  const unread = data.messages.filter(
    (m) => m.sender === 'parent' && (role !== 'coach' || m.thread === 'coach')
  ).length;

  const content = () => {
    if (role === 'parent' && activeStudent) {
      switch (tab) {
        case 'main':
          return (
            <div className="space-y-4">
              <InstallPrompt />
              <ParentMain student={activeStudent} data={data} />
            </div>
          );
        case 'extras':
          return <ParentExtras student={activeStudent} data={data} />;
        case 'notes':
          return <ParentNotes student={activeStudent} data={data} />;
        case 'chats':
          return <ParentChats student={activeStudent} data={data} isCoach={false} />;
        default:
          return null;
      }
    }
    if (role === 'coach') {
      switch (tab) {
        case 'journal':
          return <CoachJournal data={data} coachGroup={coachGroup} asGuest={asGuest} />;
        case 'extras':
          return <ExtrasManager data={data} viewer="coach" coachNo={coachGroup ?? 1} />;
        case 'chats':
          return <DirectorChats data={data} asDirector={false} />;
        default:
          return null;
      }
    }
    switch (tab) {
      case 'main':
        return <DirectorTable data={data} />;
      case 'schedule':
        return <DirectorSchedule data={data} />;
      case 'extras':
        return <ExtrasManager data={data} viewer="director" coachNo={0} />;
      case 'notes':
        return <DirectorNotes data={data} />;
      case 'chats':
        return <DirectorChats data={data} asDirector />;
      default:
        return null;
    }
  };

  const titles: Record<string, { title: string; subtitle?: string }> = {
    'parent-main': { title: activeStudent?.name ?? '', subtitle: 'Абонемент и расписание' },
    'parent-extras': { title: 'Доп. тренировки' },
    'parent-notes': { title: 'Справки' },
    'parent-chats': { title: 'Чаты' },
    'coach-journal': { title: 'Журнал тренировок' },
    'coach-extras': { title: 'Заявки на подкатки' },
    'coach-chats': { title: 'Чаты с родителями' },
    'director-main': { title: 'Сводная таблица' },
    'director-extras': { title: 'Подкатки' },
    'director-schedule': { title: 'Утверждение расписания' },
    'director-notes': { title: 'Справки о болезни' },
    'director-chats': { title: 'Чаты с родителями' },
  };
  const meta = titles[`${role}-${tab}`] ?? { title: '' };

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      <Header
        role={role}
        title={meta.title}
        subtitle={meta.subtitle}
        logo={logo}
        onLogout={logout}
      />

      {/* Семейный доступ: вкладки детей + добавление ID */}
      {role === 'parent' && (
        <div className="px-4 pt-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {family.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveStudentId(s.id)}
                className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                  activeStudent?.id === s.id
                    ? 'bg-sky-600 text-white'
                    : 'bg-white border border-sky-100 text-sky-700'
                }`}
              >
                {s.name}
              </button>
            ))}
            <button
              onClick={() => setAddIdOpen(true)}
              className="flex-shrink-0 px-3 py-2 rounded-xl text-sm font-medium bg-sky-100 text-sky-700 flex items-center gap-1.5"
            >
              <UserPlus size={15} /> Добавить ID
            </button>
          </div>
        </div>
      )}

      <main className="px-4 pt-4">
        {data.error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 flex items-start gap-2 mb-4">
            <AlertCircle size={18} className="mt-0.5 flex-shrink-0" />
            <p className="text-sm">{data.error}</p>
          </div>
        )}
        {content()}
      </main>
      <BottomNav role={role} active={tab} onChange={setTab} unread={unread} />

      {/* Добавление ID ребёнка в семью */}
      {addIdOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAddIdOpen(false)} />
          <div className="relative bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5">
            <h2 className="font-bold text-slate-900 mb-3">Добавить ID ребёнка</h2>
            <input
              value={addIdValue}
              onChange={(e) => { setAddIdValue(e.target.value.toUpperCase()); setAddIdError(null); }}
              placeholder="JSR-4819"
              className="w-full border border-slate-300 rounded-xl px-4 py-3 font-mono text-center tracking-wider"
            />
            {addIdError && <p className="text-red-600 text-sm mt-2">{addIdError}</p>}
            <button
              onClick={addToFamily}
              disabled={!addIdValue.trim()}
              className="w-full mt-4 bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40"
            >
              Добавить
            </button>
            <button
              onClick={() => setAddIdOpen(false)}
              className="w-full mt-2 text-slate-500 text-sm py-2"
            >
              Отмена
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Экспортируем для LoginScreen: вход тренера определяет группу по коду
export async function resolveCoach(code: string): Promise<{ group: number | null; guest: boolean } | null> {
  const s = await supabase.from('settings').select('*').eq('id', 1).maybeSingle();
  if (s.error || !s.data) return null;
  const c = code.toUpperCase();
  if (c === s.data.coach1) return { group: 1, guest: false };
  if (c === s.data.coach2) return { group: 2, guest: false };
  if (c === s.data.coach3) return { group: 3, guest: false };
  if (c === s.data.coach_guest) return { group: null, guest: true };
  return null;
}
