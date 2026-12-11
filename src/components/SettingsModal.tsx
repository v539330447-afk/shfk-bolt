import { useEffect, useRef, useState } from 'react';
import { ImageUp, Save } from 'lucide-react';
import Modal from '@/components/Modal';
import { supabase } from '@/lib/supabase';
import { cacheSettings, type AppData } from '@/lib/data';
import type { Settings } from '@/lib/types';
import { compressImage, formatMoney } from '@/lib/utils';

interface Props {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  onSaved: (s: Settings) => void;
}

const NUM_FIELDS: { key: keyof Settings; label: string }[] = [
  { key: 'price_a8', label: 'Абонемент А8 (8 занятий)' },
  { key: 'price_a4', label: 'Абонемент А4 (4 занятия)' },
  { key: 'price_r', label: 'Разовое занятие (Р)' },
  { key: 'price_extra30', label: 'Подкатка 30 мин' },
  { key: 'price_extra45', label: 'Подкатка 45 мин' },
  { key: 'price_extra60', label: 'Подкатка 60 мин' },
  { key: 'price_ofp', label: 'ОФП разовое' },
  { key: 'price_ofp_sub', label: 'ОФП абонемент' },
];

const GROUP_FIELDS: { key: keyof Settings; label: string }[] = [
  { key: 'group1', label: 'Группа 1' },
  { key: 'group2', label: 'Группа 2' },
  { key: 'group3', label: 'Группа 3' },
];

const COACH_FIELDS: { key: keyof Settings; label: string }[] = [
  { key: 'coach1', label: 'Код тренера 1' },
  { key: 'coach2', label: 'Код тренера 2' },
  { key: 'coach3', label: 'Код тренера 3' },
  { key: 'coach_guest', label: 'Гостевой код (замена)' },
];

export default function SettingsModal({ open, onClose, settings, onSaved }: Props) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) { setDraft(settings); setSaved(false); }
  }, [open, settings]);

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
  }

  async function pickLogo(file: File) {
    const base64 = await compressImage(file, 300, 0.85);
    set('logo_base64', base64);
  }

  async function save() {
    setSaving(true);
    const { id: _id, ...fields } = draft;
    const { error } = await supabase.from('settings').update(fields).eq('id', 1);
    setSaving(false);
    if (!error) {
      cacheSettings(draft);
      onSaved(draft);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } else {
      alert('Не удалось сохранить настройки: ' + error.message);
    }
  }

  return (
    <Modal open={open} title="Настройки" onClose={onClose}>
      <div className="space-y-5">
        {/* Логотип */}
        <div>
          <p className="text-sm font-semibold text-slate-700 mb-2">Логотип клуба</p>
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center flex-shrink-0">
              {draft.logo_base64 ? (
                <img src={draft.logo_base64} alt="Логотип" className="w-full h-full object-contain" />
              ) : (
                <span className="text-xs text-slate-400">нет</span>
              )}
            </div>
            <input
              ref={logoInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickLogo(f);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => logoInput.current?.click()}
              className="flex-1 border-2 border-dashed border-slate-300 rounded-xl py-3 flex items-center justify-center gap-2 text-sm text-slate-600 active:bg-slate-50"
            >
              <ImageUp size={17} /> Загрузить логотип клуба
            </button>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            Логотип появится на экране входа, в шапке и на заставке при открытии.
          </p>
        </div>

        {/* Цены */}
        <div>
          <p className="text-sm font-semibold text-slate-700 mb-2">Цены</p>
          <div className="space-y-2">
            {NUM_FIELDS.map(({ key, label }) => (
              <label key={String(key)} className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-600">{label}</span>
                <input
                  type="number"
                  value={String(draft[key] ?? '')}
                  onChange={(e) => set(key, Number(e.target.value) as Settings[typeof key])}
                  className="w-24 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm text-right"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Группы */}
        <div>
          <p className="text-sm font-semibold text-slate-700 mb-2">Группы</p>
          <div className="space-y-2">
            {GROUP_FIELDS.map(({ key, label }) => (
              <label key={String(key)} className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-600">{label}</span>
                <input
                  value={String(draft[key] ?? '')}
                  onChange={(e) => set(key, e.target.value as Settings[typeof key])}
                  className="w-40 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Код директора */}
        <div>
          <p className="text-sm font-semibold text-sky-800 mb-2">Доступ директора</p>
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm text-sky-700">Код входа</span>
            <input
              value={draft.admin_code}
              onChange={(e) => set('admin_code', e.target.value.toUpperCase())}
              className="w-40 border border-sky-200 rounded-lg px-2.5 py-1.5 text-sm font-mono"
            />
          </label>
        </div>

        {/* Коды тренеров */}
        <div>
          <p className="text-sm font-semibold text-sky-800 mb-2">Коды доступа тренеров</p>
          <div className="space-y-2">
            {COACH_FIELDS.map(({ key, label }) => (
              <label key={String(key)} className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-600">{label}</span>
                <input
                  value={String(draft[key] ?? '')}
                  onChange={(e) => set(key, e.target.value as Settings[typeof key])}
                  className="w-40 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-mono"
                />
              </label>
            ))}
          </div>
        </div>

        <button
          onClick={save}
          disabled={saving}
          className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3.5 flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Save size={18} /> {saving ? 'Сохранение...' : saved ? 'Сохранено!' : 'Сохранить настройки'}
        </button>
        <p className="text-[11px] text-slate-400 -mt-2 text-center">
          Всего сейчас: {formatMoney(NUM_FIELDS.reduce((s, f) => s + Number(draft[f.key] ?? 0), 0))} — сумма всех тарифов
        </p>
      </div>
    </Modal>
  );
}
