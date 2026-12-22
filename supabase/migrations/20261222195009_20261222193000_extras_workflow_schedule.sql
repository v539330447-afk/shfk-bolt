/*
# Extras workflow: extra-only students, coach assignment, statuses, reschedule, schedule approval

1. Plain-English summary
   - Students can be created "только на подкатки" (no group): such students are
     excluded from group journals.
   - A coach (1/2/3) or the director (coach_no = 0) is assigned to every extra
     session. Director-assigned sessions for himself are visible only to the
     director; coaches see sessions of their own number.
   - Extra statuses extended: назначен(scheduled/confirmed/new), проведён(done),
     не состоялся(no_show), отменён(cancelled). Cancelled/no_show sessions do
     not create debt or subtract lessons.
   - Reschedule requests: proposed date/time/comment by one side, the other
     side approves or declines; while pending the status shows
     "ожидает подтверждения".
   - New `schedule` table: director-approved weekly schedule. Parents see only
     approved rows.

2. Modified tables
   - `students`: + extra_only boolean NOT NULL DEFAULT false.
   - `extra_requests`: status CHECK extended with 'no_show','cancelled','pending_reschedule';
     + coach_no integer (0 = director, 1..3 = coach); + reschedule_date date,
     reschedule_time text, reschedule_comment text, reschedule_by text
     ('parent'|'coach'|'director'), reschedule_status text ('pending'|'approved'|'declined').

3. New tables
   - `schedule`: id, day_of_week int (1=Mon..7=Sun), time text, group_no int NULL,
     title text, approved boolean NOT NULL DEFAULT false, created_at.

4. Realtime
   - extra_requests, students, schedule added to supabase_realtime publication.

5. Security
   - RLS on schedule with open anon/authenticated CRUD (single-tenant, no auth);
     grants for all touched tables.
*/
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS extra_only boolean NOT NULL DEFAULT false;

ALTER TABLE public.extra_requests DROP CONSTRAINT IF EXISTS extra_requests_status_check;
ALTER TABLE public.extra_requests
  ADD CONSTRAINT extra_requests_status_check
  CHECK (status IN ('new','confirmed','done','no_show','cancelled','pending_reschedule'));

ALTER TABLE public.extra_requests
  ADD COLUMN IF NOT EXISTS coach_no integer,
  ADD COLUMN IF NOT EXISTS reschedule_date date,
  ADD COLUMN IF NOT EXISTS reschedule_time text,
  ADD COLUMN IF NOT EXISTS reschedule_comment text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reschedule_by text,
  ADD COLUMN IF NOT EXISTS reschedule_status text;

ALTER TABLE public.extra_requests DROP CONSTRAINT IF EXISTS extra_requests_reschedule_by_check;
ALTER TABLE public.extra_requests
  ADD CONSTRAINT extra_requests_reschedule_by_check CHECK (reschedule_by IN ('parent','coach','director'));
ALTER TABLE public.extra_requests DROP CONSTRAINT IF EXISTS extra_requests_reschedule_status_check;
ALTER TABLE public.extra_requests
  ADD CONSTRAINT extra_requests_reschedule_status_check CHECK (reschedule_status IN ('pending','approved','declined'));

CREATE TABLE IF NOT EXISTS public.schedule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  time text NOT NULL DEFAULT '',
  group_no integer,
  title text NOT NULL DEFAULT '',
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.schedule ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "schedule_read" ON public.schedule;
CREATE POLICY "schedule_read" ON public.schedule FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "schedule_insert" ON public.schedule;
CREATE POLICY "schedule_insert" ON public.schedule FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "schedule_update" ON public.schedule;
CREATE POLICY "schedule_update" ON public.schedule FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "schedule_delete" ON public.schedule;
CREATE POLICY "schedule_delete" ON public.schedule FOR DELETE TO anon, authenticated USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.extra_requests TO anon, authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.extra_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule;
