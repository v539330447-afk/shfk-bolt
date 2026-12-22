import { useState } from 'react';
import ChatRoom from '@/components/ChatRoom';
import type { AppData } from '@/lib/data';
import type { MessageThread, Student } from '@/lib/types';

interface Props {
  student: Student;
  data: AppData;
  isCoach: boolean;
}

export default function ParentChats({ student, data }: Props) {
  const [thread, setThread] = useState<MessageThread>('coach');
  const tabs: { id: MessageThread; label: string }[] = [
    { id: 'coach', label: 'Чат с тренером' },
    { id: 'director', label: 'Чат с директором' },
  ];

  return (
    <div>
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
      <ChatRoom data={data} me="parent" thread={thread} student={student} />
    </div>
  );
}
