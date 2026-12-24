import { useMemo, useState } from 'react';
import { AlertTriangle, Bell, Snowflake } from 'lucide-react';
import Avatar from '@/components/Avatar';
import Calendar, { type DayMark } from '@/components/Calendar';
import type { AppData } from '@/lib/data';
import { daysLeft, formatDate, formatMoney, isSubExpired } from '@/lib/utils';
import type { Student } from '@/lib/types';

interface Props {
  student: Student;
  data: AppData;
}

export default function ParentMain({ student, data }: Props) {
  const [acknowledged, setAcknowledged] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('section-acknowledged-announcements') ?? '[]') as string[]; } catch { return []; }
  });
  const expired = student.balance <= 0 || isSubExpired(student);
  const left = daysLeft(student.sub_end);
  const isTrainingDayToday = [1, 4].includes(new Date().getDay());
  const lastLesson = !expired && isTrainingDayToday && (student.balance === 1 || left === 0);
  const warning = !expired && !lastLesson && (student.balance <= 2 || left <= 7);
  const announcements = data.announcements.filter((announcement) => announcement.group_no == null || announcement.group_no === student.group_no).filter((announcement) => !acknowledged.includes(announcement.id)).slice(0, 3);

  const { marks, comments } = useMemo(() => {
    const nextMarks: Record<string, DayMark> = {};
    const nextComments: Record<string, string> = {};
    for (const attendance of data.attendance) {
      if (attendance.student_id !== student.id || attendance.session_type !== 'ice') continue;
      nextMarks[attendance.date] = attendance.status;
      if (attendance.comment) nextComments[attendance.date] = attendance.comment;
    }
    return { marks: nextMarks, comments: nextComments };
  }, [data.attendance, student.id]);

  function acknowledge(id: string) {
    const next = [...acknowledged, id];
    setAcknowledged(next);
    localStorage.setItem('section-acknowledged-announcements', JSON.stringify(next));
  }

  return (
    <div className="space-y-4">
      {announcements.map((announcement) => (
        <div key={announcement.id} className="bg-sky-50 border border-sky-200 rounded-2xl p-4">
          <div className="flex items-start gap-3"><Bell size={19} className="text-sky-600 mt-0.5 flex-shrink-0" /><div className="min-w-0 flex-1"><p className="text-[11px] uppercase tracking-wide text-sky-600 font-semibold">{announcement.announcement_type}</p><p className="font-semibold text-sky-950 mt-0.5">{announcement.title}</p><p className="text-sm text-sky-800 mt-1 whitespace-pre-wrap">{announcement.body}</p></div></div>
          <button onClick={() => acknowledge(announcement.id)} className="mt-3 w-full rounded-xl bg-white border border-sky-200 text-sky-700 py-2 text-sm font-semibold">Ознакомлен</button>
        </div>
      ))}

      {expired && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 flex gap-3 items-start"><AlertTriangle size={20} className="mt-0.5 flex-shrink-0" /><div><p className="font-semibold">Абонемент закончился</p><p className="text-sm">Продлите абонемент у тренера или директора.</p></div></div>}
      {lastLesson && <div className="bg-sky-100 border border-sky-300 text-sky-900 rounded-2xl p-4 flex gap-3 items-start"><AlertTriangle size={20} className="mt-0.5 flex-shrink-0" /><div><p className="font-semibold">Сегодня последнее занятие — просим оплатить</p><p className="text-sm">Продлите абонемент у тренера или директора.</p></div></div>}
      {warning && <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-4 flex gap-3 items-start"><AlertTriangle size={20} className="mt-0.5 flex-shrink-0" /><div><p className="font-semibold">Скоро закончится абонемент</p><p className="text-sm">{student.balance <= 2 ? `Осталось ${student.balance} занятия.` : `До окончания срока ${left} дн.`}</p></div></div>}

      <div className="bg-gradient-to-br from-sky-600 to-blue-500 text-white rounded-3xl p-5 shadow-lg shadow-sky-200">
        <div className="flex items-center gap-4"><Avatar url={student.photo_url} name={student.name} size={64} /><div className="min-w-0"><p className="text-lg font-bold truncate">{student.name}</p><p className="text-sky-100 text-sm font-mono">{student.access_code}</p></div></div>
        <div className="mt-5 flex items-end justify-between"><div><p className="text-sky-100 text-xs uppercase tracking-wide">Остаток занятий</p><p className={`text-6xl font-extrabold leading-none mt-1 ${student.balance <= 1 ? 'text-white' : 'text-sky-100'}`}>{student.balance}</p></div><div className="text-right"><p className="text-sky-100 text-xs uppercase tracking-wide">Абонемент</p><p className="text-xl font-bold">{student.sub_type === 'none' ? '—' : student.sub_type}</p>{student.sub_end && <p className="text-sm mt-1 text-sky-100">Действует до {formatDate(student.sub_end)}</p>}</div></div>
        {student.sick_count > 0 && <span className="inline-flex items-center gap-1 mt-4 bg-white/20 rounded-full px-3 py-1 text-xs font-semibold"><Snowflake size={13} /> ❄️ Заморозка: {student.sick_count}</span>}
        {student.sub_end && <div className="mt-4 bg-white/20 rounded-full h-2 overflow-hidden"><div className="bg-white h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(0, (left / 28) * 100))}%` }} /></div>}
      </div>

      <Calendar marks={marks} comments={comments} />
      <ScheduleBlock data={data} groupNo={student.group_no} />
      <div className="bg-white rounded-2xl border border-sky-100 p-4"><p className="font-semibold text-sky-950 mb-2">Посещаемость</p><p className="text-sm text-sky-700">Был: {student.attended_count} · Болел: {student.sick_count}</p><p className="text-xs text-sky-600/70 mt-1">Голубая снежинка отмечает дни заморозки.</p></div>
      <div className="bg-white rounded-2xl border border-sky-100 p-4"><p className="font-semibold text-sky-950 mb-3">Доп. тренировки</p>{data.extras.filter((extra) => extra.student_id === student.id).length === 0 ? <p className="text-sm text-sky-500">Пока нет подкаток. Запросите на вкладке «Подкатки».</p> : <ul className="space-y-2">{data.extras.filter((extra) => extra.student_id === student.id).slice(0, 5).map((extra) => <li key={extra.id} className="flex items-center justify-between text-sm"><span className="text-sky-800">{formatDate(extra.requested_date)} {extra.requested_time} · {extra.duration ?? 60} мин</span>{extra.paid ? <span className="text-emerald-600 font-medium">Оплачено</span> : <span className="text-rose-600 font-medium">{formatMoney(extra.duration === 30 ? data.settings?.price_extra30 ?? 0 : extra.duration === 45 ? data.settings?.price_extra45 ?? 0 : data.settings?.price_extra60 ?? 0)}</span>}</li>)}</ul>}</div>
    </div>
  );
}

const SCHEDULE_DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

function ScheduleBlock({ data, groupNo }: { data: AppData; groupNo: number }) {
  const approved = data.schedule
    .filter((slot) => slot.approved && (slot.group_no == null || slot.group_no === groupNo))
    .sort((a, b) => a.day_of_week - b.day_of_week || (a.time || '').localeCompare(b.time || ''));
  return (
    <div className="bg-white rounded-2xl border border-sky-100 p-4">
      <p className="font-semibold text-sky-950 mb-2">Расписание тренировок</p>
      {approved.length === 0 ? (
        <p className="text-sm text-sky-500">Расписание ещё не утверждено.</p>
      ) : (
        <ul className="space-y-1.5">
          {approved.map((slot) => (
            <li key={slot.id} className="flex items-center justify-between text-sm">
              <span className="text-sky-800 font-medium">{SCHEDULE_DAYS[slot.day_of_week - 1]}</span>
              <span className="text-sky-600">{slot.time} · {slot.title}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
