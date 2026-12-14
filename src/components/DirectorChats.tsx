import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { Send, Search } from 'lucide-react';
import Avatar from '@/components/Avatar';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { Student } from '@/lib/types';

interface Props {
  data: AppData;
  asDirector: boolean;
}

function DirectorChatsInner({ data, asDirector }: Props): React.ReactElement {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const thread = asDirector ? 'director' : 'coach';

  const lastMsg = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of data.messages) {
      if (m.thread !== thread) continue;
      if (!map.has(m.student_id) || map.get(m.student_id)! < m.created_at) {
        map.set(m.student_id, m.created_at);
      }
    }
    return map;
  }, [data.messages, thread]);

  const list = data.students
    .filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (lastMsg.get(b.id) ?? '').localeCompare(lastMsg.get(a.id) ?? ''));

  const msgs = data.messages.filter((m) => m.student_id === activeId && m.thread === thread);
  const active = data.students.find((s) => s.id === activeId) ?? null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length, activeId]);

  async function send() {
    const body = text.trim();
    if (!body || !activeId || sending) return;
    setSending(true);
    setText('');
    const { error } = await supabase.from('messages').insert({
      student_id: activeId,
      thread,
      sender: asDirector ? 'director' : 'coach',
      body,
    });
    setSending(false);
    if (error) {
      console.error('message send failed', error);
      alert('Сообщение не отправлено: ' + error.message);
    }
  }

  if (!activeId) {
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
          {list.map((s) => {
            const last = data.messages
              .filter((m) => m.student_id === s.id && m.thread === thread)
              .slice(-1)[0];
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
                    {last ? last.body : 'Нет сообщений'}
                  </p>
                </div>
                {last && (
                  <span className="text-[10px] text-slate-400 flex-shrink-0">
                    {new Date(last.created_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-190px)]">
      <button
        onClick={() => setActiveId(null)}
        className="self-start text-sm text-blue-600 mb-2 px-1"
      >
        ← Все чаты
      </button>
      <div className="flex items-center gap-2.5 mb-2">
        <Avatar url={active?.photo_url ?? null} name={active?.name ?? '?'} size={36} />
        <p className="font-semibold text-slate-900 text-sm">{active?.name}</p>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 pb-2">
        {msgs.length === 0 && (
          <p className="text-center text-sm text-slate-400 mt-8">Сообщений пока нет</p>
        )}
        {msgs.map((m) => {
          const mine = m.sender !== 'parent';
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                  mine
                    ? 'bg-slate-900 text-white rounded-br-md'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                }`}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className={`text-[10px] mt-1 ${mine ? 'text-slate-300/80' : 'text-slate-400'}`}>
                  {new Date(m.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                  {mine && ' · ✓ Отправлено'}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="flex gap-2 pt-2 border-t border-slate-200 bg-white">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Ответить родителю..."
          className="flex-1 border border-slate-300 rounded-xl px-4 py-3 text-sm"
        />
        <button
          onClick={send}
          disabled={!text.trim() || sending}
          className="w-12 rounded-xl bg-slate-900 text-white flex items-center justify-center disabled:opacity-40"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}

export function DirectorChats(props: Props): React.ReactElement {
  return <DirectorChatsInner {...props} />;
}

export function CoachChats(props: Props): React.ReactElement {
  return <DirectorChatsInner {...props} asDirector={false} />;
}
