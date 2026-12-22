import { useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import Avatar from '@/components/Avatar';
import ChatRoom from '@/components/ChatRoom';
import type { AppData } from '@/lib/data';
import type { MessageSender, MessageThread, Student } from '@/lib/types';

interface Props {
  data: AppData;
  me: MessageSender;
  thread: MessageThread;
  /** Fixed student (parent role) — renders the room directly. */
  student?: Student | null;
  /** Director viewing coach↔parent threads read-only. */
  readOnly?: boolean;
}

const threadLabel: Record<MessageThread, string> = {
  coach: 'Чат тренер ↔ родитель',
  director: 'Чат директор ↔ родитель',
  director_coach: 'Чат директор ↔ тренер',
};

export default function ChatList({ data, me, thread, student, readOnly = false }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Чат тренер↔директор: без привязки к ученику, одна общая комната
  if (thread === 'director_coach') {
    return <ChatRoom data={data} me={me} thread={thread} student={null} />;
  }

  const byStudent = useMemo(() => {
    const map = new Map<string, { last: string; at: string; unread: number }>();
    for (const m of data.messages) {
      if (m.thread !== thread || !m.student_id) continue;
      const cur = map.get(m.student_id);
      if (!cur || cur.at < m.created_at) map.set(m.student_id, { last: m.body, at: m.created_at, unread: cur?.unread ?? 0 });
      if (m.recipient === me && !m.read_at) {
        const c = map.get(m.student_id)!;
        c.unread += 1;
      }
    }
    return map;
  }, [data.messages, thread, me]);

  const list = data.students
    .filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (byStudent.get(b.id)?.at ?? '').localeCompare(byStudent.get(a.id)?.at ?? ''));

  if (student) {
    return <ChatRoom data={data} me={me} thread={thread} student={student} />;
  }

  if (activeId) {
    const active = data.students.find((s) => s.id === activeId) ?? null;
    return (
      <div>
        <button onClick={() => setActiveId(null)} className="self-start text-sm text-blue-600 mb-2 px-1 flex items-center gap-1">
          <ArrowLeft size={14} /> Все чаты
        </button>
        <div className="flex items-center gap-2.5 mb-2">
          <Avatar url={active?.photo_url ?? null} name={active?.name ?? '?'} size={36} />
          <div>
            <p className="font-semibold text-slate-900 text-sm">{active?.name}</p>
            <p className="text-[11px] text-slate-400">{threadLabel[thread]}{readOnly ? ' · просмотр' : ''}</p>
          </div>
        </div>
        {readOnly ? (
          <ReadOnlyThread data={data} thread={thread} studentId={activeId} />
        ) : (
          <ChatRoom data={data} me={me} thread={thread} student={active} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск ученика..."
          className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-sm"
        />
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {list.length === 0 && <p className="p-4 text-sm text-slate-400">Учеников нет.</p>}
        {list.map((s) => {
          const info = byStudent.get(s.id);
          return (
            <button
              key={s.id}
              onClick={() => setActiveId(s.id)}
              className="w-full flex items-center gap-3 p-4 text-left active:bg-slate-50"
            >
              <Avatar url={s.photo_url} name={s.name} size={44} />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-900 text-sm">{s.name}</p>
                <p className="text-xs text-slate-400 truncate">
                  {info ? info.last : 'Нет сообщений'}
                </p>
              </div>
              {info && info.unread > 0 && (
                <span className="flex-shrink-0 bg-rose-500 text-white text-[11px] font-bold rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center">
                  {info.unread}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReadOnlyThread({ data, thread, studentId }: { data: AppData; thread: MessageThread; studentId: string }) {
  const msgs = data.messages
    .filter((m) => m.thread === thread && m.student_id === studentId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (msgs.length === 0) return <p className="text-center text-sm text-slate-400 mt-8">Сообщений пока нет</p>;
  return (
    <div className="space-y-2 pb-4">
      {msgs.map((m) => (
        <div key={m.id} className={`flex ${m.sender === 'parent' ? 'justify-start' : 'justify-end'}`}>
          <div className="max-w-[80%] rounded-2xl px-4 py-2.5 text-sm bg-white border border-slate-200 text-slate-800">
            <p className="text-[10px] uppercase tracking-wide text-slate-400 mb-0.5">
              {m.sender === 'parent' ? 'Родитель' : m.sender === 'coach' ? 'Тренер' : 'Директор'}
            </p>
            <p className="whitespace-pre-wrap">{m.body}</p>
            <p className="text-[10px] mt-1 text-slate-400">
              {new Date(m.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
