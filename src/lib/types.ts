export type SubType = 'none' | 'A8' | 'A4' | 'R';
export type PaymentKind = 'A8' | 'A4' | 'R' | 'extra30' | 'extra45' | 'extra60' | 'ofp' | 'ofp_sub';
export type AttendanceStatus = 'present' | 'absent' | 'sick';
export type SessionType = 'ice' | 'ofp';
export type ExtraStatus = 'new' | 'confirmed' | 'done' | 'no_show' | 'cancelled' | 'pending_reschedule' | 'sick';
export type MedicalStatus = 'pending' | 'approved' | 'rejected';
export type MessageThread = 'coach' | 'director' | 'director_coach';
export type MessageSender = 'parent' | 'coach' | 'director';
export type AnnouncementType = 'Перенос тренировки' | 'Отмена занятия' | 'Важное объявление';
export type CoachEntry = 'coach1' | 'coach2' | 'coach3' | 'guest1' | 'guest2' | 'guest3';

export interface Student {
  id: string;
  name: string;
  photo_url: string | null;
  access_code: string;
  balance: number;
  sub_type: SubType;
  paid_date: string | null;
  sub_end: string | null;
  attended_count: number;
  sick_count: number;
  extra_count: number;
  extra_paid: boolean;
  group_no: number;
  ofp: boolean;
  extra_only: boolean;
  sub_days: string;
  pause_from: string | null;
  pause_to: string | null;
  extra_note: string;
  created_at: string;
}

export interface Settings {
  id: number;
  admin_code: string;
  price_a8: number;
  price_a4: number;
  price_r: number;
  price_extra: number;
  logo_base64: string | null;
  group1: string;
  group2: string;
  group3: string;
  coach1: string;
  coach2: string;
  coach3: string;
  coach_guest: string;
  guest1: string;
  guest2: string;
  guest3: string;
  group_coach1: number;
  group_coach2: number;
  group_coach3: number;
  pay_rates: Record<string, number | null>;
  price_extra30: number;
  price_extra45: number;
  price_extra60: number;
  price_ofp: number;
  price_ofp_sub: number;
}

export interface Attendance {
  id: string;
  student_id: string;
  date: string;
  status: AttendanceStatus;
  comment: string;
  session_type: SessionType;
  created_at: string;
}

export interface Payment {
  id: string;
  student_id: string;
  kind: PaymentKind;
  amount: number;
  paid_at: string;
  created_at: string;
}

export interface ExtraRequest {
  id: string;
  student_id: string;
  requested_date: string;
  requested_time: string;
  comment: string;
  duration: number;
  status: ExtraStatus;
  paid: boolean;
  coach_no: number | null;
  reschedule_date: string | null;
  reschedule_time: string | null;
  reschedule_comment: string;
  reschedule_by: 'parent' | 'coach' | 'director' | null;
  reschedule_status: 'pending' | 'approved' | 'declined' | null;
  created_at: string;
}

export interface MedicalNote {
  id: string;
  student_id: string;
  file_url: string;
  date_from: string;
  date_to: string;
  status: MedicalStatus;
  created_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  announcement_type: AnnouncementType;
  group_no: number | null;
  expires_at: string | null;
  recipient_student: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  student_id: string | null;
  thread: MessageThread;
  sender: MessageSender;
  recipient: MessageSender | null;
  body: string;
  read_at: string | null;
  created_at: string;
}

export type Role = 'parent' | 'coach' | 'director';

export interface ScheduleSlot {
  id: string;
  day_of_week: number;
  time: string;
  group_no: number | null;
  title: string;
  approved: boolean;
  created_at: string;
}

export interface TrainerWorkDay {
  id: string;
  entry_key: string;
  entry_name: string;
  work_date: string;
  group_no: number | null;
  group_coach_name: string;
  record_type: 'own' | 'sub';
  replaced_group_no: number | null;
  amount: number | null;
  created_at: string;
}

export interface Pause {
  id: string;
  student_id: string;
  date_from: string;
  date_to: string;
  created_at: string;
}

export interface Notification {
  id: string;
  recipient: 'parent' | 'coach' | 'director';
  kind: string;
  body: string;
  student_id: string | null;
  read: boolean;
  created_at: string;
}
