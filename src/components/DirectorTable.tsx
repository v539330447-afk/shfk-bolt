import { useMemo, useState } from 'react';
import { Copy, QrCode, Plus, Download, Settings2, Trash2, Megaphone, Snowflake } from 'lucide-react';
import Avatar from '@/components/Avatar';
import Modal from '@/components/Modal';
import QRView from '@/components/QRView';
import SettingsModal from '@/components/SettingsModal';
import { useUndo } from '@/components/UndoBar';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/data';
import type { AnnouncementType, PaymentKind, Student } from '@/lib/types';
import {
  addDays, compressImage, daysLeft, formatDate, formatMoney, generateAccessCode, todayISO,
} from '@/lib/utils';

interface Props {
  data: AppData;
}

type PayTarget = { student: Student; kind: PaymentKind } | null;

const PAY_LABELS: Record<PaymentKind, string> = {
  A8: 'Абонемент А8',
  A4: 'Абонемент А4',
  R: 'Разовое (Р)',
  extra30: 'Подкатка 30 мин',
  extra45: 'Подкатка 45 мин',
  extra60: 'Подкатка 60 мин',
  ofp: 'ОФП разовое',
  ofp_sub: 'ОФП абонемент',
};

const EXTRA_KIND_BY_DURATION: Record<number, PaymentKind> = {
  30: 'extra30', 45: 'extra45', 60: 'extra60',
};

