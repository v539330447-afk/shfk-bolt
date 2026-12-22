import { useEffect, useMemo, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { Message, MessageSender, MessageThread, Student } from '@/lib/types';

interface Props {
  data: AppData;
  /** Who is looking at the chat: defines which messages are "mine". */
  me: MessageSender;
  /** Thread key: 'coach' = parent↔coach, 'director' = parent↔director, 'director_coach' = coach↔director. */
  thread: MessageThread;
  /** Parent's student for parent↔X chats (optional for coach↔director). */
  student?: Student | null;
  /** For coach/director: the other side's student context when picking a parent. */
  manageMode?: boolean;
}

export function unreadCount(data: AppData, me: MessageSender, thread: MessageThread, studentId?: string | null): number {
  return data.messages.filter(
    (m) => m.thread === thread && m.recipient === me && !m.read_at &&
      (studentId == null || m.student_id === studentId),
  ).length;
}

export default function ChatRoom({ data, me, thread, student = null }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const studentId = thread === 'director_coach' ? null : student?.id ?? null;

  const msgs = useMemo(() => data.messages
    .filter((m) => m.thread === thread && (studentId == null || m.student_id === studentId))
    .sort((a, b) => a.created_at.localeCompare(b.created_at)),
  [data.messages, thread, studentId]);

  const myThreadKey = `${me}-${thread}-${studentId ?? 'none'}`;
  const seenKey = 'chat-seen-' + myThreadKey;
  const [seenIds, setSeenIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(seenKey) ?? '[]') as string[]; } catch { return []; }
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length]);

  // Отмечаем входящие как прочитанные (в базе) и локально
  useEffect(() => {
    const unread = msgs.filter((m) => m.recipient === me && !m.read_at && !seenIds.includes(m.id));
    if (unread.length === 0) return;
    setSeenIds((prev) => {
      const next = [...prev, ...unread.map((m) => m.id)];
      localStorage.setItem(seenKey, JSON.stringify(next));
      return next;
    });
    (async () => {
      const { error } = await supabase
        .from('messages')
        .update({ read_at: new Date().toISOString() })
        .in('id', unread.map((m) => m.id));
      if (error) console.error('read receipt failed', error);
    })();
  }, [msgs, me, seenIds, seenKey]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    const recipient: MessageSender = thread === 'coach'
      ? (me === 'parent' ? 'coach' : 'parent')
      : thread === 'director'
        ? (me === 'parent' ? 'director' : 'parent')
        : (me === 'director' ? 'coach' : 'director');
    setSending(true);
    setText('');
    const { error } = await supabase.from('messages').insert({
      student_id: studentId,
      thread,
      sender: me,
      recipient,
      body,
    });
    setSending(false);
    if (error) {
      console.error('message send failed', error);
      alert('Сообщение не отправлено: ' + error.message);
    }
  }

  function timeOf(m: Message): string {
    return new Date(m.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  return (
    <div className="flex flex-col h-[calc(100vh-190px)]">
      <div className="flex-1 overflow-y-auto space-y-2 pb-2">
        {msgs.length === 0 && (
          <p className="text-center text-sm text-slate-400 mt-8">Сообщений пока нет</p>
        )}
        {msgs.map((m) => {
          const mine = m.sender === me;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                mine
                  ? 'bg-amber-500 text-slate-900 rounded-br-md'
                  : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
              }`}>
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className={`text-[10px] mt-1 ${mine ? 'text-slate-700/70' : 'text-slate-400'}`}>
                  {timeOf(m)}
                  {mine && (m.read_at ? ' · ✓ Прочитано' : ' · ✓ Отправлено')}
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
          placeholder="Введите сообщение..."
          className="flex-1 border border-slate-300 rounded-xl px-4 py-3 text-sm"
        />
        <button
          onClick={send}
          disabled={!text.trim() || sending}
          className="w-12 rounded-xl bg-amber-500 text-slate-900 flex items-center justify-center disabled:opacity-40"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
