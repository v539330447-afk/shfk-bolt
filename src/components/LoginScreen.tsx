import { useState } from 'react';
import { KeyRound, LogIn, Snowflake } from 'lucide-react';
import type { Role } from '@/lib/types';

interface Props {
  onLogin: (role: Role, studentId: string | null, coachGroup: number | null, guest: boolean, entry?: string) => void;
  logo?: string | null;
}

export default function LoginScreen({ onLogin, logo }: Props) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hint, setHint] = useState(false);

  async function login(raw: string) {
    const normalized = raw.trim().toUpperCase();
    if (!normalized || loading) return;
    setError(null);
    setLoading(true);
    try {
      const settingsResponse = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/settings?select=admin_code,coach1,coach2,coach3,coach_guest,guest1,guest2,guest3`,
        { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY } },
      );
      if (!settingsResponse.ok) throw new Error('settings');
      const settingsRows = await settingsResponse.json() as Array<{ admin_code: string; coach1: string; coach2: string; coach3: string; coach_guest: string; guest1: string; guest2: string; guest3: string }>;
      const settings = settingsRows[0];
      if (settings && normalized === settings.admin_code.toUpperCase()) {
        onLogin('director', null, null, false);
        return;
      }
      if (settings && normalized === settings.coach1.toUpperCase()) {
        onLogin('coach', null, 1, false);
        return;
      }
      if (settings && normalized === settings.coach2.toUpperCase()) {
        onLogin('coach', null, 2, false);
        return;
      }
      if (settings && normalized === settings.coach3.toUpperCase()) {
        onLogin('coach', null, 3, false);
        return;
      }
      if (settings && normalized === settings.coach_guest.toUpperCase()) {
        onLogin('coach', null, null, true, 'guest0');
        return;
      }
      if (settings && normalized === settings.guest1.toUpperCase()) {
        onLogin('coach', null, null, true, 'guest1');
        return;
      }
      if (settings && normalized === settings.guest2.toUpperCase()) {
        onLogin('coach', null, null, true, 'guest2');
        return;
      }
      if (settings && normalized === settings.guest3.toUpperCase()) {
        onLogin('coach', null, null, true, 'guest3');
        return;
      }

      const studentResponse = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/students?access_code=eq.${encodeURIComponent(normalized)}&select=id`,
        { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY } },
      );
      if (!studentResponse.ok) throw new Error('student');
      const students = await studentResponse.json() as Array<{ id: string }>;
      if (students[0]) {
        onLogin('parent', students[0].id, null, false);
        return;
      }      setError('Код не найден. Проверьте его у тренера или директора.');
    } catch (cause) {
      console.error('login failed', cause);
      setError('Не удалось выполнить вход. Попробуйте ещё раз.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-blue-50 flex flex-col items-center justify-center px-6 text-sky-950">
      <div className="w-full max-w-sm">
        <div className="skate-glide text-3xl mb-1 select-none" aria-hidden="true">⛸️</div>
        <div className="flex flex-col items-center mb-8">
          {logo ? <img src={logo} alt="Логотип клуба" className="w-24 h-24 rounded-3xl object-contain bg-white shadow-sm border border-sky-100 mb-4 p-2" /> : <div className="w-24 h-24 rounded-3xl bg-sky-100 flex items-center justify-center mb-4"><Snowflake size={42} className="text-sky-500" /></div>}
          <h1 className="text-2xl font-bold tracking-tight">Спортивная секция</h1>
          <p className="text-sky-700/70 text-sm mt-2 text-center">Войдите по персональному коду, чтобы открыть свой кабинет</p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-sky-100 shadow-xl shadow-sky-100/50">
          <label className="block text-sm text-sky-800 mb-2">Код доступа</label>
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            onKeyDown={(event) => event.key === 'Enter' && login(code)}
            placeholder="JSR-4819"
            autoCapitalize="characters"
            autoCorrect="off"
            className="w-full bg-sky-50 border border-sky-200 rounded-xl px-4 py-3.5 text-lg tracking-wider text-center font-mono text-sky-950 placeholder:text-sky-300 focus:border-sky-500 focus:outline-none focus:ring-4 focus:ring-sky-100"
          />
          {error && <p className="text-rose-600 text-sm mt-2">{error}</p>}
          <button onClick={() => login(code)} disabled={loading || !code.trim()} className="w-full mt-4 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-semibold rounded-xl py-3.5 flex items-center justify-center gap-2 transition-colors">
            <LogIn size={20} />{loading ? 'Вход...' : 'Войти'}
          </button>
          <button onClick={() => setHint(!hint)} className="w-full mt-3 text-sky-600 text-sm flex items-center justify-center gap-1.5 py-2"><KeyRound size={14} />Где взять код?</button>
          {hint && <p className="text-sky-700/70 text-xs leading-relaxed mt-1 px-1">Родитель получает код JSR-XXXX у тренера или директора. Персональный QR-код открывает кабинет автоматически.</p>}
        </div>
      </div>
    </div>
  );
}
