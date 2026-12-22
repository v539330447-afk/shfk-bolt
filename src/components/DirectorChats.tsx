import { useState } from 'react';
import ChatList from '@/components/ChatList';
import type { AppData } from '@/lib/data';
import type { MessageThread } from '@/lib/types';

interface Props {
  data: AppData;
  asDirector: boolean;
}

export default function DirectorChats({ data, asDirector }: Props) {
  const me = asDirector ? 'director' : 'coach';
  const [thread, setThread] = useState<MessageThread>(asDirector ? 'director' : 'coach');
  const tabs: { id: MessageThread; label: string }[] = asDirector
    ? [{ id: 'director', label: 'Родители' }, { id: 'director_coach', label: 'Тренеры' }]
    : [{ id: 'coach', label: 'Родители' }, { id: 'director_coach', label: 'Директор' }];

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
      {thread === 'director_coach' ? (
        <CoachDirectorChat data={data} me={me} />
      ) : (
        <ChatList data={data} me={me} thread={thread} readOnly={false} />
      )}
    </div>
  );
}

/** Прямой чат тренер ↔ директор без привязки к ученику. */
function CoachDirectorChat({ data, me }: { data: AppData; me: 'coach' | 'director' }) {
  return <ChatList data={data} me={me} thread="director_coach" student={null} />;
}
