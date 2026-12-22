/*
# Chats rework: thread types, recipient, read receipts, realtime

1. Plain-English summary
   Makes chats work between all three roles (parent, coach, director):
   parent↔coach, parent↔director, coach↔director. Every message now stores
   who it is for and when it was read, so unread counters and "прочитано"
   status are possible. A coach↔director chat does not concern one student,
   so the student link becomes optional.

2. Modified tables
   - `messages`: student_id becomes nullable (coach↔director chats have no
     student); thread check extended with 'director_coach' (coach↔director
     thread); + recipient text (sender of the other side: 'parent' | 'coach'
     | 'director'); + read_at timestamptz (NULL = unread).

3. Realtime
   - messages added to the supabase_realtime publication so new messages
     appear without page refresh.

4. Security
   - No policy changes: existing open anon/authenticated CRUD policies apply.
*/
ALTER TABLE public.messages ALTER COLUMN student_id DROP NOT NULL;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_thread_check;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_thread_check CHECK (thread IN ('coach','director','director_coach'));

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS recipient text,
  ADD COLUMN IF NOT EXISTS read_at timestamptz;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_recipient_check;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_recipient_check CHECK (recipient IN ('parent','coach','director'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO anon, authenticated;