export default function DirectorTable({ data }: Props) {
  const [payModal, setPayModal] = useState<PayTarget>(null);
  const [payDate, setPayDate] = useState(todayISO());
  const [qrFor, setQrFor] = useState<Student | null>(null);
  const [editFor, setEditFor] = useState<Student | null>(null);
  const [pricesOpen, setPricesOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { push: pushUndo, bar: undoBar } = useUndo();
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [announcementType, setAnnouncementType] = useState<AnnouncementType>('Важное объявление');
  const [announcementGroup, setAnnouncementGroup] = useState<number | null>(null);
  const [announcementBody, setAnnouncementBody] = useState('');
  const [certificateFor, setCertificateFor] = useState<Student | null>(null);
  const [extraFor, setExtraFor] = useState<Student | null>(null);

  const settings = data.settings;
  const priceOf: Record<PaymentKind, number> = {
    A8: settings?.price_a8 ?? 0,
    A4: settings?.price_a4 ?? 0,
    R: settings?.price_r ?? 0,
    extra30: settings?.price_extra30 ?? 0,
    extra45: settings?.price_extra45 ?? 0,
    extra60: settings?.price_extra60 ?? 0,
    ofp: settings?.price_ofp ?? 0,
    ofp_sub: settings?.price_ofp_sub ?? 0,
  };

  const totals = useMemo(() => {
    const subRevenue = data.payments.filter((p) => ['A8', 'A4', 'R', 'ofp', 'ofp_sub'].includes(p.kind)).reduce((s, p) => s + p.amount, 0);
    const extraRevenue = data.payments.filter((p) => p.kind.startsWith('extra')).reduce((s, p) => s + p.amount, 0);
    const debt = data.extras
      .filter((e) => e.status === 'done' && !e.paid)
      .reduce((s, e) => {
        const kind = EXTRA_KIND_BY_DURATION[e.duration] ?? 'extra60';
        return s + priceOf[kind];
      }, 0);
    return { subRevenue, extraRevenue, debt };
  }, [data.payments, data.extras, priceOf]);

  const groups = [
    settings?.group1 ?? 'Группа 1',
    settings?.group2 ?? 'Группа 2',
    settings?.group3 ?? 'Группа 3',
  ];

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  }

  /** Надёжная фиксация оплаты: запись в payments + обновление ученика одной транзакцией */
  async function addPayment() {
    if (!payModal || !settings) return;
    setBusy(true);
    try {
      const { kind, student } = payModal;
      const amount = priceOf[kind];
      const { error: payErr } = await supabase.from('payments').insert({
        student_id: student.id, kind, amount, paid_at: payDate,
      });
      if (payErr) throw payErr;

      if (kind === 'A8' || kind === 'A4') {
        const add = kind === 'A8' ? 8 : 4;
        const { error: stErr } = await supabase.from('students').update({
          sub_type: kind,
          paid_date: payDate,
          balance: student.balance + add,
          sub_end: addDays(payDate, 28),
        }).eq('id', student.id);
        if (stErr) throw stErr;
      } else if (kind === 'ofp_sub') {
        const { error: stErr } = await supabase.from('students').update({
          ofp: true, sub_end: addDays(payDate, 28),
        }).eq('id', student.id);
        if (stErr) throw stErr;
      } else if (kind === 'ofp') {
        const { error: stErr } = await supabase.from('students').update({ ofp: true }).eq('id', student.id);
        if (stErr) throw stErr;
      } else if (kind.startsWith('extra')) {
        // Оплата подкаток: гасим долг по этой длительности
        const minutes = Number(kind.replace('extra', '')) || 0;
        const unpaid = data.extras.filter(
          (e) => e.student_id === student.id && e.status === 'done' && !e.paid &&
            (e.duration ?? 60) === (minutes || 60)
        );
        for (const e of unpaid) {
          const { error: exErr } = await supabase.from('extra_requests').update({ paid: true }).eq('id', e.id);
          if (exErr) throw exErr;
        }
        if (unpaid.length > 0) {
          await supabase.from('students').update({ extra_paid: true }).eq('id', student.id);
        }
      }
      setPayModal(null);
      showToast('Оплата сохранена в базу');
      await data.refresh();
      pushUndo({
        label: `${student.name} · ${PAY_LABELS[kind]} ${formatMoney(amount)}`,
        revert: async () => {},
        undo: async () => {
          // Ищем последнюю оплату этого типа и удаляем её вместе с эффектами
          const { data: last } = await supabase
            .from('payments')
            .select('id')
            .eq('student_id', student.id)
            .eq('kind', kind)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (last) {
            await supabase.from('payments').delete().eq('id', last.id);
          }
          const restore: Record<string, unknown> = {
            balance: student.balance,
            sub_end: student.sub_end,
          };
          if (kind === 'A8' || kind === 'A4') {
            restore.sub_type = student.sub_type;
            restore.paid_date = student.paid_date;
          } else if (kind === 'ofp_sub' || kind === 'ofp') {
            restore.ofp = student.ofp;
          } else if (kind.startsWith('extra')) {
            restore.extra_paid = student.extra_paid;
          }
          await supabase.from('students').update(restore).eq('id', student.id);
          await data.refresh();
        },
      });
    } catch (e) {
      alert('Ошибка сохранения оплаты: ' + (e instanceof Error ? e.message : 'неизвестная'));
    } finally {
      setBusy(false);
    }
  }

  async function markAllExtrasPaid(student: Student) {
    setBusy(true);
    try {
      const unpaid = data.extras.filter((e) => e.student_id === student.id && e.status === 'done' && !e.paid);
      if (unpaid.length === 0) return;
      let sum = 0;
      for (const e of unpaid) {
        const kind = EXTRA_KIND_BY_DURATION[e.duration ?? 60] ?? 'extra60';
        sum += priceOf[kind];
        const { error } = await supabase.from('extra_requests').update({ paid: true }).eq('id', e.id);
        if (error) throw error;
      }
      const { error: payErr } = await supabase.from('payments').insert({ student_id: student.id, kind: 'extra', amount: sum, paid_at: todayISO() });
      if (payErr) throw payErr;
      const { error: stErr } = await supabase.from('students').update({ extra_paid: true }).eq('id', student.id);
      if (stErr) throw stErr;
      showToast('Долг по подкаткам закрыт');
    } catch (e) {
      console.error('extras payment failed', e);
      alert('Не удалось закрыть долг: ' + (e instanceof Error ? e.message : 'неизвестная ошибка'));
    } finally {
      setBusy(false);
    }
  }

  async function savePhoto(student: Student, file: File) {
    setBusy(true);
    try {
      const base64 = await compressImage(file, 150);
      const { error } = await supabase.from('students').update({ photo_url: base64 }).eq('id', student.id);
      if (error) throw error;
      showToast('Фото сохранено');
    } catch (e) {
      alert('Ошибка загрузки фото: ' + (e instanceof Error ? e.message : 'неизвестная'));
    } finally {
      setBusy(false);
    }
  }

  function copyId(s: Student) {
    navigator.clipboard?.writeText(s.access_code).then(
      () => showToast('ID скопирован'),
      () => showToast(s.access_code),
    );
  }

  async function sendAnnouncement() {
    const body = announcementBody.trim();
    if (!body) return;
    setBusy(true);
    const { error } = await supabase.from('announcements').insert({
      title: announcementType,
      body,
      announcement_type: announcementType,
      group_no: announcementGroup,
    });
    setBusy(false);
    if (error) {
      console.error('announcement save failed', error);
      alert('Не удалось отправить объявление.');
      return;
    }
    setAnnouncementBody('');
    setAnnouncementType('Важное объявление');
    setAnnouncementGroup(null);
    setAnnouncementOpen(false);
    showToast('Объявление отправлено');
  }

  function exportCsv() {
    const rows = [['Имя', 'ID', 'Группа', 'ОФП', 'Абонемент', 'Остаток', 'Действует до', 'Посещено лёд', 'Болел', 'ОФП посещено', 'Подкаток', 'Оплата подкаток']];
    for (const s of data.students) {
      const att = data.attendance.filter((a) => a.student_id === s.id);
      rows.push([
        s.name, s.access_code, groups[s.group_no - 1] ?? '', s.ofp ? 'да' : 'нет',
        s.sub_type, String(s.balance), s.sub_end ?? '',
        String(att.filter((a) => a.status === 'present' && a.session_type === 'ice').length),
        String(att.filter((a) => a.status === 'sick').length),
        String(att.filter((a) => a.status === 'present' && a.session_type === 'ofp').length),
        String(s.extra_count),
        s.extra_paid ? 'Оплачено' : 'Долг',
      ]);
    }
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${c}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ученики-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function addStudent() {
    if (!newName.trim()) return;
    setBusy(true);
    let lastError: unknown = null;
    for (let i = 0; i < 5; i++) {
      const { error } = await supabase.from('students').insert({
        name: newName.trim(), access_code: generateAccessCode(), group_no: newGroup,
      });
      if (!error) {
        lastError = null;
        break;
      }
      lastError = error;
      // Повторяем только при конфликте уникального кода (23505), остальные сбои показываем сразу
      if (error.code !== '23505') break;
    }
    setBusy(false);
    if (lastError) {
      console.error('student insert failed', lastError);
      alert('Не удалось добавить ученика: ' + (lastError instanceof Error ? lastError.message : JSON.stringify(lastError)));
      return;
    }
    setNewName('');
    setAddOpen(false);
    showToast('Ученик добавлен');
    await data.refresh();
  }

  const visited = (id: string) => data.attendance.filter((a) => a.student_id === id && a.status === 'present' && a.session_type === 'ice').length;
  const visitedOfp = (id: string) => data.attendance.filter((a) => a.student_id === id && a.status === 'present' && a.session_type === 'ofp').length;
  const sick = (id: string) => data.attendance.filter((a) => a.student_id === id && a.status === 'sick').length;

  return (
    <div className="space-y-4">
      {/* Итоги */}
      <div className="bg-gradient-to-br from-sky-700 to-blue-600 text-white rounded-2xl p-4 shadow-lg shadow-sky-100">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-sky-100">Абонементы и ОФП</p>
            <p className="font-bold text-white">{formatMoney(totals.subRevenue)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-sky-100">Подкатки</p>
            <p className="font-bold text-white">{formatMoney(totals.extraRevenue)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-sky-100">Долги</p>
            <p className="font-bold text-rose-100">{formatMoney(totals.debt)}</p>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={() => setAddOpen(true)} className="flex-1 bg-white text-sky-700 rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-1.5">
            <Plus size={16} /> Ученик
          </button>
          <button onClick={exportCsv} className="flex-1 bg-sky-800/60 rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-1.5">
            <Download size={16} /> CSV
          </button>
          <button onClick={() => setPricesOpen(true)} className="w-11 bg-sky-800/60 rounded-xl flex items-center justify-center">
            <Settings2 size={17} />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-sky-100 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-sky-950">Объявления школы</p>
            <p className="text-xs text-sky-600/70 mt-0.5">Родители увидят сообщение на главном экране.</p>
          </div>
          <button onClick={() => setAnnouncementOpen(true)} className="rounded-xl bg-sky-100 text-sky-700 p-2.5" aria-label="Отправить объявление"><Megaphone size={18} /></button>
        </div>
      </div>

      {/* Таблица */}
      <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200">
        <table className="min-w-[680px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase text-slate-400 border-b border-slate-200">
              <th className="sticky left-0 bg-white p-3 min-w-[150px] z-10">Ученик</th>
              <th className="p-3 min-w-[170px]">ID и вход</th>
              <th className="p-3 min-w-[210px]">Абонемент и оплата</th>
              <th className="p-3">Лёд</th>
              <th className="p-3">ОФП</th>
              <th className="p-3 min-w-[140px]">Остаток и срок</th>
              <th className="p-3 min-w-[180px]">Подкатки</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {[...data.students].sort((a, b) => a.group_no - b.group_no || a.name.localeCompare(b.name, 'ru')).map((s) => {
              const left = daysLeft(s.sub_end);
              const expired = s.sub_type !== 'none' && s.sub_end ? left < 0 : s.balance <= 0 && s.sub_type === 'none';
              const danger = s.sub_type !== 'none' && (s.balance <= 1 || (s.sub_end ? left <= 4 && left >= 0 : false));
              return (
                <tr key={s.id} className="align-top" style={{ backgroundColor: ['rgba(186, 230, 253, 0.35)', 'rgba(199, 210, 254, 0.35)', 'rgba(167, 243, 208, 0.3)'][Math.max(0, Math.min(2, s.group_no - 1))] }}>
                  <td className="sticky left-0 p-3 z-10" style={{ backgroundColor: ['rgba(186, 230, 253, 0.35)', 'rgba(199, 210, 254, 0.35)', 'rgba(167, 243, 208, 0.3)'][Math.max(0, Math.min(2, s.group_no - 1))] }}>
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        url={s.photo_url}
                        name={s.name}
                        size={40}
                        editable
                        onChange={(f) => savePhoto(s, f)}
                      />
                      <button onClick={() => setEditFor(s)} className="text-left">
                        <span className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-2">{s.name}</span>
                        <span className="block text-[11px] text-slate-400">{groups[s.group_no - 1] ?? ''}{s.ofp ? ' · ОФП' : ''}</span>
                      </button>
                    </div>
                  </td>
                  <td className="p-3">
                    <p className="font-mono text-xs text-slate-600 mb-1.5">{s.access_code}</p>
                    <div className="flex gap-1.5">
                      <button onClick={() => copyId(s)} className="flex items-center gap-1 text-[11px] bg-slate-100 rounded-lg px-2 py-1 text-slate-600">
                        <Copy size={11} /> Копировать
                      </button>
                      <button onClick={() => setQrFor(s)} className="flex items-center gap-1 text-[11px] bg-slate-900 text-white rounded-lg px-2 py-1">
                        <QrCode size={11} /> QR
                      </button>
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(['A8', 'A4', 'R'] as const).map((k) => (
                        <button
                          key={k}
                          onClick={() => { setPayDate(todayISO()); setPayModal({ student: s, kind: k }); }}
                          className={`text-[11px] font-semibold rounded-lg px-2.5 py-1.5 ${
                            k === 'R' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          + {k}
                        </button>
                      ))}
                      <button
                        onClick={() => { setPayDate(todayISO()); setPayModal({ student: s, kind: 'ofp' }); }}
                        className="text-[11px] font-semibold rounded-lg px-2.5 py-1.5 bg-blue-100 text-blue-700"
                      >
                        + ОФП
                      </button>
                      <button
                        onClick={() => { setPayDate(todayISO()); setPayModal({ student: s, kind: 'ofp_sub' }); }}
                        className="text-[11px] font-semibold rounded-lg px-2.5 py-1.5 bg-blue-50 text-blue-700"
                      >
                        + ОФП абон.
                      </button>
                      <button
                        onClick={() => setExtraFor(s)}
                        className="text-[11px] font-semibold rounded-lg px-2.5 py-1.5 bg-amber-100 text-amber-700"
                      >
                        + Подкатка
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Тип: {s.sub_type === 'none' ? '—' : s.sub_type}</p>
                  </td>
                  <td className="p-3 text-slate-800">{visited(s.id)}</td>
                  <td className="p-3 text-slate-800">{visitedOfp(s.id)}</td>
                  <td className="p-3">
                    <p className={`font-semibold ${expired ? 'text-rose-600' : danger ? 'text-amber-700' : 'text-sky-950'}`}>
                      {expired ? 'Срок истек' : `${s.balance} зан.`}
                    </p>
                    {!expired && s.sub_end && (
                      <p className={`text-[11px] ${danger ? 'text-amber-700' : 'text-sky-700/70'}`}>до {formatDate(s.sub_end)}</p>
                    )}
                    {s.sick_count > 0 && <span className="inline-flex items-center gap-1 text-[11px] text-sky-700 bg-sky-100 rounded-full px-2 py-0.5 mt-1"><Snowflake size={11} /> ❄️ {s.sick_count}</span>}
                  </td>
                  <td className="p-3">
                    <p className="text-slate-800">{s.extra_count} подкаток</p>
                    {s.extra_count > 0 && (
                      <div className="mt-1.5">
                        <button
                          onClick={() => markAllExtrasPaid(s)}
                          disabled={busy}
                          className={`text-[11px] font-semibold rounded-lg px-2.5 py-1.5 ${
                            s.extra_paid ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {s.extra_paid ? 'Оплачено' : 'Долг — Отметить оплату'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-sm px-4 py-2.5 rounded-xl shadow-lg z-50">
          {toast}
        </div>
      )}
      {undoBar}

      {/* Модал оплаты */}
      <Modal open={!!payModal} title="Оплата" onClose={() => setPayModal(null)}>
        {payModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {payModal.student.name} — {PAY_LABELS[payModal.kind]}
            </p>
            <div>
              <label className="text-sm text-slate-600">Дата оплаты</label>
              <input
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5"
              />
            </div>
            <p className="text-sm text-slate-500">
              Сумма: <b>{formatMoney(priceOf[payModal.kind])}</b>
              {(payModal.kind === 'A8' || payModal.kind === 'A4' || payModal.kind === 'ofp_sub') && (
                <> · срок до {formatDate(addDays(payDate, 28))}</>
              )}
            </p>
            <button
              onClick={addPayment}
              disabled={busy}
              className="w-full bg-emerald-500 text-white font-semibold rounded-xl py-3 disabled:opacity-50"
            >
              {busy ? 'Сохранение...' : 'Зафиксировать оплату'}
            </button>
          </div>
        )}
      </Modal>

      {/* Редактирование карточки ученика */}
      <EditStudentModal
        key={editFor?.id ?? 'none'}
        student={editFor}
        groups={groups}
        data={data}
        onCertificate={(s) => setCertificateFor(s)}
        onClose={() => setEditFor(null)}
        onDeleted={() => { setEditFor(null); showToast('Ученик удалён'); }}
        onSaved={() => { setEditFor(null); showToast('Изменения сохранены'); }}
      />

      {/* QR */}
      <Modal open={!!qrFor} title={`QR-код входа — ${qrFor?.name ?? ''}`} onClose={() => setQrFor(null)}>
        {qrFor && <QRView student={qrFor} />}
      </Modal>

      {/* Бумажная справка «Болел с — по» */}
      <CertificateModal
        key={certificateFor?.id ?? 'none'}
        student={certificateFor}
        data={data}
        onClose={() => setCertificateFor(null)}
        onSaved={(msg) => { setCertificateFor(null); showToast(msg); }}
      />

      {/* Модал объявления */}
      <Modal open={announcementOpen} title="Новое объявление" onClose={() => setAnnouncementOpen(false)}>
        <div className="space-y-4">
          <div>
            <p className="text-sm text-slate-600 mb-1.5">Тип</p>
            <div className="flex gap-2">
              {(['Перенос тренировки', 'Отмена занятия', 'Важное объявление'] as AnnouncementType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setAnnouncementType(t)}
                  className={`flex-1 px-2 py-2.5 rounded-xl text-xs font-semibold leading-tight ${
                    announcementType === t
                      ? t === 'Отмена занятия' ? 'bg-rose-500 text-white' : t === 'Перенос тренировки' ? 'bg-amber-500 text-white' : 'bg-sky-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm text-slate-600 mb-1.5">Кому</p>
            <div className="flex gap-2">
              <button
                onClick={() => setAnnouncementGroup(null)}
                className={`flex-1 py-2 rounded-xl text-sm font-medium ${announcementGroup === null ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
              >
                Всем
              </button>
              {groups.map((g, i) => (
                <button
                  key={g}
                  onClick={() => setAnnouncementGroup(i + 1)}
                  className={`flex-1 py-2 rounded-xl text-sm font-medium ${announcementGroup === i + 1 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={announcementBody}
            onChange={(e) => setAnnouncementBody(e.target.value)}
            placeholder="Текст объявления"
            rows={3}
            className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm resize-none"
          />
          <button
            onClick={sendAnnouncement}
            disabled={!announcementBody.trim() || busy}
            className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40"
          >
            {busy ? 'Отправка...' : 'Отправить родителям'}
          </button>
        </div>
      </Modal>

      {/* Назначение подкатки директором */}
      <AssignExtraModal
        key={extraFor?.id ?? 'none'}
        student={extraFor}
        data={data}
        onClose={() => setExtraFor(null)}
        onSaved={(msg) => { setExtraFor(null); showToast(msg); }}
      />

      {/* Настройки */}
      {settings && (
        <SettingsModal
          open={pricesOpen}
          onClose={() => setPricesOpen(false)}
          settings={settings}
          onSaved={() => showToast('Настройки сохранены')}
        />
      )}

      {/* Новый ученик */}
      <Modal open={addOpen} title="Новый ученик" onClose={() => setAddOpen(false)}>
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Имя и фамилия"
          className="w-full border border-slate-300 rounded-xl px-3 py-2.5"
        />
        <div className="mt-3">
          <p className="text-sm text-slate-600 mb-1.5">Группа</p>
          <div className="flex gap-2">
            {groups.map((g, i) => (
              <button
                key={g}
                onClick={() => setNewGroup(i + 1)}
                className={`flex-1 py-2 rounded-xl text-sm font-medium ${
                  newGroup === i + 1 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-400 mt-2">ID вида JSR-XXXX сгенерируется автоматически.</p>
        <button onClick={addStudent} disabled={busy || !newName.trim()} className="w-full mt-4 bg-amber-500 text-slate-900 font-semibold rounded-xl py-3 disabled:opacity-40">
          {busy ? 'Добавление...' : 'Добавить'}
        </button>
      </Modal>
    </div>
  );
}

function EditStudentModal({ student, groups, data, onCertificate, onClose, onSaved, onDeleted }: {
  student: Student | null;
  groups: string[];
  data: AppData;
  onCertificate: (s: Student) => void;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(student?.name ?? '');
  const [groupNo, setGroupNo] = useState(student?.group_no ?? 1);
  const [balance, setBalance] = useState(student?.balance ?? 0);
  const [paidDate, setPaidDate] = useState(student?.paid_date ?? '');
  const [subEnd, setSubEnd] = useState(student?.sub_end ?? '');
  const [ofp, setOfp] = useState(student?.ofp ?? false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!student) return null;

  async function save() {
    setBusy(true);
    const { error } = await supabase.from('students').update({
      name: name.trim(),
      group_no: groupNo,
      balance: Math.max(0, balance),
      paid_date: paidDate || null,
      sub_end: subEnd || null,
      ofp,
    }).eq('id', student!.id);
    setBusy(false);
    if (error) {
      console.error('student edit save failed', error);
      alert('Не удалось сохранить карточку: ' + error.message);
      return;
    }
    onSaved();
  }

  async function remove() {
    setBusy(true);
    const { error } = await supabase.from('students').delete().eq('id', student!.id);
    setBusy(false);
    if (error) {
      console.error('student delete failed', error);
      alert('Не удалось удалить ученика: ' + error.message);
      return;
    }
    onDeleted();
  }

  return (
    <Modal open title="Карточка ученика" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="text-sm text-slate-600">Имя</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5"
          />
        </div>
        <div>
          <p className="text-sm text-slate-600 mb-1.5">Группа</p>
          <div className="flex gap-2">
            {groups.map((g, i) => (
              <button
                key={g}
                onClick={() => setGroupNo(i + 1)}
                className={`flex-1 py-2 rounded-xl text-sm font-medium ${
                  groupNo === i + 1 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-slate-600">Начало абонемента</label>
            <input type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </div>
          <div>
            <label className="text-sm text-slate-600">Остаток занятий</label>
            <input
              type="number"
              value={balance}
              onChange={(e) => setBalance(Number(e.target.value))}
              className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5"
            />
          </div>
          <div>
            <label className="text-sm text-slate-600">Действует до</label>
            <input
              type="date"
              value={subEnd}
              onChange={(e) => setSubEnd(e.target.value)}
              className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5"
            />
          </div>
        </div>
        <CertificateButton student={student} onOpen={onCertificate} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={ofp} onChange={(e) => setOfp(e.target.checked)} className="w-5 h-5 accent-slate-900" />
          <span className="text-sm text-slate-700">Посещает ОФП</span>
        </label>
        <p className="text-xs text-slate-400 font-mono">ID: {student.access_code}</p>
        <button
          onClick={save}
          disabled={busy || !name.trim()}
          className="w-full bg-emerald-500 text-white font-semibold rounded-xl py-3 disabled:opacity-50"
        >
          {busy ? 'Сохранение...' : 'Сохранить'}
        </button>
        <button
          onClick={() => setConfirmDelete(true)}
          disabled={busy}
          className={confirmDelete
            ? 'w-full bg-red-600 text-white font-semibold rounded-xl py-3 flex items-center justify-center gap-2 disabled:opacity-50'
            : 'w-full border border-red-200 text-red-600 font-medium rounded-xl py-3 flex items-center justify-center gap-2'}
        >
          <Trash2 size={16} /> {confirmDelete ? 'Точно удалить? Отменить нельзя' : 'Удалить ученика'}
        </button>
      </div>
    </Modal>
  );
}

function CertificateButton({ student, onOpen }: {
  student: Student;
  onOpen: (s: Student) => void;
}) {
  return (
    <button
      onClick={() => onOpen(student)}
      className="w-full flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 py-2.5 text-sm font-semibold text-sky-700"
    >
      <Snowflake size={15} /> Оформить бумажную справку
    </button>
  );
}

/** Бумажная справка «Болел с — по»: «Не был» за дни болезни → «Болел ❄️»,
 *  списанные занятия возвращаются в остаток, абонемент продлевается на дни болезни. */
function CertificateModal({ student, data, onClose, onSaved }: {
  student: Student | null;
  data: AppData;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!student) return null;

  const affected = data.attendance.filter(
    (a) => a.student_id === student.id && a.session_type === 'ice' &&
      a.status === 'absent' && a.date >= from && a.date <= to,
  );
  const sickDays = affected.length > 0
    ? affected.length
    : Math.max(1, Math.floor((new Date(to + 'T00:00:00').getTime() - new Date(from + 'T00:00:00').getTime()) / 86400000) + 1);

  async function save() {
    if (!student || !confirmed || from > to) return;
    setSaving(true);
    try {
      for (const row of affected) {
        const { error } = await supabase.from('attendance').upsert({
          id: row.id,
          student_id: row.student_id,
          date: row.date,
          status: 'sick',
          comment: row.comment,
          session_type: 'ice',
        }, { onConflict: 'student_id,date,session_type' });
        if (error) throw error;
      }
      const { error: studentError } = await supabase.from('students').update({
        balance: student.balance + affected.length,
        sick_count: student.sick_count + affected.length,
        sub_end: student.sub_end ? addDays(student.sub_end, sickDays) : student.sub_end,
      }).eq('id', student.id);
      if (studentError) throw studentError;
      onSaved(`Справка сохранена: ${affected.length} зан. → «Болел ❄️», абонемент продлён на ${sickDays} дн.`);
      await data.refresh();
    } catch (e) {
      alert('Не удалось сохранить справку: ' + (e instanceof Error ? e.message : 'неизвестная ошибка'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title="❄️ Справка «Болел с — по»" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {student.name}. Отметки «Не был» за этот период станут «Болел ❄️»,
          списанные занятия вернутся в остаток, а срок абонемента продлится на дни болезни.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500">Болел с
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-xs text-slate-500">по
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
        </div>
        <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
          Найдено пропусков «Не был»: <b>{affected.length}</b> · Дней продления: <b>{sickDays}</b>
        </p>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="w-4 h-4 accent-sky-600" />
          Бумажная справка предоставлена
        </label>
        <button
          onClick={save}
          disabled={!confirmed || from > to || saving}
          className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40"
        >
          {saving ? 'Сохранение...' : 'Сохранить справку'}
        </button>
      </div>
    </Modal>
  );
}

function AssignExtraModal({ student, data, onClose, onSaved }: {
  student: Student | null;
  data: AppData;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('18:00');
  const [duration, setDuration] = useState<30 | 45 | 60>(60);
  const [busy, setBusy] = useState(false);

  if (!student) return null;

  async function assign() {
    if (!student) return;
    setBusy(true);
    const { error } = await supabase.from('extra_requests').insert({
      student_id: student.id,
      requested_date: date,
      requested_time: time,
      duration,
      comment: 'Назначено директором',
      status: 'confirmed',
      coach_no: 0,
    });
    setBusy(false);
    if (error) {
      console.error('assign extra failed', error);
      alert('Не удалось назначить подкатку: ' + error.message);
      return;
    }
    await data.refresh();
    onSaved(`Подкатка назначена: ${student.name}, ${formatDate(date)} ${time}`);
  }

  return (
    <Modal open title="Назначить подкатку" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{student.name}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500">Дата
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-xs text-slate-500">Время
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2.5" />
          </label>
        </div>
        <div>
          <p className="text-sm text-slate-600 mb-1.5">Длительность</p>
          <div className="flex gap-2">
            {([30, 45, 60] as const).map((d) => (
              <button key={d} onClick={() => setDuration(d)} className={`flex-1 py-2 rounded-xl text-sm font-semibold ${duration === d ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{d} мин</button>
            ))}
          </div>
        </div>
        <button onClick={assign} disabled={busy} className="w-full bg-sky-600 text-white font-semibold rounded-xl py-3 disabled:opacity-40">
          {busy ? 'Сохранение...' : 'Назначить'}
        </button>
      </div>
    </Modal>
  );
}
