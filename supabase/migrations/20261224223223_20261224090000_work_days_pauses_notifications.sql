/*
# Учёт дней тренеров, паузы, оповещения, дети на подкатках

1. Новые таблицы
- `trainer_work_days` — учёт отработанных дней тренеров: entry_key/entry_name (вход: Тренер 1-3, Гость 1-3),
  work_date (дата), group_no (группа, может быть null для подкаток), group_coach_name (основной тренер группы),
  record_type ('own' — своя группа / 'sub' — замена), replaced_group_no (чью группу заменяли),
  amount (сумма за конкретный день замены, задаёт директор). Уникальность entry_key+work_date+group_no.
- `pauses` — паузы абонемента: student_id, date_from, date_to.
- `notifications` — оповещения: recipient (parent/coach/director), kind, body, student_id, read.

2. Изменения таблиц (только добавление столбцов, данные не затрагиваются)
- `students`: + sub_days text (дни абонемента, напр. '1,4'), + pause_from date, + pause_to date,
  + extra_note text (заметка тренера/директора по ребёнку на подкатках).
- `extra_requests`: расширена проверка статуса — добавлен статус 'sick' (заболел). Данные сохраняются.
- `announcements`: + expires_at date (дата окончания показа), + recipient_student uuid (получатель — один ученик).
- `settings`: + guest1/guest2/guest3 (гостевые коды входа), + group_coach1/2/3 (основной тренер группы),
  + pay_rates jsonb (ставки зарплаты по каждому входу, задаёт директор).

3. Безопасность
- RLS включён на новых таблицах, политики открытые (single-tenant, вход по коду, anon-клиент),
  полный CRUD для anon + authenticated, как на остальных таблицах проекта.
- GRANT на новые таблицы и последовательности для anon, authenticated, service_role.

4. Важно
- Ни один столбец и ни одна таблица не удаляются и не переименовываются. Данные учеников сохраняются.
*/

-- 1. Новые таблицы -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS trainer_work_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_key text NOT NULL,
  entry_name text NOT NULL,
  work_date date NOT NULL,
  group_no integer,
  group_coach_name text DEFAULT '',
  record_type text NOT NULL DEFAULT 'own' CHECK (record_type IN ('own','sub')),
  replaced_group_no integer,
  amount integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trainer_work_days_unique UNIQUE (entry_key, work_date, group_no)
);

CREATE TABLE IF NOT EXISTS pauses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date_from date NOT NULL,
  date_to date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient text NOT NULL CHECK (recipient IN ('parent','coach','director')),
  kind text NOT NULL DEFAULT 'info',
  body text NOT NULL DEFAULT '',
  student_id uuid,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Новые столбцы -----------------------------------------------------------

ALTER TABLE students ADD COLUMN IF NOT EXISTS sub_days text NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS pause_from date;
ALTER TABLE students ADD COLUMN IF NOT EXISTS pause_to date;
ALTER TABLE students ADD COLUMN IF NOT EXISTS extra_note text NOT NULL DEFAULT '';

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS expires_at date;
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS recipient_student uuid;

ALTER TABLE settings ADD COLUMN IF NOT EXISTS guest1 text NOT NULL DEFAULT 'GUEST-1';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guest2 text NOT NULL DEFAULT 'GUEST-2';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guest3 text NOT NULL DEFAULT 'GUEST-3';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS group_coach1 integer NOT NULL DEFAULT 1;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS group_coach2 integer NOT NULL DEFAULT 2;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS group_coach3 integer NOT NULL DEFAULT 3;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS pay_rates jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Статус 'sick' (заболел) для подкатков: пересоздаём проверку, данные не трогаем
ALTER TABLE extra_requests DROP CONSTRAINT IF EXISTS extra_requests_status_check;
ALTER TABLE extra_requests ADD CONSTRAINT extra_requests_status_check
  CHECK (status = ANY (ARRAY['new'::text,'confirmed'::text,'done'::text,'no_show'::text,'cancelled'::text,'pending_reschedule'::text,'sick'::text]));

-- 3. RLS и политики (открытые, single-tenant — как на всех таблицах проекта) --

ALTER TABLE trainer_work_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE pauses ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "work_days_select" ON trainer_work_days;
CREATE POLICY "work_days_select" ON trainer_work_days FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "work_days_insert" ON trainer_work_days;
CREATE POLICY "work_days_insert" ON trainer_work_days FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "work_days_update" ON trainer_work_days;
CREATE POLICY "work_days_update" ON trainer_work_days FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "work_days_delete" ON trainer_work_days;
CREATE POLICY "work_days_delete" ON trainer_work_days FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "pauses_select" ON pauses;
CREATE POLICY "pauses_select" ON pauses FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "pauses_insert" ON pauses;
CREATE POLICY "pauses_insert" ON pauses FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "pauses_update" ON pauses;
CREATE POLICY "pauses_update" ON pauses FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "pauses_delete" ON pauses;
CREATE POLICY "pauses_delete" ON pauses FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "notifications_select" ON notifications;
CREATE POLICY "notifications_select" ON notifications FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "notifications_insert" ON notifications;
CREATE POLICY "notifications_insert" ON notifications FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "notifications_update" ON notifications;
CREATE POLICY "notifications_update" ON notifications FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "notifications_delete" ON notifications;
CREATE POLICY "notifications_delete" ON notifications FOR DELETE TO anon, authenticated USING (true);

-- 4. GRANT -------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON trainer_work_days, pauses, notifications TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON trainer_work_days, pauses, notifications TO service_role;

-- 5. Realtime ----------------------------------------------------------------

ALTER PUBLICATION supabase_realtime ADD TABLE trainer_work_days;
ALTER PUBLICATION supabase_realtime ADD TABLE pauses;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
