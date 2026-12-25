import type { Student } from './types';

export const ADMIN_CODE = 'ADMIN-2026';

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y.slice(2)}`;
}

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}.${m}`;
}

export function daysLeft(iso: string | null | undefined): number {
  if (!iso) return 0;
  const end = new Date(iso + 'T00:00:00').getTime();
  const now = new Date(todayISO() + 'T00:00:00').getTime();
  return Math.ceil((end - now) / 86400000);
}

export function isTrainingDay(d: Date): boolean {
  const wd = d.getDay();
  return wd === 1 || wd === 4;
}

export function nearestTrainingDate(from = new Date()): string {
  const d = new Date(from);
  while (!isTrainingDay(d)) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function isSubExpired(s: Student): boolean {
  if (s.sub_type === 'none' || !s.sub_end) return s.balance <= 0;
  return daysLeft(s.sub_end) < 0;
}

export function isSubExpiring(s: Student): boolean {
  if (s.sub_type === 'none') return s.balance <= 0;
  return s.balance <= 1 || (s.sub_end ? daysLeft(s.sub_end) <= 4 : true);
}

export function generateAccessCode(): string {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `JSR-${n}`;
}

export function formatMoney(n: number): string {
  return n.toLocaleString('ru-RU') + ' ₽';
}

export function monthLabel(d: Date): string {
  return d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

export const RU_MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

export function longDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${RU_MONTHS[m - 1]}`;
}

/** Сжимает фото через canvas до size×size px и возвращает Base64 (jpeg) */
export function compressImage(file: File, size = 150, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(size / img.width, size / img.height, 1);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(objectUrl); reject(new Error('canvas')); return; }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('image')); };
    img.src = objectUrl;
  });
}
