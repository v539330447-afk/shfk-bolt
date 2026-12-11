import { useMemo, useState } from 'react';
import { CalendarDays, Snowflake } from 'lucide-react';
import Avatar from '@/components/Avatar';
import Calendar from '@/components/Calendar';
import Modal from '@/components/Modal';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { AttendanceStatus, SessionType, Student } from '@/lib/types';
import { addDays, daysLeft, formatDate, longDate, nearestTrainingDate, todayISO } from '@/lib/utils';

interface Props {
  data: AppData;
  coachGroup: number | null;
  asGuest: boolean;
}

const STATUS_BTNS: { id: AttendanceStatus; label: string; cls: string }[] = [
  { id: 'present', label: 'Был', cls: 'bg-emerald-500' },
  { id: 'absent', label: 'Не был', cls: 'bg-rose-500' },
  { id: 'sick', label: 'Болел', cls: 'bg-sky-500' },
];

const GROUP_NAMES = ['НП', 'Средняя', 'Старшая'];
const GROUP_BG = ['rgba(186, 230, 253, 0.35)', 'rgba(199, 210, 254, 0.35)', 'rgba(167, 243, 208, 0.3)'];
const GROUP_BORDER = ['rgba(14, 165, 233, 0.28)', 'rgba(99, 102, 241, 0.25)', 'rgba(16, 185, 129, 0.25)'];

type Scope = 'all' | 1 | 2 | 3;

