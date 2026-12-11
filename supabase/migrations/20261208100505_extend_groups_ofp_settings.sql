/*
# Extended settings, groups, coach codes, OFP and extra durations

1. Plain-English summary
   Adds club logo (base64), group names, coach access codes to settings;
   adds group and OFP flags to students; distinguishes ice/OFP attendance
   and extra session durations (30/45/60 min).

2. Modified tables
   - `settings`: + logo_base64 text, group1..group3 text, coach1..coach3 text,
     coach_guest text, price_extra30/45/60 int, price_ofp int, price_ofp_sub int.
   - `students`: + group_no int (1-3, default 1), ofp boolean (default false).
   - `attendance`: + session_type text ('ice'|'ofp', default 'ice');
     old unique(student_id, date) constraint replaced by unique(student_id, date, session_type).
   - `payments`: kind CHECK extended with 'extra30','extra45','extra60','ofp','ofp_sub'.
   - `extra_requests`: + duration int default 60 (minutes); status CHECK unchanged.

3. Security
   No policy changes — existing open anon policies still apply to new columns.
*/

ALTER TABLE settings
  ADD COLUMN IF NOT EXISTS logo_base64 text,
  ADD COLUMN IF NOT EXISTS group1 text NOT NULL DEFAULT 'Группа 1',
  ADD COLUMN IF NOT EXISTS group2 text NOT NULL DEFAULT 'Группа 2',
  ADD COLUMN IF NOT EXISTS group3 text NOT NULL DEFAULT 'Группа 3',
  ADD COLUMN IF NOT EXISTS coach1 text NOT NULL DEFAULT 'TRENER-1',
  ADD COLUMN IF NOT EXISTS coach2 text NOT NULL DEFAULT 'TRENER-2',
  ADD COLUMN IF NOT EXISTS coach3 text NOT NULL DEFAULT 'TRENER-3',
  ADD COLUMN IF NOT EXISTS coach_guest text NOT NULL DEFAULT 'TRENER-GOST',
  ADD COLUMN IF NOT EXISTS price_extra30 integer NOT NULL DEFAULT 500,
  ADD COLUMN IF NOT EXISTS price_extra45 integer NOT NULL DEFAULT 700,
  ADD COLUMN IF NOT EXISTS price_extra60 integer NOT NULL DEFAULT 900,
  ADD COLUMN IF NOT EXISTS price_ofp integer NOT NULL DEFAULT 400,
  ADD COLUMN IF NOT EXISTS price_ofp_sub integer NOT NULL DEFAULT 3000;

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS group_no integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS ofp boolean NOT NULL DEFAULT false;

ALTER TABLE attendance
  ADD COLUMN IF NOT EXISTS session_type text NOT NULL DEFAULT 'ice';

ALTER TABLE attendance DROP CONSTRAINT IF EXISTS attendance_student_id_date_key;
ALTER TABLE attendance
  ADD CONSTRAINT attendance_student_date_type_key UNIQUE (student_id, date, session_type);

ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_kind_check;
ALTER TABLE payments
  ADD CONSTRAINT payments_kind_check CHECK (kind IN ('A8','A4','R','extra','extra30','extra45','extra60','ofp','ofp_sub'));

ALTER TABLE extra_requests
  ADD COLUMN IF NOT EXISTS duration integer NOT NULL DEFAULT 60;
