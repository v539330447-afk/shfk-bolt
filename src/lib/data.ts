import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type {
  Announcement, Attendance, ExtraRequest, MedicalNote, Message, Payment, ScheduleSlot, Settings, Student,
} from './types';

export interface AppData {
  students: Student[];
  settings: Settings | null;
  attendance: Attendance[];
  payments: Payment[];
  extras: ExtraRequest[];
  medical: MedicalNote[];
  messages: Message[];
  announcements: Announcement[];
  schedule: ScheduleSlot[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const DATA_CACHE_KEY = 'section-data-cache';

interface DataCache {
  students: Student[];
  settings: Settings | null;
  attendance: Attendance[];
  payments: Payment[];
        extras: ExtraRequest[];
  medical: MedicalNote[];
  messages: Message[];
  announcements: Announcement[];
  schedule: ScheduleSlot[];
}

function readDataCache(): Partial<DataCache> {
  try {
    const raw = localStorage.getItem(DATA_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Partial<DataCache>) : {};
  } catch {
    return {};
  }
}

function writeDataCache(d: DataCache) {
  try { localStorage.setItem(DATA_CACHE_KEY, JSON.stringify(d)); } catch { /* quota */ }
}

export function useAppData(): AppData {
  const cached = readDataCache();
  const [students, setStudents] = useState<Student[]>(cached.students ?? []);
  const [settings, setSettings] = useState<Settings | null>(() => cached.settings ?? readSettingsCache());
  const [attendance, setAttendance] = useState<Attendance[]>(cached.attendance ?? []);
  const [payments, setPayments] = useState<Payment[]>(cached.payments ?? []);
  const [extras, setExtras] = useState<ExtraRequest[]>(cached.extras ?? []);
  const [medical, setMedical] = useState<MedicalNote[]>(cached.medical ?? []);
  const [messages, setMessages] = useState<Message[]>(cached.messages ?? []);
  const [announcements, setAnnouncements] = useState<Announcement[]>(cached.announcements ?? []);
  const [schedule, setSchedule] = useState<ScheduleSlot[]>(cached.schedule ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [st, se, at, pa, ex, md, ms, an, sc] = await Promise.all([
        supabase.from('students').select('*').order('group_no').order('name'),
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('attendance').select('*'),
        supabase.from('payments').select('*'),
        supabase.from('extra_requests').select('*').order('requested_date', { ascending: false }),
        supabase.from('medical_notes').select('*').order('created_at', { ascending: false }),
        supabase.from('messages').select('*').order('created_at'),
        supabase.from('announcements').select('*').order('created_at', { ascending: false }),
        supabase.from('schedule').select('*').order('day_of_week'),
      ]);
      for (const r of [st, se, at, pa, ex, md, ms, an, sc]) {
        if (r.error) throw r.error;
      }
      setStudents(st.data ?? []);
      const nextSettings = se.data ?? null;
      setSettings(nextSettings);
      cacheSettings(nextSettings);
      setAttendance(at.data ?? []);
      setPayments(pa.data ?? []);
      setExtras(ex.data ?? []);
      setMedical(md.data ?? []);
      setMessages(ms.data ?? []);
      setAnnouncements(an.data ?? []);
      setSchedule(sc.data ?? []);
      setError(null);
      writeDataCache({
        students: st.data ?? [],
        settings: nextSettings,
        attendance: at.data ?? [],
        payments: pa.data ?? [],
        extras: ex.data ?? [],
        medical: md.data ?? [],
        messages: ms.data ?? [],
        announcements: an.data ?? [],
        schedule: sc.data ?? [],
      });
    } catch (cause) {
      console.error('app data refresh failed', cause);
      setError('Не удалось обновить данные. Проверьте соединение.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Автосинхронизация при появлении сети (офлайн на катке)
  useEffect(() => {
    const onOnline = () => { refresh(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refresh]);

  useEffect(() => {
    const channel = supabase
      .channel('app-data')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'extra_requests' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'medical_notes' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule' }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [refresh]);

  return {
    students, settings, attendance, payments, extras, medical, messages, announcements, schedule,
    loading, error, refresh,
  };
}

export const SETTINGS_CACHE_KEY = 'section-settings-cache';

export function cacheSettings(s: Settings | null) {
  if (s) {
    try { localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(s)); } catch { /* quota */ }
  }
}

export function readSettingsCache(): Settings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Settings) : null;
  } catch {
    return null;
  }
}

export async function uploadPhoto(file: File): Promise<string> {
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `photos/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from('student-photos').upload(path, file, {
    cacheControl: '3600', upsert: false,
  });
  if (error) throw error;
  return supabase.storage.from('student-photos').getPublicUrl(path).data.publicUrl;
}
