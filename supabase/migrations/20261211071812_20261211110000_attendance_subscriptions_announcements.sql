/*
# Add subscription history fields and targeted announcements

1. Student fields
- `students.paid_date` stores the manually selected start date of the current subscription.
- `students.attended_count` stores the number of attended ice lessons.
- `students.sick_count` stores the number of sick/frozen lesson records.

2. Announcement fields
- `announcements.announcement_type` stores the visible category: transfer, cancellation, or important notice.
- `announcements.group_no` optionally targets one of the three groups; NULL means all groups.

3. Data safety
- Only nullable or defaulted columns are added, so existing students and announcements remain intact.
- The existing single-tenant anon/authenticated CRUD access remains unchanged.

4. Compatibility
- Existing announcement title/body values remain valid.
- Existing students receive safe zero counters and no forced subscription start date.
*/

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS paid_date date,
  ADD COLUMN IF NOT EXISTS attended_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sick_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS announcement_type text NOT NULL DEFAULT 'Важное объявление',
  ADD COLUMN IF NOT EXISTS group_no integer;

UPDATE public.students s
SET attended_count = counts.attended_count,
    sick_count = counts.sick_count
FROM (
  SELECT
    student_id,
    COUNT(*) FILTER (WHERE status = 'present' AND session_type = 'ice')::integer AS attended_count,
    COUNT(*) FILTER (WHERE status = 'sick' AND session_type = 'ice')::integer AS sick_count
  FROM public.attendance
  GROUP BY student_id
) counts
WHERE s.id = counts.student_id;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO anon, authenticated;