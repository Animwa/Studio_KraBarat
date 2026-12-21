import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import type { ActivityItem, PresensiRecord, WilayahItem } from '../types';
import { getTodayJakarta, makeAnonPresensiKey } from '../lib/format';

interface AdminLoginModalProps {
  open: boolean;
  isAdmin: boolean;
  busy: boolean;
  error: string;
  lockSeconds: number;
  remainingAttempts: number | null;
  onClose: () => void;
  onSubmit: (password: string) => void;
}

export function AdminLoginModal({
  open,
  isAdmin,
  busy,
  error,
  lockSeconds,
  remainingAttempts,
  onClose,
  onSubmit,
}: AdminLoginModalProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (open) {
      setPassword('');
      setShowPassword(false);
    }
  }, [open]);

  if (!open) return null;

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  function handleForm(e: FormEvent) {
    e.preventDefault();
    if (lockSeconds > 0 || busy) return;
    onSubmit(password.trim());
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="auth-dialog-heading" className="text-base font-semibold text-slate-900">
              Verifikasi Admin
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Masukkan sandi admin untuk membuka pengelolaan data.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 -mr-2 -mt-1 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isAdmin ? (
          <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
            Sesi admin sedang aktif.
          </p>
        ) : (
          <form onSubmit={handleForm} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="admin-secret-input" className="block text-sm font-medium text-slate-700">
                Sandi Admin
              </label>
              <div className="relative">
                <input
                  id="admin-secret-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy || lockSeconds > 0}
                  autoFocus
                  autoComplete="current-password"
                  placeholder="Masukkan sandi..."
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 disabled:bg-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                  className="absolute right-0 top-0 h-11 w-11 inline-flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {lockSeconds > 0 ? (
              <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 tabular-nums">
                Diblokir sementara. Coba lagi dalam {formatCountdown(lockSeconds)}.
              </p>
            ) : error ? (
              <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                {error}
              </p>
            ) : null}

            {remainingAttempts !== null && remainingAttempts > 0 && lockSeconds === 0 ? (
              <p className="text-xs text-slate-500 tabular-nums">
                Sisa percobaan: {remainingAttempts}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy || lockSeconds > 0}
                className="h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                {busy ? 'Memverifikasi...' : 'Masuk'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface ActivityModalProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (payload: { namaKegiatan: string; tanggal: string; materi: string; penyampai: string }) => void;
}

