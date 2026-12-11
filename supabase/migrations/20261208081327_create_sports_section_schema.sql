/*
# Sports section app schema (anonymous-ID app, no Supabase auth)

1. Plain-English summary
   Single-tenant app for a children's sports section. Parents log in with a
   child access code; there is NO Supabase sign-in, so the entire app runs as
   the `anon` role. All data is intentionally shared between the parent,
   coach, and director views.

2. New Tables
   - `students` — children: name, photo url, access_code (unique, format JSR-1234), balance of remaining sessions, subscription type (A8/A4/R/none), subscription_end date, extra session count, extra payment status.
   - `settings` — single-row app settings: prices for A8, A4, R (single), extra session.
   - `attendance` — coach marks: student_id, date, status (present/absent/sick), comment.
   - `payments` — payment records: student_id, kind (A8/A4/R/extra), amount, paid_at date.
   - `extra_requests` — parent requests for extra training: student_id, date, time, comment, status (new/confirmed/done), paid boolean.
   - `medical_notes` — parent-uploaded sick notes: student_id, file url, date_from, date_to, status (pending/approved/rejected).
   - `messages` — chat: student_id, thread (coach/director), sender (parent/coach/director), body, created_at.

3. Security
   - RLS enabled on every table with `USING (true)` / `WITH CHECK (true)` policies
     scoped `TO anon, authenticated` — intentional: the app has no sign-in and
     all data is shared by design (access codes are the only identifier).
   - Full CRUD grants to `anon` and `authenticated` on all tables and sequences.
*/

CREATE TABLE IF NOT EXISTS students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  photo_url text,
  access_code text UNIQUE NOT NULL,
  balance integer NOT NULL DEFAULT 0,
  sub_type text NOT NULL DEFAULT 'none' CHECK (sub_type IN ('none','A8','A4','R')),
  sub_end date,
  extra_count integer NOT NULL DEFAULT 0,
  extra_paid boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  price_a8 integer NOT NULL DEFAULT 4000,
  price_a4 integer NOT NULL DEFAULT 2200,
  price_r integer NOT NULL DEFAULT 600,
  price_extra integer NOT NULL DEFAULT 500
);

CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present','absent','sick')),
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, date)
);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('A8','A4','R','extra')),
  amount integer NOT NULL DEFAULT 0,
  paid_at date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS extra_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  requested_date date NOT NULL,
  requested_time text NOT NULL DEFAULT '',
  comment text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','done')),
  paid boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS medical_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  file_url text NOT NULL DEFAULT '',
  date_from date NOT NULL,
  date_to date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  thread text NOT NULL CHECK (thread IN ('coach','director')),
  sender text NOT NULL CHECK (sender IN ('parent','coach','director')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS attendance_student_idx ON attendance(student_id);
CREATE INDEX IF NOT EXISTS attendance_date_idx ON attendance(date);
CREATE INDEX IF NOT EXISTS payments_student_idx ON payments(student_id);
CREATE INDEX IF NOT EXISTS extra_requests_student_idx ON extra_requests(student_id);
CREATE INDEX IF NOT EXISTS medical_notes_student_idx ON medical_notes(student_id);
CREATE INDEX IF NOT EXISTS messages_student_thread_idx ON messages(student_id, thread);

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE extra_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON students, settings, attendance, payments, extra_requests, medical_notes, messages TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

DROP POLICY IF EXISTS "students_read" ON students;
CREATE POLICY "students_read" ON students FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "students_insert" ON students;
CREATE POLICY "students_insert" ON students FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "students_update" ON students;
CREATE POLICY "students_update" ON students FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "students_delete" ON students;
CREATE POLICY "students_delete" ON students FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "settings_read" ON settings;
CREATE POLICY "settings_read" ON settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "settings_write" ON settings;
CREATE POLICY "settings_write" ON settings FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "attendance_read" ON attendance;
CREATE POLICY "attendance_read" ON attendance FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "attendance_insert" ON attendance;
CREATE POLICY "attendance_insert" ON attendance FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "attendance_update" ON attendance;
CREATE POLICY "attendance_update" ON attendance FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "attendance_delete" ON attendance;
CREATE POLICY "attendance_delete" ON attendance FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "payments_read" ON payments;
CREATE POLICY "payments_read" ON payments FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "payments_insert" ON payments;
CREATE POLICY "payments_insert" ON payments FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "payments_delete" ON payments;
CREATE POLICY "payments_delete" ON payments FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "extra_requests_read" ON extra_requests;
CREATE POLICY "extra_requests_read" ON extra_requests FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "extra_requests_insert" ON extra_requests;
CREATE POLICY "extra_requests_insert" ON extra_requests FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "extra_requests_update" ON extra_requests;
CREATE POLICY "extra_requests_update" ON extra_requests FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "extra_requests_delete" ON extra_requests;
CREATE POLICY "extra_requests_delete" ON extra_requests FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "medical_notes_read" ON medical_notes;
CREATE POLICY "medical_notes_read" ON medical_notes FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "medical_notes_insert" ON medical_notes;
CREATE POLICY "medical_notes_insert" ON medical_notes FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "medical_notes_update" ON medical_notes;
CREATE POLICY "medical_notes_update" ON medical_notes FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "medical_notes_delete" ON medical_notes;
CREATE POLICY "medical_notes_delete" ON medical_notes FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "messages_read" ON messages;
CREATE POLICY "messages_read" ON messages FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "messages_insert" ON messages;
CREATE POLICY "messages_insert" ON messages FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "messages_delete" ON messages;
CREATE POLICY "messages_delete" ON messages FOR DELETE TO anon, authenticated USING (true);
