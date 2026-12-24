import ExtrasManager from '@/components/ExtrasManager';
import type { AppData } from '@/lib/data';
import type { Student } from '@/lib/types';

interface Props {
  student: Student;
  data: AppData;
}

export default function ParentExtras({ student, data }: Props) {
  return <ExtrasManager data={data} viewer="parent" coachNo={null} student={student} />;
}
