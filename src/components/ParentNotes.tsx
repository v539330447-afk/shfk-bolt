import { useRef, useState } from 'react';
import { FileUp, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { Student } from '@/lib/types';
import { formatDate, todayISO } from '@/lib/utils';

interface Props {
  student: Student;
  data: AppData;
}

export default function ParentNotes({ student, data }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mine = data.medical.filter((m) => m.student_id === student.id);

  async function submit() {
    if (!file) return;
    setSending(true);
    setError(null);
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `notes/${student.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('student-photos')
        .upload(path, file, { upsert: false });
      if (upErr) throw upErr;
      const url = supabase.storage.from('student-photos').getPublicUrl(path).data.publicUrl;
      const { error: insErr } = await supabase.from('medical_notes').insert({
        student_id: student.id,
        file_url: url,
        date_from: from,
        date_to: to,
        status: 'pending',
      });
      if (insErr) throw insErr;
      setFile(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось отправить справку');
    } finally {
      setSending(false);
    }
  }

  const statusView = {
    pending: { icon: Clock, text: 'На проверке', cls: 'text-amber-600' },
    approved: { icon: CheckCircle2, text: 'Подтверждена — занятия продлены', cls: 'text-emerald-600' },
    rejected: { icon: XCircle, text: 'Отклонена', cls: 'text-red-600' },
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <p className="font-semibold text-slate-800 mb-1">Справка о болезни</p>
        <p className="text-sm text-slate-500 mb-4">
          Прикрепите фото или файл справки и укажите дни болезни. После подтверждения
          директором пропущенные занятия не списываются, а срок абонемента продлевается.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,.pdf"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button
          onClick={() => inputRef.current?.click()}
          className="w-full border-2 border-dashed border-slate-300 rounded-xl py-6 flex flex-col items-center gap-2 text-slate-500 active:bg-slate-50"
        >
          <FileUp size={24} />
          <span className="text-sm font-medium">
            {file ? file.name : 'Прикрепить справку (фото или PDF)'}
          </span>
        </button>
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div>
            <label className="text-xs text-slate-500">Болел с</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
              className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2" />
          </div>
          <div>
            <label className="text-xs text-slate-500">по</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
              className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2" />
          </div>
        </div>
        {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
        <button
          onClick={submit}
          disabled={!file || sending}
          className="w-full mt-4 bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40"
        >
          {sending ? 'Отправка...' : 'Отправить справку'}
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        <p className="p-4 pb-2 font-semibold text-slate-800">Мои справки</p>
        {mine.length === 0 && <p className="px-4 pb-4 text-sm text-slate-400">Справок пока нет.</p>}
        {mine.map((m) => {
          const s = statusView[m.status];
          return (
            <div key={m.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {formatDate(m.date_from)} — {formatDate(m.date_to)}
                </p>
                {m.file_url && (
                  <a href={m.file_url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 underline">
                    открыть файл
                  </a>
                )}
              </div>
              <span className={`flex items-center gap-1 text-xs font-semibold ${s.cls}`}>
                <s.icon size={14} /> {s.text}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
