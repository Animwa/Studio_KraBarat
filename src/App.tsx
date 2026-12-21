import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, Plus, Trash2, CalendarDays, Send } from 'lucide-react';
import {
  clearAdminToken,
  clearAllTokens,
  hasAccessToken,
  postApi,
  registerAuthHandlers,
  setAdminToken,
} from './lib/api';
import {
  formatDateIndo,
  getTodayJakarta,
  makeUniqueKey,
  normalizeDateKey,
  stripLeadingPunctuation,
} from './lib/format';
import type {
  ActivityItem,
  AdminDetailData,
  OperationalData,
  RekapSesiItem,
  SessionRole,
  TabId,
  ToastMessage,
  WilayahItem,
} from './types';
import { AccessGate } from './components/AccessGate';
import { ActivityModal, AdminLoginModal, ConfirmModal, PresensiModal } from './components/Modals';
import { EvaluasiView, RiwayatAdminView } from './components/AdminViews';

const EMPTY_DATA: OperationalData = {
  wilayah: [],
  aktivitas: [],
  penyapaanFreq: {},
  rekapSesi: [],
  presensiAnonKeys: [],
  ringkasan: {
    totalAktivitas: 0,
    totalWilayah: 0,
    totalLaporanMasuk: 0,
    totalHadir: 0,
    totalIzin: 0,
    totalAlfa: 0,
  },
};

