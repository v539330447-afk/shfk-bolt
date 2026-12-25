import { useState } from 'react';
import { ChevronLeft, ChevronRight, Snowflake } from 'lucide-react';
import { monthLabel, todayISO } from '@/lib/utils';

export type DayMark = 'present' | 'absent' | 'sick' | 'future' | 'training' | 'none';

interface Props {
  marks: Record<string, DayMark>;
  comments?: Record<string, string>;
  onPickDate?: (iso: string) => void;
  selected?: string;
}

const dotColor: Record<DayMark, string> = {
  present: 'bg-emerald-500',
  absent: 'bg-red-500',
  sick: 'bg-sky-500',
  future: 'bg-slate-300',
  training: 'bg-slate-300',
  none: '',
};

export default function Calendar({ marks, comments, onPickDate, selected }: Props) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayISO();

  const cells: (Date | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];

  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => setCursor(new Date(year, month - 1, 1))}
          className="p-1.5 rounded-lg text-slate-500 active:bg-slate-100"
        >
          <ChevronLeft size={20} />
        </button>
        <p className="font-semibold text-slate-800 capitalize">{monthLabel(cursor)}</p>
        <button
          onClick={() => setCursor(new Date(year, month + 1, 1))}
          className="p-1.5 rounded-lg text-slate-500 active:bg-slate-100"
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400 mb-1">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const dISO = iso(d);
          const wd = d.getDay();
          const isTraining = wd === 1 || wd === 4;
          const mark = marks[dISO] ?? (isTraining ? 'training' : 'none');
          const isToday = dISO === today;
          return (
            <button
              key={dISO}
              onClick={() => isTraining && onPickDate?.(dISO)}
              className={`relative aspect-square flex flex-col items-center justify-center rounded-lg text-sm transition-colors
                ${onPickDate && isTraining ? 'cursor-pointer' : 'cursor-default'}
                ${selected === dISO ? 'ring-2 ring-sky-500' : ''}
                ${isToday ? 'bg-sky-50' : ''}
                ${isTraining ? 'text-slate-800' : 'text-slate-400'}`}
            >
              <span className={isTraining ? 'font-semibold' : ''}>{d.getDate()}</span>
              {mark === 'sick' ? <Snowflake size={12} className="mt-0.5 text-sky-500" /> : <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${dotColor[mark]}`} />}
              {isTraining && mark === 'training' && (
                <span className="absolute inset-0 rounded-lg border border-dashed border-slate-300" />
              )}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[11px] text-slate-500">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />был</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" />пропуск</span>
        <span className="flex items-center gap-1"><Snowflake size={12} className="text-sky-500" />болел · заморозка</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-300" />будущая тренировка</span>
      </div>
      {comments && Object.keys(comments).length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-3 space-y-1.5">
          {Object.entries(comments).map(([d, c]) => (
            <p key={d} className="text-xs text-slate-600">
              <span className="font-medium">{d.slice(8)}.{d.slice(5, 7)}:</span> {c}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
