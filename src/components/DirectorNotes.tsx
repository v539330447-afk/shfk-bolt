import { CheckCircle2, XCircle, Clock, Snowflake } from 'lucide-react';
import Avatar from '@/components/Avatar';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import { addDays, longDate } from '@/lib/utils';

interface Props { data: AppData; }

export default function DirectorNotes({ data }: Props) {
  const byId = new Map(data.students.map((student) => [student.id, student]));
  const pending = data.medical.filter((note) => note.status === 'pending');
  const reviewed = data.medical.filter((note) => note.status !== 'pending');

  async function decide(id: string, status: 'approved' | 'rejected') {
    const note = data.medical.find((item) => item.id === id);
    const student = note && byId.get(note.student_id);
    if (status === 'approved' && note && student) {
      const rows = data.attendance.filter((attendance) => attendance.student_id === student.id && attendance.session_type === 'ice' && attendance.status === 'absent' && attendance.date >= note.date_from && attendance.date <= note.date_to);
      const sickDays = Math.max(1, Math.floor((new Date(`${note.date_to}T00:00:00`).getTime() - new Date(`${note.date_from}T00:00:00`).getTime()) / 86400000) + 1);
      for (const row of rows) {
        const { error } = await supabase.from('attendance').upsert({ id: row.id, student_id: row.student_id, date: row.date, status: 'sick', comment: row.comment, session_type: 'ice' }, { onConflict: 'student_id,date,session_type' });
        if (error) { console.error('medical attendance save failed', error); alert('Не удалось подтвердить справку.'); return; }
      }
      const { error } = await supabase.from('students').update({ balance: student.balance + rows.length, sick_count: student.sick_count + rows.length, sub_end: student.sub_end ? addDays(student.sub_end, sickDays) : student.sub_end }).eq('id', student.id);
      if (error) { console.error('medical student save failed', error); alert('Не удалось продлить абонемент.'); return; }
    }
    const { error } = await supabase.from('medical_notes').update({ status }).eq('id', id);
    if (error) { console.error('medical note status save failed', error); alert('Не удалось сохранить решение.'); }
  }

  function card(note: typeof data.medical[number], actions: boolean) {
    const student = byId.get(note.student_id);
    return <div key={note.id} className="bg-white rounded-2xl border border-sky-100 p-4 shadow-sm"><div className="flex items-center gap-3 mb-2"><Avatar url={student?.photo_url ?? null} name={student?.name ?? '?'} size={40} /><div className="flex-1 min-w-0"><p className="font-semibold text-sky-950 truncate">{student?.name ?? 'Ученик'}</p><p className="text-xs text-sky-600/70 font-mono">{student?.access_code}</p></div></div><p className="text-sm text-sky-800">Больничный: {longDate(note.date_from)} — {longDate(note.date_to)}</p>{note.file_url && <a href={note.file_url} target="_blank" rel="noreferrer" className="text-xs text-sky-600 underline">открыть справку</a>}{actions && <div className="flex gap-2 mt-3"><button onClick={() => decide(note.id, 'approved')} className="flex-1 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5"><CheckCircle2 size={15} /> Подтвердить</button><button onClick={() => decide(note.id, 'rejected')} className="flex-1 py-2.5 rounded-xl bg-sky-50 text-sky-700 text-sm font-semibold flex items-center justify-center gap-1.5"><XCircle size={15} /> Отклонить</button></div>}</div>;
  }

  return <div className="space-y-4"><div className="space-y-3"><p className="text-sm font-semibold text-sky-700 uppercase tracking-wide">На проверке ({pending.length})</p>{pending.length === 0 ? <p className="text-sm text-sky-500 bg-white rounded-2xl border border-sky-100 p-4">Новых справок нет.</p> : pending.map((note) => card(note, true))}</div><div className="space-y-3"><p className="text-sm font-semibold text-sky-700 uppercase tracking-wide">Рассмотренные</p>{reviewed.length === 0 ? <p className="text-sm text-sky-500 bg-white rounded-2xl border border-sky-100 p-4">Пока ничего не рассмотрено.</p> : reviewed.map((note) => <div key={note.id} className="relative">{card(note, false)}<span className={`absolute top-3 right-3 flex items-center gap-1 text-xs font-semibold ${note.status === 'approved' ? 'text-emerald-600' : 'text-rose-600'}`}>{note.status === 'approved' ? <CheckCircle2 size={14} /> : <XCircle size={14} />}{note.status === 'approved' ? 'Подтверждена' : 'Отклонена'}</span></div>)}</div><p className="flex items-center gap-1.5 text-xs text-sky-600/70 px-1"><Snowflake size={12} /> Подтверждение возвращает пропуски и продлевает абонемент.</p></div>;
}