export default function CoachJournal({ data, coachGroup, asGuest }: Props) {
  const [date, setDate] = useState(nearestTrainingDate());
  const [payFor, setPayFor] = useState<Student | null>(null);
  const [certificateFor, setCertificateFor] = useState<Student | null>(null);
  const [certificateFrom, setCertificateFrom] = useState(todayISO());
  const [certificateTo, setCertificateTo] = useState(todayISO());
  const [certificateConfirmed, setCertificateConfirmed] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [scope, setScope] = useState<Scope>(coachGroup === 1 || asGuest ? 'all' : (coachGroup ?? 1) as Scope);
  const [session, setSession] = useState<SessionType>('ice');
  const [saving, setSaving] = useState(false);

  const groups = [
    data.settings?.group1 || GROUP_NAMES[0],
    data.settings?.group2 || GROUP_NAMES[1],
    data.settings?.group3 || GROUP_NAMES[2],
  ];

  const visible = useMemo(() => {
    const base = session === 'ofp' ? data.students.filter((s) => s.ofp) : data.students;
    if (asGuest || scope === 'all') return base;
    return base.filter((s) => s.group_no === scope);
  }, [asGuest, data.students, scope, session]);

  const byDate = useMemo(() => {
    const map = new Map<string, Map<string, typeof data.attendance[number]>>();
    for (const attendance of data.attendance) {
      if (attendance.session_type !== session) continue;
      if (!map.has(attendance.date)) map.set(attendance.date, new Map());
      map.get(attendance.date)!.set(attendance.student_id, attendance);
    }
    return map;
  }, [data.attendance, session]);

  function charge(status: AttendanceStatus | undefined): number {
    if (session !== 'ice' || !status) return 0;
    return status === 'sick' ? 0 : 1;
  }

  async function mark(student: Student, status: AttendanceStatus) {
    const existing = byDate.get(date)?.get(student.id);
    if (existing?.status === status) return;
    const previousStatus = existing?.status;
    const balanceDelta = charge(previousStatus) - charge(status);
    const attendedDelta = (status === 'present' ? 1 : 0) - (previousStatus === 'present' ? 1 : 0);
    const sickDelta = (status === 'sick' ? 1 : 0) - (previousStatus === 'sick' ? 1 : 0);

    setSaving(true);
    const payload = {
      ...(existing ? { id: existing.id } : {}),
      student_id: student.id,
      date,
      status,
      session_type: session,
      comment: existing?.comment ?? '',
    };
    const { error: attendanceError } = await supabase
      .from('attendance')
      .upsert(payload, { onConflict: 'student_id,date,session_type' });
    if (attendanceError) {
      console.error('attendance save failed', attendanceError);
      alert('Не удалось сохранить отметку. Попробуйте ещё раз.');
      setSaving(false);
      return;
    }

    if (session === 'ice' && (balanceDelta !== 0 || attendedDelta !== 0 || sickDelta !== 0)) {
      const { error: studentError } = await supabase.from('students').update({
        balance: Math.max(0, student.balance + balanceDelta),
        attended_count: Math.max(0, student.attended_count + attendedDelta),
        sick_count: Math.max(0, student.sick_count + sickDelta),
      }).eq('id', student.id);
      if (studentError) {
        console.error('student counters save failed', studentError);
        alert('Отметка сохранена, но счётчик обновить не удалось.');
      }
    }
    setSaving(false);
  }

  async function saveComment(student: Student, comment: string) {
    const existing = byDate.get(date)?.get(student.id);
    const { error } = await supabase.from('attendance').upsert({
      ...(existing ? { id: existing.id, status: existing.status } : { status: 'absent' }),
      student_id: student.id,
      date,
      comment,
      session_type: session,
    }, { onConflict: 'student_id,date,session_type' });
    if (error) {
      console.error('comment save failed', error);
      alert('Не удалось сохранить комментарий.');
    }
  }

  async function paySingle(student: Student) {
    const price = session === 'ofp' ? data.settings?.price_ofp ?? 0 : data.settings?.price_r ?? 0;
    const { error } = await supabase.from('payments').insert({
      student_id: student.id,
      kind: session === 'ofp' ? 'ofp' : 'R',
      amount: price,
      paid_at: date,
    });
    if (error) {
      console.error('single payment save failed', error);
      alert('Не удалось сохранить оплату.');
    } else {
      setPayFor(null);
    }
  }

  function openCertificate(student: Student) {
    setCertificateFor(student);
    setCertificateFrom(date);
    setCertificateTo(date);
    setCertificateConfirmed(false);
  }

  async function applyCertificate() {
    if (!certificateFor || !certificateConfirmed || certificateFrom > certificateTo) return;
    const student = certificateFor;
    const sickDates = data.attendance.filter((attendance) =>
      attendance.student_id === student.id &&
      attendance.session_type === 'ice' &&
      attendance.status === 'absent' &&
      attendance.date >= certificateFrom &&
      attendance.date <= certificateTo
    );
    const sickDays = Math.max(1, Math.floor(
      (new Date(`${certificateTo}T00:00:00`).getTime() - new Date(`${certificateFrom}T00:00:00`).getTime()) / 86400000
    ) + 1);

    setSaving(true);
    for (const attendance of sickDates) {
      const { error } = await supabase.from('attendance').upsert({
        id: attendance.id,
        student_id: attendance.student_id,
        date: attendance.date,
        status: 'sick',
        comment: attendance.comment,
        session_type: 'ice',
      }, { onConflict: 'student_id,date,session_type' });
      if (error) {
        console.error('certificate attendance save failed', error);
        alert('Не удалось оформить справку.');
        setSaving(false);
        return;
      }
    }
    const { error: studentError } = await supabase.from('students').update({
      balance: student.balance + sickDates.length,
      sick_count: student.sick_count + sickDates.length,
      sub_end: student.sub_end ? addDays(student.sub_end, sickDays) : student.sub_end,
    }).eq('id', student.id);
    if (studentError) {
      console.error('certificate student save failed', studentError);
      alert('Справка отмечена, но срок абонемента не удалось обновить.');
    }
    setSaving(false);
    setCertificateFor(null);
  }

  function expiryNotice(student: Student) {
    const expired = student.balance <= 0 || (student.sub_end ? daysLeft(student.sub_end) < 0 : false);
    if (expired) return { label: 'Абонемент закончился', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (student.balance === 1 || (student.sub_end && daysLeft(student.sub_end) === 0)) {
      return { label: 'Последнее занятие · Напомнить об оплате', cls: 'bg-sky-100 text-sky-800 border-sky-300' };
    }
    if (student.balance <= 2 || (student.sub_end && daysLeft(student.sub_end) <= 7)) {
      return { label: 'Скоро закончится абонемент', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    return null;
  }

  const dayMarks = byDate.get(date);

  return (
    <div className="space-y-4">
      <button onClick={() => setCalendarOpen(true)} className="w-full bg-white text-sky-950 border border-sky-100 shadow-sm rounded-2xl px-4 py-3.5 flex items-center justify-between">
        <span className="flex items-center gap-2 font-semibold"><CalendarDays size={18} className="text-sky-500" />{longDate(date)}</span>
        <span className="text-xs text-sky-500">изменить дату</span>
      </button>

      <div className="flex gap-2">
        {([['ice', 'Лёд'], ['ofp', 'ОФП']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setSession(id)} className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors ${session === id ? 'bg-sky-600 text-white' : 'bg-white border border-sky-100 text-sky-700'}`}>
            {label}
          </button>
        ))}
      </div>

      {(!asGuest && coachGroup === 1) && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(['all', 1, 2, 3] as Scope[]).map((item) => (
            <button key={String(item)} onClick={() => setScope(item)} className={`flex-shrink-0 px-3.5 py-2 rounded-xl text-sm font-medium ${scope === item ? 'bg-sky-600 text-white' : 'bg-white border border-sky-100 text-sky-700'}`}>
              {item === 'all' ? 'Все группы' : GROUP_NAMES[item - 1]}
            </button>
          ))}
        </div>
      )}

      {session === 'ofp' && <p className="text-xs text-sky-700 bg-sky-50 border border-sky-100 rounded-xl px-3 py-2">Режим ОФП: отметки ведутся отдельно, занятия абонемента не списываются.</p>}

      <div className="space-y-3">
        {visible.length === 0 && <p className="text-center text-sm text-sky-500 bg-white rounded-2xl border border-sky-100 p-6">Нет учеников для показа.</p>}
        {visible.map((student) => {
          const record = dayMarks?.get(student.id);
          const notice = expiryNotice(student);
          const groupIndex = Math.max(0, Math.min(2, student.group_no - 1));
          return (
            <div key={student.id} className="rounded-2xl border p-4 shadow-sm" style={{ backgroundColor: GROUP_BG[groupIndex], borderColor: GROUP_BORDER[groupIndex] }}>
              <div className="flex items-center gap-3 mb-3">
                <Avatar url={student.photo_url} name={student.name} size={44} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sky-950 truncate">{student.name}</p>
                  <p className="text-xs text-sky-700/70">{groups[groupIndex]} · остаток {student.balance}</p>
                  {record?.status === 'sick' && <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-sky-700 bg-sky-100 border border-sky-200 rounded-full px-2 py-0.5"><Snowflake size={11} /> ❄️ Заморозка</span>}
                </div>
                <button onClick={() => setPayFor(student)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white/80 text-sky-700 border border-sky-100">{session === 'ofp' ? 'ОФП' : 'Р'}</button>
              </div>
              {notice && <div className={`mb-3 rounded-xl border px-3 py-2 text-xs font-semibold ${notice.cls}`}>{notice.label}</div>}
              <div className="grid grid-cols-3 gap-2">
                {STATUS_BTNS.map((button) => (
                  <button key={button.id} onClick={() => mark(student, button.id)} disabled={saving} className={`py-3 rounded-xl font-semibold text-sm transition-all active:scale-95 disabled:opacity-50 ${record?.status === button.id ? `${button.cls} text-white shadow-md` : 'bg-white/80 text-sky-800 border border-white'}`}>
                    {button.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 mt-2">
                <input defaultValue={record?.comment ?? ''} onBlur={(event) => event.target.value !== (record?.comment ?? '') && saveComment(student, event.target.value)} placeholder="Комментарий тренера..." className="min-w-0 flex-1 text-sm bg-white/70 border border-white rounded-xl px-3 py-2 text-sky-950 placeholder:text-sky-600/60" />
                <button onClick={() => openCertificate(student)} className="flex-shrink-0 rounded-xl px-2.5 py-2 text-xs font-semibold text-sky-700 bg-sky-100 border border-sky-200" aria-label="Оформить справку">❄️</button>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={calendarOpen} title="Выбор даты тренировки" onClose={() => setCalendarOpen(false)}>
        <Calendar marks={{}} onPickDate={(picked) => { setDate(picked); setCalendarOpen(false); }} selected={date} />
      </Modal>

      <Modal open={!!payFor} title={session === 'ofp' ? 'Оплата ОФП' : 'Разовая оплата'} onClose={() => setPayFor(null)}>
        <p className="text-sky-800 text-sm mb-4">Зафиксировать оплату ({formatDate(date)}) для {payFor?.name}?</p>
        <button onClick={async () => { if (payFor) await paySingle(payFor); }} className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3">Подтвердить оплату</button>
      </Modal>

      <Modal open={!!certificateFor} title="❄️ Оформить справку" onClose={() => setCertificateFor(null)}>
        <div className="space-y-4">
          <p className="text-sm text-sky-800">Укажите период болезни для {certificateFor?.name}. Пропуски за эти даты будут возвращены в абонемент.</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-sky-700">Болел с<input type="date" value={certificateFrom} onChange={(event) => setCertificateFrom(event.target.value)} className="w-full mt-1 border border-sky-200 rounded-xl px-3 py-2.5" /></label>
            <label className="text-xs text-sky-700">по<input type="date" value={certificateTo} onChange={(event) => setCertificateTo(event.target.value)} className="w-full mt-1 border border-sky-200 rounded-xl px-3 py-2.5" /></label>
          </div>
          <label className="flex items-center gap-2 text-sm text-sky-900"><input type="checkbox" checked={certificateConfirmed} onChange={(event) => setCertificateConfirmed(event.target.checked)} className="h-4 w-4 accent-sky-600" /> Справка предоставлена</label>
          <button onClick={applyCertificate} disabled={!certificateConfirmed || certificateFrom > certificateTo || saving} className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40">Сохранить справку</button>
        </div>
      </Modal>
    </div>
  );
}