export function ActivityModal({ open, busy, onClose, onSave }: ActivityModalProps) {
  const [namaKegiatan, setNamaKegiatan] = useState('');
  const [tanggal, setTanggal] = useState(getTodayJakarta());
  const [materi, setMateri] = useState('');
  const [penyampai, setPenyampai] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setNamaKegiatan('');
      setTanggal(getTodayJakarta());
      setMateri('');
      setPenyampai('');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!namaKegiatan.trim() || !tanggal) {
      setError('Nama kegiatan dan tanggal wajib diisi.');
      return;
    }
    setError('');
    onSave({
      namaKegiatan: namaKegiatan.trim(),
      tanggal,
      materi: materi.trim(),
      penyampai: penyampai.trim(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 id="activity-modal-title" className="text-base font-semibold text-slate-900">
            Buat Jadwal Kegiatan Baru
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 -mr-2 -mt-1 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="act-name" className="block text-sm font-medium text-slate-700">
              Nama Kegiatan
            </label>
            <input
              id="act-name"
              type="text"
              value={namaKegiatan}
              onChange={(e) => setNamaKegiatan(e.target.value)}
              placeholder="Contoh: Pengajian Rutin Bulanan"
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="act-date" className="block text-sm font-medium text-slate-700">
              Tanggal
            </label>
            <input
              id="act-date"
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="act-materi" className="block text-sm font-medium text-slate-700">
              Materi
            </label>
            <input
              id="act-materi"
              type="text"
              value={materi}
              onChange={(e) => setMateri(e.target.value)}
              placeholder="Opsional"
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="act-penyampai" className="block text-sm font-medium text-slate-700">
              Penyampai
            </label>
            <input
              id="act-penyampai"
              type="text"
              value={penyampai}
              onChange={(e) => setPenyampai(e.target.value)}
              placeholder="Opsional"
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            {busy ? 'Menyimpan...' : 'Simpan Kegiatan'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface PresensiModalProps {
  activity: ActivityItem | null;
  wilayah: WilayahItem[];
  anonKeys: Set<string>;
  adminPresensi: PresensiRecord[] | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    activityId: string;
    desa: string;
    kelompok: string;
    hadirPutra: number;
    hadirPutri: number;
    izinPutra: number;
    izinPutri: number;
    alfaPutra: number;
    alfaPutri: number;
    keterangan: string;
  }) => void;
}

export function PresensiModal({
  activity,
  wilayah,
  anonKeys,
  adminPresensi,
  busy,
  onClose,
  onSubmit,
}: PresensiModalProps) {
  const desaList = useMemo(() => [...new Set(wilayah.map((w) => w.Desa))], [wilayah]);
  const [desa, setDesa] = useState('');
  const [kelompok, setKelompok] = useState('');
  const [hadirPutra, setHadirPutra] = useState('');
  const [hadirPutri, setHadirPutri] = useState('');
  const [izinPutra, setIzinPutra] = useState('');
  const [izinPutri, setIzinPutri] = useState('');
  const [alfaPutra, setAlfaPutra] = useState('');
  const [alfaPutri, setAlfaPutri] = useState('');
  const [keterangan, setKeterangan] = useState('');

  useEffect(() => {
    if (activity && wilayah.length > 0) {
      setDesa(wilayah[0].Desa);
      setKelompok(wilayah[0].Kelompok);
    }
  }, [activity, wilayah]);

  // Saat admin aktif, prefill nilai yang sudah tersimpan; untuk viewer hanya tampilkan indikator anonim
  useEffect(() => {
    if (!activity || !desa || !kelompok) return;
    if (adminPresensi) {
      const existing = adminPresensi.find(
        (p) => p.ActivityId === activity.Id && p.Desa === desa && p.Kelompok === kelompok
      );
      if (existing) {
        setHadirPutra(String(existing.HadirPutra));
        setHadirPutri(String(existing.HadirPutri));
        setIzinPutra(String(existing.IzinPutra));
        setIzinPutri(String(existing.IzinPutri));
        setAlfaPutra(String(existing.AlfaPutra));
        setAlfaPutri(String(existing.AlfaPutri));
        setKeterangan(existing.Keterangan || '');
        return;
      }
    }
    setHadirPutra('');
    setHadirPutri('');
    setIzinPutra('');
    setIzinPutri('');
    setAlfaPutra('');
    setAlfaPutri('');
    setKeterangan('');
  }, [activity, desa, kelompok, adminPresensi]);

  if (!activity) return null;

  const toSafeNum = (val: string) => {
    const n = Math.floor(Number(val));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(n, 200);
  };

  const hp = toSafeNum(hadirPutra);
  const hpi = toSafeNum(hadirPutri);
  const ip = toSafeNum(izinPutra);
  const ipi = toSafeNum(izinPutri);
  const ap = toSafeNum(alfaPutra);
  const api = toSafeNum(alfaPutri);
  const totalJamaah = hp + hpi + ip + ipi + ap + api;

  const alreadySubmitted = Boolean(
    desa && kelompok && anonKeys.has(makeAnonPresensiKey(activity.Id, desa, kelompok))
  );

  const handleKelompokSelect = (value: string) => {
    const [nextDesa, nextKelompok] = value.split('||');
    if (nextDesa && nextKelompok) {
      setDesa(nextDesa);
      setKelompok(nextKelompok);
    }
  };

  const handleDesaSelect = (nextDesa: string) => {
    setDesa(nextDesa);
    const firstMatch = wilayah.find((w) => w.Desa === nextDesa);
    if (firstMatch) setKelompok(firstMatch.Kelompok);
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activity || !desa || !kelompok) return;
    onSubmit({
      activityId: activity.Id,
      desa,
      kelompok,
      hadirPutra: hp,
      hadirPutri: hpi,
      izinPutra: ip,
      izinPutri: ipi,
      alfaPutra: ap,
      alfaPutri: api,
      keterangan: keterangan.trim(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="presensi-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="presensi-modal-title" className="text-base font-semibold text-slate-900 truncate">
              Presensi Kelompok: {activity.NamaKegiatan}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Urutan kolom disesuaikan dengan rekapitulasi resmi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 -mr-2 -mt-1 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. KELOMPOK & 2. DESA */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="prs-kelompok" className="block text-xs font-semibold text-slate-700">
              1. Kelompok
            </label>
            <select
              id="prs-kelompok"
              value={`${desa}||${kelompok}`}
              onChange={(e) => handleKelompokSelect(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {desaList.map((d) => (
                <optgroup key={d} label={d}>
                  {wilayah
                    .filter((w) => w.Desa === d)
                    .map((k) => (
                      <option key={`${d}||${k.Kelompok}`} value={`${d}||${k.Kelompok}`}>
                        {k.Kelompok}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="prs-desa" className="block text-xs font-semibold text-slate-700">
              2. Desa
            </label>
            <select
              id="prs-desa"
              value={desa}
              onChange={(e) => handleDesaSelect(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {desaList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        {alreadySubmitted ? (
          <p className="text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-3.5 py-2.5">
            {adminPresensi
              ? 'Kelompok ini sudah mengirim laporan. Menyimpan akan memperbarui data sebelumnya.'
              : 'Laporan untuk kelompok ini sudah tercatat. Mengirim ulang akan memperbarui laporan tersebut.'}
          </p>
        ) : null}

        {/* 3. JUMLAH JAMA'AH (TOTAL) */}
        <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-800">3. Jumlah Jama&apos;ah (Total)</p>
            <p className="text-[11px] text-slate-500">
              Otomatis dari Hadir + Ijin + Tanpa Ket. (Laki-laki &amp; Perempuan)
            </p>
          </div>
          <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {totalJamaah}
          </span>
        </div>

        {/* 4. HADIR LAKI-LAKI & 5. HADIR PEREMPUAN */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="prs-hp" className="block text-xs font-semibold text-emerald-800">
              4. Jumlah Hadir Laki-laki
            </label>
            <input
              id="prs-hp"
              type="number"
              min={0}
              max={200}
              inputMode="numeric"
              value={hadirPutra}
              onChange={(e) => setHadirPutra(e.target.value)}
              placeholder="0"
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prs-hpi" className="block text-xs font-semibold text-emerald-800">
              5. Jumlah Hadir Perempuan
            </label>
            <input
              id="prs-hpi"
              type="number"
              min={0}
              max={200}
              inputMode="numeric"
              value={hadirPutri}
              onChange={(e) => setHadirPutri(e.target.value)}
              placeholder="0"
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        {/* 6. IJIN LAKI-LAKI & 7. IJIN PEREMPUAN */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="prs-ip" className="block text-xs font-semibold text-amber-800">
              6. Jumlah Ijin Laki-laki
            </label>
            <input
              id="prs-ip"
              type="number"
              min={0}
              max={200}
              inputMode="numeric"
              value={izinPutra}
              onChange={(e) => setIzinPutra(e.target.value)}
              placeholder="0"
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prs-ipi" className="block text-xs font-semibold text-amber-800">
              7. Jumlah Ijin Perempuan
            </label>
            <input
              id="prs-ipi"
              type="number"
              min={0}
              max={200}
              inputMode="numeric"
              value={izinPutri}
              onChange={(e) => setIzinPutri(e.target.value)}
              placeholder="0"
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        {/* 8. TANPA KET. LAKI-LAKI & 9. TANPA KET. PEREMPUAN */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="prs-ap" className="block text-xs font-semibold text-rose-800">
              8. Jumlah Tanpa Ket. Laki-laki
            </label>
            <input
              id="prs-ap"
              type="number"
              min={0}
              max={200}
              inputMode="numeric"
              value={alfaPutra}
              onChange={(e) => setAlfaPutra(e.target.value)}
              placeholder="0"
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prs-api" className="block text-xs font-semibold text-rose-800">
              9. Jumlah Tanpa Ket. Perempuan
            </label>
            <input
              id="prs-api"
              type="number"
              min={0}
              max={200}
              inputMode="numeric"
              value={alfaPutri}
              onChange={(e) => setAlfaPutri(e.target.value)}
              placeholder="0"
              className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm tabular-nums focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        {/* 10. KETERANGAN */}
        <div className="space-y-1">
          <label htmlFor="prs-ket" className="block text-xs font-semibold text-slate-700">
            10. Keterangan
          </label>
          <textarea
            id="prs-ket"
            rows={2}
            maxLength={400}
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Catatan opsional bila ada pembaruan data jama'ah..."
            className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 resize-y"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            {busy ? 'Menyimpan...' : alreadySubmitted ? 'Perbarui Presensi' : 'Simpan Presensi'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div>
          <h3 id="confirm-modal-title" className="text-base font-semibold text-slate-900">
            {title}
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{description}</p>
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-10 px-4 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`h-10 px-4 rounded-lg text-white text-sm font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap ${
              destructive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-700 hover:bg-emerald-800'
            }`}
          >
            {busy ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
