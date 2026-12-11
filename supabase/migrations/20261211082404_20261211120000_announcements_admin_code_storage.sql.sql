/*
# Announcements table, director code, student counters, photo storage

1. Plain-English summary
   Completes the schema the app expects: a table for club announcements
   (with type and target group), subscription history counters for students,
   a director access code in settings, and a public storage bucket for
   photos and uploaded medical certificates.

2. New Tables
   - `announcements` — director posts for parents: title, body text,
     announcement_type ('Перенос тренировки' | 'Отмена занятия' | 'Важное объявление'),
     group_no (1-3 or NULL = all groups), created_at.

3. Modified tables
   - `students`: + paid_date date (subscription start), attended_count int
     (attended ice lessons), sick_count int (frozen/sick days). All nullable
     or defaulted, no data loss.
   - `settings`: + admin_code text (director login code, default 'ADMIN-2026').

4. Storage
   - Public bucket `student-photos` (created only if missing) for student
     photos and parent-uploaded medical certificates.
   - Bucket policies: public read, anon/authenticated insert/update/delete.

5. Security
   - RLS enabled on `announcements` with open anon/authenticated CRUD policies
     — the app has no sign-in and posts are intentionally shared with all parents.
   - Grants for anon, authenticated on all touched tables.
*/

CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '',
  body text NOT NULL,
  announcement_type text NOT NULL DEFAULT 'Важное объявление',
  group_no integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS paid_date date,
  ADD COLUMN IF NOT EXISTS attended_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sick_count integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'settings' AND column_name = 'admin_code'
  ) THEN
    ALTER TABLE public.settings ADD COLUMN admin_code text NOT NULL DEFAULT 'ADMIN-2026';
  END IF;
END $$;

INSERT INTO public.settings (id)
SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM public.settings WHERE id = 1);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO anon, authenticated;
GRANT SELECT, UPDATE ON public.settings TO anon, authenticated;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "announcements_read" ON public.announcements;
CREATE POLICY "announcements_read" ON public.announcements
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "announcements_insert" ON public.announcements;
CREATE POLICY "announcements_insert" ON public.announcements
  FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "announcements_update" ON public.announcements;
CREATE POLICY "announcements_update" ON public.announcements
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "announcements_delete" ON public.announcements;
CREATE POLICY "announcements_delete" ON public.announcements
  FOR DELETE TO anon, authenticated USING (true);

INSERT INTO storage.buckets (id, name, public)
SELECT 'student-photos', 'student-photos', true
WHERE NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'student-photos');

DROP POLICY IF EXISTS "student_photos_read" ON storage.objects;
CREATE POLICY "student_photos_read" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'student-photos');
DROP POLICY IF EXISTS "student_photos_insert" ON storage.objects
;
CREATE POLICY "student_photos_insert" ON storage.objects
  FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'student-photos');
DROP POLICY IF EXISTS "student_photos_update" ON storage.objects;
CREATE POLICY "student_photos_update" ON storage.objects
  FOR UPDATE TO anon, authenticated USING (bucket_id = 'student-photos') WITH CHECK (bucket_id = 'student-photos');
DROP POLICY IF EXISTS "student_photos_delete" ON storage.objects;
CREATE POLICY "student_photos_delete" ON storage.objects
  FOR DELETE TO anon, authenticated USING (bucket_id = 'student-photos');