export default function App() {
  const [hasAccess, setHasAccess] = useState(false);
  const [accessNotice, setAccessNotice] = useState('');

  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('beranda');

  const [appData, setAppData] = useState<OperationalData>(EMPTY_DATA);
  const [adminData, setAdminData] = useState<AdminDetailData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [sapaNamaKegiatan, setSapaNamaKegiatan] = useState('');
  const [sapaTanggal, setSapaTanggal] = useState(getTodayJakarta());
  const [sapaDraft, setSapaDraft] = useState<Record<string, boolean>>({});

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminModalError, setAdminModalError] = useState('');
  const [adminLockSeconds, setAdminLockSeconds] = useState(0);
  const [adminRemaining, setAdminRemaining] = useState<number | null>(null);

  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [presensiActivity, setPresensiActivity] = useState<ActivityItem | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const wipeAllSessionState = useCallback((message?: string) => {
    clearAllTokens();
    setHasAccess(false);
    setIsAdmin(false);
    setAppData(EMPTY_DATA);
    setAdminData(null);
    setAdminModalOpen(false);
    setActivityModalOpen(false);
    setPresensiActivity(null);
    setConfirmState(null);
    setActiveTab('beranda');
    if (message) setAccessNotice(message);
  }, []);

  const wipeAdminStateOnly = useCallback(
    (message?: string) => {
      clearAdminToken();
      setIsAdmin(false);
      setAdminData(null);
      setActivityModalOpen(false);
      setActiveTab((prev) => (prev === 'evaluasi' || prev === 'riwayat' ? 'beranda' : prev));
      if (message) showToast(message, 'error');
    },
    [showToast]
  );

  useEffect(() => {
    registerAuthHandlers({
      onAccessRequired: (msg) => wipeAllSessionState(msg || 'Sesi berakhir. Silakan masukkan PIN kembali.'),
      onAdminUnauthorized: (msg) => wipeAdminStateOnly(msg || 'Sesi admin telah berakhir.'),
    });
  }, [wipeAllSessionState, wipeAdminStateOnly]);

  useEffect(() => {
    if (adminLockSeconds <= 0) return;
    const t = window.setInterval(() => {
      setAdminLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [adminLockSeconds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAdminModalOpen(false);
        setActivityModalOpen(false);
        setPresensiActivity(null);
        setConfirmState(null);
        return;
      }
      if (!hasAccess || e.repeat) return;
      if (e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setAdminModalError('');
        setAdminModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasAccess]);

  const handleLogoTap = () => {
    if (!hasAccess) return;
    tapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1500);
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      setAdminModalError('');
      setAdminModalOpen(true);
    }
  };

  const fetchOperationalData = useCallback(async () => {
    if (!hasAccessToken()) return;
    setLoadingData(true);
    try {
      const res = await postApi('getAllData');
      if (res.status === 'success') {
        setAppData({
          wilayah: Array.isArray(res.wilayah) ? (res.wilayah as WilayahItem[]) : [],
          aktivitas: Array.isArray(res.aktivitas) ? (res.aktivitas as ActivityItem[]) : [],
          penyapaanFreq:
            res.penyapaanFreq && typeof res.penyapaanFreq === 'object'
              ? (res.penyapaanFreq as Record<string, number>)
              : {},
          rekapSesi: Array.isArray(res.rekapSesi) ? (res.rekapSesi as RekapSesiItem[]) : [],
          presensiAnonKeys: Array.isArray(res.presensiAnonKeys)
            ? (res.presensiAnonKeys as string[])
            : [],
          ringkasan:
            res.ringkasan && typeof res.ringkasan === 'object'
              ? (res.ringkasan as OperationalData['ringkasan'])
              : EMPTY_DATA.ringkasan,
        });
      }
    } catch {
      showToast('Gagal memuat data operasional.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  const fetchAdminDetail = useCallback(async () => {
    try {
      const res = await postApi('getRiwayatAdmin');
      if (res.status === 'success') {
        setAdminData({
          presensi: Array.isArray(res.presensi) ? (res.presensi as AdminDetailData['presensi']) : [],
          penyapaan: Array.isArray(res.penyapaan) ? (res.penyapaan as AdminDetailData['penyapaan']) : [],
          diagnostics: res.diagnostics as AdminDetailData['diagnostics'],
        });
      }
    } catch {
      showToast('Gagal memuat data detail.', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    if (!isAdmin || !adminData) return;
    const targetName = sapaNamaKegiatan.trim().toLowerCase();
    const targetDate = normalizeDateKey(sapaTanggal);
    const next: Record<string, boolean> = {};
    for (const row of adminData.penyapaan) {
      if (
        row.Status === 'Sapa' &&
        row.NamaKegiatan.trim().toLowerCase() === targetName &&
        normalizeDateKey(row.Tanggal) === targetDate
      ) {
        next[`${row.Desa}||${row.Kelompok}`] = true;
      }
    }
    setSapaDraft(next);
  }, [isAdmin, adminData, sapaNamaKegiatan, sapaTanggal]);

  const handleUnlocked = useCallback(
    async (role: SessionRole) => {
      setAccessNotice('');
      setHasAccess(true);
      if (role === 'admin') {
        setIsAdmin(true);
        await Promise.all([fetchOperationalData(), fetchAdminDetail()]);
      } else {
        setIsAdmin(false);
        setAdminData(null);
        await fetchOperationalData();
      }
    },
    [fetchOperationalData, fetchAdminDetail]
  );

  const handleLogoutAccess = async () => {
    try {
      await postApi('logoutAccess');
    } catch {
      // Tetap bersihkan state lokal meskipun jaringan terputus
    }
    wipeAllSessionState('');
  };

  const handleVerifyAdmin = async (password: string) => {
    if (!password) {
      setAdminModalError('Masukkan sandi terlebih dahulu.');
      return;
    }
    setBusyAction(true);
    setAdminModalError('');
    try {
      const res = await postApi('verifyAdmin', { password });
      if (res.valid && res.adminToken) {
        setAdminToken(res.adminToken);
        setIsAdmin(true);
        setAdminModalOpen(false);
        setAdminRemaining(null);
        setAdminLockSeconds(0);
        await fetchAdminDetail();
        showToast('Sesi pengelolaan aktif.', 'success');
        return;
      }
      if (typeof res.remainingAttempts === 'number') setAdminRemaining(res.remainingAttempts);
      if (typeof res.retryAfter === 'number' && res.retryAfter > 0) setAdminLockSeconds(res.retryAfter);
      setAdminModalError(res.message || 'Sandi tidak valid.');
    } catch {
      setAdminModalError('Gagal menghubungi server.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLogoutAdmin = async () => {
    try {
      await postApi('logoutAdmin');
    } catch {
      // Bersihkan state admin lokal
    }
    wipeAdminStateOnly();
    showToast('Keluar dari sesi pengelolaan.', 'neutral');
  };

  const handleSaveActivity = async (payload: {
    namaKegiatan: string;
    tanggal: string;
    materi: string;
    penyampai: string;
  }) => {
    setBusyAction(true);
    try {
      const res = await postApi('saveActivity', payload);
      if (res.status === 'success') {
        setActivityModalOpen(false);
        await fetchOperationalData();
        showToast('Kegiatan berhasil ditambahkan.', 'success');
      } else {
        showToast(res.message || 'Gagal menyimpan kegiatan.', 'error');
      }
    } catch {
      showToast('Gagal menyimpan kegiatan.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSavePresensi = async (payload: {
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
  }) => {
    setBusyAction(true);
    try {
      const res = await postApi('savePresensi', payload);
      if (res.status === 'success') {
        setPresensiActivity(null);
        await fetchOperationalData();
        if (isAdmin) await fetchAdminDetail();
        showToast(res.updated ? 'Presensi berhasil diperbarui.' : 'Presensi berhasil dikirim.', 'success');
      } else {
        showToast(res.message || 'Gagal menyimpan presensi.', 'error');
      }
    } catch {
      showToast('Gagal menyimpan presensi.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSavePenyapaan = async () => {
    const namaKegiatan = sapaNamaKegiatan.trim();
    if (!namaKegiatan || !sapaTanggal) {
      showToast('Isi nama kegiatan dan tanggal terlebih dahulu.', 'error');
      return;
    }
    setBusyAction(true);
    try {
      const items = appData.wilayah.map((w) => ({
        desa: w.Desa,
        kelompok: w.Kelompok,
        status: sapaDraft[`${w.Desa}||${w.Kelompok}`] ? 'Sapa' : 'Belum Sapa',
      }));
      const res = await postApi('savePenyapaan', {
        namaKegiatan,
        tanggal: sapaTanggal,
        items,
      });
      if (res.status === 'success') {
        await fetchOperationalData();
        await fetchAdminDetail();
        showToast('Hasil penyapaan berhasil disimpan.', 'success');
      } else {
        showToast(res.message || 'Gagal menyimpan penyapaan.', 'error');
      }
    } catch {
      showToast('Gagal menyimpan penyapaan.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const anonKeysSet = useMemo(() => new Set(appData.presensiAnonKeys), [appData.presensiAnonKeys]);
  const desaList = useMemo(() => [...new Set(appData.wilayah.map((w) => w.Desa))], [appData.wilayah]);

  const navItems: Array<{ id: TabId; label: string }> = isAdmin
    ? [
        { id: 'beranda', label: 'Beranda' },
        { id: 'penyapaan', label: 'Penyapaan' },
        { id: 'rekap', label: 'Rekap Harian' },
        { id: 'evaluasi', label: 'Evaluasi' },
        { id: 'riwayat', label: 'Riwayat Detail' },
      ]
    : [
        { id: 'beranda', label: 'Beranda' },
        { id: 'penyapaan', label: 'Penyapaan' },
        { id: 'rekap', label: 'Rekap Harian' },
      ];

  if (!hasAccess) {
    return <AccessGate initialNotice={accessNotice} onUnlocked={handleUnlocked} />;
  }

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div onClick={handleLogoTap} className="flex items-center gap-3 shrink-0 select-none">
            <img
              src="/icon/logoos-192.png"
              alt="OS Studio"
              width={32}
              height={32}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover bg-slate-950 border border-slate-200 shrink-0"
            />
            <span className="font-semibold text-slate-900 tracking-tight whitespace-nowrap shrink-0">
              OS Studio
            </span>
          </div>

          <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-6 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-16 border-b-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'border-emerald-700 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={handleLogoutAdmin}
                className="h-9 px-3 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Keluar Admin
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleLogoutAccess}
              className="h-9 px-3 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Navigasi mobile"
          className="md:hidden border-t border-slate-100 bg-white overflow-x-auto"
        >
          <div className="px-4 flex items-center gap-4 min-w-max">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-11 border-b-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === item.id
                    ? 'border-emerald-700 text-slate-900'
                    : 'border-transparent text-slate-500'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loadingData ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((n) => (
              <div key={n} className="h-36 bg-white border border-slate-200 rounded-xl p-5 animate-pulse" />
            ))}
          </div>
        ) : activeTab === 'beranda' ? (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Jadwal Kegiatan
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Karanganyar Barat · {appData.ringkasan.totalWilayah} kelompok · {appData.ringkasan.totalLaporanMasuk} laporan masuk
                </p>
              </div>
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setActivityModalOpen(true)}
                  className="h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Kegiatan</span>
                </button>
              ) : null}
            </div>

            {appData.aktivitas.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                <CalendarDays className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">Belum ada jadwal kegiatan</p>
                <p className="text-xs text-slate-500">
                  Jadwal kegiatan terbaru akan tampil di sini setelah ditambahkan.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {appData.aktivitas.map((act) => (
                  <article
                    key={act.Id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-emerald-700">
                          {formatDateIndo(act.Tanggal)}
                        </p>
                        {isAdmin ? (
                          <button
                            type="button"
                            aria-label={`Hapus kegiatan ${act.NamaKegiatan}`}
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: 'Hapus Kegiatan',
                                description: `Hapus "${act.NamaKegiatan}" beserta seluruh laporan presensinya?`,
                                confirmLabel: 'Hapus',
                                onConfirm: async () => {
                                  setBusyAction(true);
                                  try {
                                    const res = await postApi('deleteActivity', { id: act.Id });
                                    if (res.status === 'success') {
                                      setConfirmState(null);
                                      await fetchOperationalData();
                                      if (isAdmin) await fetchAdminDetail();
                                      showToast('Kegiatan berhasil dihapus.', 'success');
                                    } else {
                                      showToast(res.message || 'Gagal menghapus kegiatan.', 'error');
                                    }
                                  } finally {
                                    setBusyAction(false);
                                  }
                                },
                              })
                            }
                            className="w-8 h-8 -mr-2 -mt-1 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {stripLeadingPunctuation(act.NamaKegiatan)}
                      </h2>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {stripLeadingPunctuation(act.Materi) || 'Materi belum dicantumkan'}
                        <span className="mx-1.5 text-slate-300">·</span>
                        {stripLeadingPunctuation(act.Penyampai) || '-'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500 tabular-nums">
                        {appData.presensiAnonKeys.filter((k) => k.startsWith(`${act.Id}||`)).length} kelompok melapor
                      </span>
                      <button
                        type="button"
                        onClick={() => setPresensiActivity(act)}
                        className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
                      >
                        Isi Presensi →
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : activeTab === 'penyapaan' ? (
          <section className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Penyapaan Wilayah
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Diurutkan dari frekuensi disapa paling sedikit. Empat urutan teratas menjadi prioritas rekomendasi.
                </p>
              </div>
              {isAdmin ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full md:w-auto">
                  <input
                    type="text"
                    value={sapaNamaKegiatan}
                    onChange={(e) => setSapaNamaKegiatan(e.target.value)}
                    placeholder="Nama kegiatan penyapaan..."
                    className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-emerald-700"
                  />
                  <input
                    type="date"
                    value={sapaTanggal}
                    onChange={(e) => setSapaTanggal(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-emerald-700"
                  />
                </div>
              ) : null}
            </div>

            <div className="space-y-6">
              {desaList.map((desa) => {
                const sorted = [...appData.wilayah.filter((w) => w.Desa === desa)].sort((a, b) => {
                  const ca = appData.penyapaanFreq[`${desa}||${a.Kelompok}`] || 0;
                  const cb = appData.penyapaanFreq[`${desa}||${b.Kelompok}`] || 0;
                  return ca !== cb ? ca - cb : a.Kelompok.localeCompare(b.Kelompok);
                });
                const recSet = new Set(sorted.slice(0, 4).map((k) => k.Kelompok));

                return (
                  <div key={desa} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-3">
                      <h2 className="text-base font-semibold text-slate-900">{desa}</h2>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {sorted.length} kelompok
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {sorted.map((k) => {
                        const wk = `${desa}||${k.Kelompok}`;
                        const count = appData.penyapaanFreq[wk] || 0;
                        const isRec = recSet.has(k.Kelompok);
                        const checked = Boolean(sapaDraft[wk]);

                        return (
                          <div
                            key={makeUniqueKey(desa, k.Kelompok)}
                            className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 ${
                              isRec ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900 truncate">{k.Kelompok}</p>
                                {isRec ? (
                                  <p className="text-xs text-emerald-700 mt-0.5">Rekomendasi</p>
                                ) : null}
                              </div>
                              <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                                {count}x
                              </span>
                            </div>

                            {isAdmin ? (
                              <div className="flex items-center gap-4 text-xs text-slate-700 pt-1 border-t border-slate-200/70">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`sapa_${makeUniqueKey(desa, k.Kelompok)}`}
                                    checked={checked}
                                    onChange={() => setSapaDraft((prev) => ({ ...prev, [wk]: true }))}
                                    className="accent-emerald-700"
                                  />
                                  Sapa
                                </label>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`sapa_${makeUniqueKey(desa, k.Kelompok)}`}
                                    checked={!checked}
                                    onChange={() => setSapaDraft((prev) => ({ ...prev, [wk]: false }))}
                                    className="accent-slate-600"
                                  />
                                  Belum
                                </label>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {isAdmin ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleSavePenyapaan}
                  className="h-11 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>{busyAction ? 'Menyimpan...' : 'Simpan Penyapaan'}</span>
                </button>
              </div>
            ) : null}
          </section>
        ) : activeTab === 'rekap' ? (
          <section className="space-y-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                Rekap Harian
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Ringkasan sesi penyapaan dan agregat kehadiran wilayah.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Total Kegiatan</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                  {appData.ringkasan.totalAktivitas}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Total Hadir</p>
                <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                  {appData.ringkasan.totalHadir}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Total Ijin</p>
                <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
                  {appData.ringkasan.totalIzin}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Total Tanpa Ket.</p>
                <p className="mt-1 text-2xl font-semibold text-rose-700 tabular-nums">
                  {appData.ringkasan.totalAlfa}
                </p>
              </div>
            </div>

            {appData.rekapSesi.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                Belum ada rekapitulasi sesi penyapaan harian.
              </div>
            ) : (
              <div className="space-y-4">
                {appData.rekapSesi.map((sess) => (
                  <article key={sess.key} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          {stripLeadingPunctuation(sess.namaKegiatan)}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">{formatDateIndo(sess.tanggal)}</p>
                      </div>
                      <p className="text-xs font-medium text-emerald-700 tabular-nums">
                        {sess.totalDisapa} kelompok disapa
                      </p>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
                      {Object.entries(sess.perDesaCount)
                        .map(([d, n]) => `${d}: ${n}`)
                        .join(' · ')}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : activeTab === 'evaluasi' && isAdmin && adminData ? (
          <EvaluasiView
            wilayah={appData.wilayah}
            aktivitas={appData.aktivitas}
            adminData={adminData}
          />
        ) : activeTab === 'riwayat' && isAdmin && adminData ? (
          <RiwayatAdminView
            aktivitas={appData.aktivitas}
            adminData={adminData}
            onRequestDeletePresensi={(id, label) =>
              setConfirmState({
                open: true,
                title: 'Hapus Laporan Presensi',
                description: `Hapus laporan presensi untuk "${label}"?`,
                confirmLabel: 'Hapus',
                onConfirm: async () => {
                  setBusyAction(true);
                  try {
                    const res = await postApi('deletePresensi', { id });
                    if (res.status === 'success') {
                      setConfirmState(null);
                      await fetchOperationalData();
                      await fetchAdminDetail();
                      showToast('Laporan presensi dihapus.', 'success');
                    } else {
                      showToast(res.message || 'Gagal menghapus data.', 'error');
                    }
                  } finally {
                    setBusyAction(false);
                  }
                },
              })
            }
            onRequestResetPresensi={(activityId, label) =>
              setConfirmState({
                open: true,
                title: 'Reset Laporan Presensi',
                description: `Tindakan ini akan menghapus ${label}. Lanjutkan?`,
                confirmLabel: 'Reset Data',
                onConfirm: async () => {
                  setBusyAction(true);
                  try {
                    const res = await postApi('resetPresensiData', { activityId });
                    if (res.status === 'success') {
                      setConfirmState(null);
                      await fetchOperationalData();
                      await fetchAdminDetail();
                      showToast('Data presensi berhasil direset.', 'success');
                    } else {
                      showToast(res.message || 'Gagal mereset data.', 'error');
                    }
                  } finally {
                    setBusyAction(false);
                  }
                },
              })
            }
          />
        ) : null}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-xs text-slate-500">
          OS Studio Karanganyar Barat
        </div>
      </footer>

      <AdminLoginModal
        open={adminModalOpen}
        isAdmin={isAdmin}
        busy={busyAction}
        error={adminModalError}
        lockSeconds={adminLockSeconds}
        remainingAttempts={adminRemaining}
        onClose={() => setAdminModalOpen(false)}
        onSubmit={handleVerifyAdmin}
      />

      <ActivityModal
        open={activityModalOpen}
        busy={busyAction}
        onClose={() => setActivityModalOpen(false)}
        onSave={handleSaveActivity}
      />

      <PresensiModal
        activity={presensiActivity}
        wilayah={appData.wilayah}
        anonKeys={anonKeysSet}
        adminPresensi={isAdmin && adminData ? adminData.presensi : null}
        busy={busyAction}
        onClose={() => setPresensiActivity(null)}
        onSubmit={handleSavePresensi}
      />

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Konfirmasi'}
        destructive
        busy={busyAction}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (confirmState) void confirmState.onConfirm();
        }}
      />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg text-sm font-medium text-white shadow-lg max-w-[92vw] ${
            toast.tone === 'success'
              ? 'bg-emerald-700'
              : toast.tone === 'error'
              ? 'bg-rose-600'
              : 'bg-slate-900'
          }`}
        >
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
