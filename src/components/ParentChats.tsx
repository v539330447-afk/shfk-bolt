import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { MessageThread, Student } from '@/lib/types';

const AUTO_KEY = 'director-autoreply-sent';

interface Props {
  student: Student;
  data: AppData;
  isCoach: boolean;
}

export default function ParentChats({ student, data, isCoach }: Props) {
  const [thread, setThread] = useState<MessageThread>('coach');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const msgs = data.messages.filter((m) => m.student_id === student.id && m.thread === thread);

  // Автоответ директора при первом открытии чата
  useEffect(() => {
    if (thread !== 'director' || isCoach) return;
    const already = localStorage.getItem(AUTO_KEY + student.id);
    if (already) return;
    localStorage.setItem(AUTO_KEY + student.id, '1');
    supabase.from('messages').insert({
      student_id: student.id,
      thread: 'director',
      sender: 'director',
      body: 'Здравствуйте! Напишите ваш вопрос, руководитель ответит в ближайшее время',
    }).then();
  }, [thread, student.id, isCoach]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length, thread]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setText('');
    const { error } = await supabase.from('messages').insert({
      student_id: student.id,
      thread,
      sender: isCoach ? 'coach' : 'parent',
      body,
    });
    setSending(false);
    if (error) {
      console.error('message send failed', error);
      alert('Сообщение не отправлено: ' + error.message);
    }
  }

  const tabs: { id: MessageThread; label: string }[] = isCoach
    ? [{ id: 'coach', label: 'Чат с родителем' }]
    : [
        { id: 'coach', label: 'Чат с тренером' },
        { id: 'director', label: 'Чат с директором' },
      ];

  return (
    <div className="flex flex-col h-[calc(100vh-190px)]">
      {tabs.length > 1 && (
        <div className="flex gap-2 mb-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setThread(t.id)}
              className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${
                thread === t.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-2 pb-2">
        {msgs.length === 0 && (
          <p className="text-center text-sm text-slate-400 mt-8">Сообщений пока нет</p>
        )}
        {msgs.map((m) => {
          const mine = isCoach ? m.sender === 'coach' : m.sender === 'parent';
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                  mine
                    ? 'bg-amber-500 text-slate-900 rounded-br-md'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                }`}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className={`text-[10px] mt-1 ${mine ? 'text-slate-700/70' : 'text-slate-400'}`}>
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
