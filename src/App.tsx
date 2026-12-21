import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LogOut,
  Plus,
  Trash2,
  CalendarDays,
  Send,
  Search,
  FilterX,
  ArrowRight,
  Users,
} from 'lucide-react';
import {
  clearAdminToken,
  clearAllTokens,
  hasAccessToken,
  postApi,
  registerAuthHandlers,
  setAdminToken,
} from './lib/api';
import {
  extractMonthKey,
  formatDateIndo,
  formatMonthIndo,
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

  // Filter Rekap Penyapaan
  const [rekapSearch, setRekapSearch] = useState('');
  const [rekapBulan, setRekapBulan] = useState('ALL');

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

  const selectedSapaCount = useMemo(
    () => Object.values(sapaDraft).filter(Boolean).length,
    [sapaDraft]
  );

  // Daftar bulan & filter untuk Rekap Penyapaan
  const rekapMonthList = useMemo(() => {
    const set = new Set<string>();
    for (const s of appData.rekapSesi) {
      const m = extractMonthKey(s.tanggal);
      if (m) set.add(m);
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [appData.rekapSesi]);

  const filteredRekapSesi = useMemo(() => {
    const q = rekapSearch.trim().toLowerCase();
    return appData.rekapSesi.filter((sess) => {
      if (rekapBulan !== 'ALL' && extractMonthKey(sess.tanggal) !== rekapBulan) return false;
      if (!q) return true;
      const inName = sess.namaKegiatan.toLowerCase().includes(q);
      const inDesa = Object.keys(sess.perDesaCount || {}).some((d) => d.toLowerCase().includes(q));
      const inKelompok = Object.values(sess.perDesaKelompok || {}).some((arr) =>
        arr.some((k) => k.toLowerCase().includes(q))
      );
      return inName || inDesa || inKelompok;
    });
  }, [appData.rekapSesi, rekapSearch, rekapBulan]);

  const rekapSummary = useMemo(() => {
    let totalDisapa = 0;
    const desaSet = new Set<string>();
    for (const s of filteredRekapSesi) {
      totalDisapa += s.totalDisapa || 0;
      for (const d of Object.keys(s.perDesaCount || {})) {
        if ((s.perDesaCount[d] || 0) > 0) desaSet.add(d);
      }
    }
    return {
      totalKegiatan: filteredRekapSesi.length,
      totalDisapa,
      totalDesa: desaSet.size,
    };
  }, [filteredRekapSesi]);

  const navItems: Array<{ id: TabId; label: string }> = isAdmin
    ? [
        { id: 'beranda', label: 'Beranda' },
        { id: 'penyapaan', label: 'Penyapaan' },
        { id: 'rekap', label: 'Rekap Penyapaan' },
        { id: 'evaluasi', label: 'Evaluasi' },
        { id: 'riwayat', label: 'Riwayat Detail' },
      ]
    : [
        { id: 'beranda', label: 'Beranda' },
        { id: 'penyapaan', label: 'Penyapaan' },
        { id: 'rekap', label: 'Rekap Penyapaan' },
      ];

  if (!hasAccess) {
    return <AccessGate initialNotice={accessNotice} onUnlocked={handleUnlocked} />;
  }

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="sticky top-0 z-40 bg-white/92 backdrop-blur-md border-b border-[#d4e0d9]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div onClick={handleLogoTap} className="flex items-center gap-3 shrink-0 select-none">
            <img
              src="/icon/logoos-192.png"
              alt="OS Studio"
              width={34}
              height={34}
              referrerPolicy="no-referrer"
              className="w-8.5 h-8.5 rounded-full object-cover bg-[#180800] ring-2 ring-[#d4e0d9] shrink-0"
            />
            <span className="font-bold text-[15px] text-[#0b3b2e] tracking-tight whitespace-nowrap shrink-0">
              OS Studio
            </span>
          </div>

          <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-6 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-16 border-b-[2.5px] text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'border-[#0b3b2e] text-[#0b3b2e]'
                    : 'border-transparent text-[#536c63] hover:text-[#10231d]'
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
                className="h-9 px-3 rounded-xl border border-[#c5d4cb] bg-[#f5f8f6] text-[#1b362d] hover:bg-[#e7efe9] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Keluar Admin
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleLogoutAccess}
              className="h-9 px-3 rounded-xl border border-[#c5d4cb] bg-white text-[#1b362d] hover:bg-[#edf2ef] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Navigasi mobile"
          className="md:hidden border-t border-[#e3ebe6] bg-white/95 overflow-x-auto"
        >
          <div className="px-4 flex items-center gap-5 min-w-max">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-11 border-b-[2.5px] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeTab === item.id
                    ? 'border-[#0b3b2e] text-[#0b3b2e]'
                    : 'border-transparent text-[#536c63]'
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
          <div className="space-y-5">
            <div className="h-36 rounded-2xl bg-[#dbe5df] animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[0, 1, 2].map((n) => (
                <div key={n} className="h-44 app-surface-card rounded-2xl animate-pulse" />
              ))}
            </div>
          </div>
        ) : activeTab === 'beranda' ? (
          <section className="space-y-6">
            {/* Hero Banner */}
            <div className="hero-pine-surface rounded-2xl p-6 sm:p-8 text-white shadow-[0_14px_34px_-18px_rgba(7,38,29,0.55)]">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs font-semibold text-amber-300/95 tracking-wide">
                    OS Studio Karanganyar Barat
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Jadwal Kegiatan &amp; Presensi Kelompok
                  </h1>
                  <p className="text-sm text-white/80 leading-relaxed">
                    {appData.ringkasan.totalWilayah} kelompok
                    <span className="mx-2 text-white/40">·</span>
                    {appData.ringkasan.totalAktivitas} kegiatan
                    <span className="mx-2 text-white/40">·</span>
                    {appData.ringkasan.totalLaporanMasuk} laporan presensi masuk
                  </p>
                </div>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setActivityModalOpen(true)}
                    className="h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#10231d] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer self-start sm:self-auto shadow-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Buat Kegiatan</span>
                  </button>
                ) : null}
              </div>
            </div>

            {appData.aktivitas.length === 0 ? (
              <div className="app-surface-card rounded-2xl p-12 text-center space-y-2.5">
                <CalendarDays className="w-8 h-8 text-[#0b3b2e]/60 mx-auto" />
                <p className="text-base font-semibold text-[#10231d]">Belum ada jadwal kegiatan</p>
                <p className="text-sm text-[#445a52]">
                  Jadwal kegiatan terbaru akan tampil di sini setelah ditambahkan.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {appData.aktivitas.map((act) => {
                  const reportedCount = appData.presensiAnonKeys.filter((k) =>
                    k.startsWith(`${act.Id}||`)
                  ).length;
                  const totalWil = appData.wilayah.length || 1;
                  const progressPct = Math.min(100, Math.round((reportedCount / totalWil) * 100));

                  return (
                    <article
                      key={act.Id}
                      className="app-surface-card rounded-2xl p-5 flex flex-col justify-between gap-5 hover:border-[#9eb9aa] hover:-translate-y-0.5 transition-all"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-[#0f5c46]">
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
                              className="w-8 h-8 -mr-2 -mt-1 inline-flex items-center justify-center rounded-lg text-[#6a8278] hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : null}
                        </div>
                        <h2 className="text-lg font-bold text-[#10231d] leading-snug">
                          {stripLeadingPunctuation(act.NamaKegiatan)}
                        </h2>
                        <p className="text-xs text-[#445a52] leading-relaxed">
                          {stripLeadingPunctuation(act.Materi) || 'Materi belum dicantumkan'}
                          <span className="mx-1.5 text-[#b6c9be]">·</span>
                          {stripLeadingPunctuation(act.Penyampai) || '-'}
                        </p>
                      </div>

                      <div className="space-y-3 pt-3 border-t border-[#e6ede9]">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-[#445a52]">
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <Users className="w-3.5 h-3.5 text-[#0f5c46]" />
                              {reportedCount} / {appData.wilayah.length} kelompok melapor
                            </span>
                            <span className="font-mono font-semibold text-[#0b3b2e] tabular-nums">
                              {progressPct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#e5eee8] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0f5c46] transition-all duration-300"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPresensiActivity(act)}
                          className="w-full h-10 rounded-xl bg-[#0b3b2e] hover:bg-[#0f4c3b] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <span>Isi Presensi</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === 'penyapaan' ? (
          <section className={`space-y-6 ${isAdmin ? 'pb-24' : ''}`}>
            <div className="hero-pine-surface rounded-2xl p-6 sm:p-7 text-white shadow-[0_14px_34px_-18px_rgba(7,38,29,0.55)]">
              <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-amber-300/95 tracking-wide">
                    Pemetaan Prioritas Wilayah
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
                    Penyapaan Wilayah
                  </h1>
                  <p className="text-sm text-white/80 mt-1.5 max-w-2xl">
                    Diurutkan dari frekuensi disapa paling sedikit. Empat urutan teratas pada tiap desa menjadi prioritas rekomendasi.
                  </p>
                </div>

                {isAdmin ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto">
                    <input
                      type="text"
                      value={sapaNamaKegiatan}
                      onChange={(e) => setSapaNamaKegiatan(e.target.value)}
                      placeholder="Nama kegiatan penyapaan..."
                      className="h-11 px-3.5 rounded-xl border border-white/25 bg-white text-[#10231d] placeholder:text-[#6a8278] text-sm font-medium focus:outline-none focus:ring-4 focus:ring-amber-400/35"
                    />
                    <input
                      type="date"
                      value={sapaTanggal}
                      onChange={(e) => setSapaTanggal(e.target.value)}
                      className="h-11 px-3.5 rounded-xl border border-white/25 bg-white text-[#10231d] text-sm font-medium focus:outline-none focus:ring-4 focus:ring-amber-400/35"
                    />
                  </div>
                ) : null}
              </div>
            </div>

            <div className="space-y-5">
              {desaList.map((desa) => {
                const sorted = [...appData.wilayah.filter((w) => w.Desa === desa)].sort((a, b) => {
                  const ca = appData.penyapaanFreq[`${desa}||${a.Kelompok}`] || 0;
                  const cb = appData.penyapaanFreq[`${desa}||${b.Kelompok}`] || 0;
                  return ca !== cb ? ca - cb : a.Kelompok.localeCompare(b.Kelompok);
                });
                const recSet = new Set(sorted.slice(0, 4).map((k) => k.Kelompok));

                return (
                  <div key={desa} className="app-surface-card rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-baseline justify-between gap-3 border-b border-[#e5ede8] pb-3">
                      <h2 className="text-lg font-bold text-[#10231d]">{desa}</h2>
                      <span className="text-xs font-medium text-[#536c63] tabular-nums">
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
                            className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                              isAdmin && checked
                                ? 'border-[#0b3b2e] bg-[#e5f2eb]'
                                : isRec
                                ? 'border-amber-200 bg-amber-50/70'
                                : 'border-[#d8e3dd] bg-[#f7faf8]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#10231d] truncate">
                                  {k.Kelompok}
                                </p>
                                {isRec ? (
                                  <p className="text-[11px] font-semibold text-amber-800 mt-0.5">
                                    Prioritas rekomendasi
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-[#5d736b] mt-0.5">
                                    Terjadwal reguler
                                  </p>
                                )}
                              </div>
                              <span className="text-xs font-mono font-bold text-[#0b3b2e] tabular-nums shrink-0">
                                {count}x
                              </span>
                            </div>

                            {isAdmin ? (
                              <div className="flex items-center gap-4 text-xs font-semibold text-[#1b362d] pt-2 border-t border-[#d4e0d9]/80">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`sapa_${makeUniqueKey(desa, k.Kelompok)}`}
                                    checked={checked}
                                    onChange={() => setSapaDraft((prev) => ({ ...prev, [wk]: true }))}
                                    className="accent-[#0b3b2e] w-3.5 h-3.5"
                                  />
                                  Sapa
                                </label>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`sapa_${makeUniqueKey(desa, k.Kelompok)}`}
                                    checked={!checked}
                                    onChange={() => setSapaDraft((prev) => ({ ...prev, [wk]: false }))}
                                    className="accent-[#5d736b] w-3.5 h-3.5"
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

            {/* Tombol Simpan Penyapaan Melayang Kanan Bawah (Khusus Admin) */}
            {isAdmin ? (
              <div className="fixed bottom-5 right-5 z-40">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleSavePenyapaan}
                  className="h-12 px-5 rounded-2xl bg-[#0b3b2e] hover:bg-[#0f4c3b] active:scale-[0.98] disabled:opacity-65 text-white text-sm font-bold inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap shadow-[0_14px_30px_-8px_rgba(7,38,29,0.55)] border border-white/15 transition-all"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {busyAction
                      ? 'Menyimpan...'
                      : selectedSapaCount > 0
                      ? `Simpan Penyapaan (${selectedSapaCount})`
                      : 'Simpan Penyapaan'}
                  </span>
                </button>
              </div>
            ) : null}
          </section>
        ) : activeTab === 'rekap' ? (
          <section className="space-y-6">
            <div className="hero-pine-surface rounded-2xl p-6 sm:p-7 text-white shadow-[0_14px_34px_-18px_rgba(7,38,29,0.55)]">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-amber-300/95 tracking-wide">
                    Riwayat Kegiatan Wilayah
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
                    Rekap Penyapaan
                  </h1>
                  <p className="text-sm text-white/80 mt-1.5 max-w-2xl">
                    Daftar sesi penyapaan yang tercatat beserta nama kelompok yang telah disapa pada setiap kegiatan.
                  </p>
                </div>
                {rekapSearch || rekapBulan !== 'ALL' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRekapSearch('');
                      setRekapBulan('ALL');
                    }}
                    className="h-10 px-4 rounded-xl bg-white/14 hover:bg-white/22 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer self-start sm:self-auto transition-colors"
                  >
                    <FilterX className="w-3.5 h-3.5" />
                    <span>Reset Filter</span>
                  </button>
                ) : null}
              </div>
            </div>

            {/* Grid Ringkasan Penyapaan (Tanpa Total Hadir/Izin/Tanpa Keterangan) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="app-surface-card rounded-2xl p-5">
                <p className="text-xs font-semibold text-[#445a52]">Total Kegiatan</p>
                <p className="mt-1.5 text-3xl font-bold text-[#0b3b2e] font-mono tabular-nums tracking-tight">
                  {rekapSummary.totalKegiatan}
                </p>
                <p className="text-xs text-[#5d736b] mt-1">
                  {rekapBulan === 'ALL' ? 'Seluruh periode tercatat' : formatMonthIndo(rekapBulan)}
                </p>
              </div>
              <div className="app-surface-card rounded-2xl p-5">
                <p className="text-xs font-semibold text-[#445a52]">Total Kunjungan Sapa</p>
                <p className="mt-1.5 text-3xl font-bold text-[#14634c] font-mono tabular-nums tracking-tight">
                  {rekapSummary.totalDisapa}
                </p>
                <p className="text-xs text-[#5d736b] mt-1">Akumulasi kelompok disapa</p>
              </div>
              <div className="app-surface-card rounded-2xl p-5">
                <p className="text-xs font-semibold text-[#445a52]">Cakupan Desa</p>
                <p className="mt-1.5 text-3xl font-bold text-amber-700 font-mono tabular-nums tracking-tight">
                  {rekapSummary.totalDesa}
                </p>
                <p className="text-xs text-[#5d736b] mt-1">Desa tersapa pada hasil filter</p>
              </div>
            </div>

            {/* Filter Pencarian & Bulan */}
            <div className="app-surface-card rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="rekap-search" className="block text-xs font-semibold text-[#1b362d]">
                  Cari Kegiatan / Kelompok
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#5d736b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="rekap-search"
                    type="search"
                    value={rekapSearch}
                    onChange={(e) => setRekapSearch(e.target.value)}
                    placeholder="Cari nama kegiatan, desa, atau nama kelompok..."
                    className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rekap-bulan" className="block text-xs font-semibold text-[#1b362d]">
                  Filter Bulan
                </label>
                <select
                  id="rekap-bulan"
                  value={rekapBulan}
                  onChange={(e) => setRekapBulan(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm font-medium focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
                >
                  <option value="ALL">Semua Bulan</option>
                  {rekapMonthList.map((m) => (
                    <option key={m} value={m}>{formatMonthIndo(m)}</option>
                  ))}
                </select>
              </div>
            </div>

            {filteredRekapSesi.length === 0 ? (
              <div className="app-surface-card rounded-2xl p-12 text-center space-y-2">
                <p className="text-base font-semibold text-[#10231d]">
                  {appData.rekapSesi.length === 0
                    ? 'Belum ada rekap penyapaan tercatat'
                    : 'Tidak ada kegiatan yang sesuai filter'}
                </p>
                <p className="text-sm text-[#445a52]">
                  {appData.rekapSesi.length === 0
                    ? 'Rekap sesi penyapaan akan muncul di sini setelah data disimpan.'
                    : 'Coba ubah kata kunci pencarian atau pilih bulan lain.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredRekapSesi.map((sess) => {
                  const desaEntries = Object.entries(sess.perDesaCount || {}).sort(([a], [b]) =>
                    a.localeCompare(b)
                  );
                  return (
                    <article key={sess.key} className="app-surface-card rounded-2xl p-5 sm:p-6 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-[#e5ede8]">
                        <div>
                          <h2 className="text-lg font-bold text-[#10231d]">
                            {stripLeadingPunctuation(sess.namaKegiatan)}
                          </h2>
                          <p className="text-xs font-medium text-[#536c63] mt-0.5">
                            {formatDateIndo(sess.tanggal)}
                          </p>
                        </div>
                        <p className="text-xs font-bold text-[#0b3b2e] tabular-nums whitespace-nowrap">
                          {sess.totalDisapa} kelompok disapa
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {desaEntries.map(([desa, count]) => {
                          const kelompokList = sess.perDesaKelompok?.[desa] || [];
                          return (
                            <div
                              key={desa}
                              className="rounded-xl bg-[#f5f8f6] border border-[#dce6e0] p-3.5 space-y-1.5"
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <p className="text-xs font-bold text-[#0b3b2e]">{desa}</p>
                                <span className="text-[11px] font-mono font-semibold text-[#536c63] tabular-nums">
                                  {count} kelompok
                                </span>
                              </div>
                              {kelompokList.length > 0 ? (
                                <p className="text-xs text-[#1b362d] leading-relaxed">
                                  {kelompokList.join(' · ')}
                                </p>
                              ) : (
                                <p className="text-xs text-[#5d736b]">
                                  {count} kelompok disapa
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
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

      <footer className="border-t border-[#d4e0d9] bg-white/75 py-4 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between text-xs text-[#536c63]">
          <span>OS Studio Karanganyar Barat</span>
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
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-sm font-semibold text-white shadow-xl max-w-[92vw] ${
            toast.tone === 'success'
              ? 'bg-[#0b3b2e]'
              : toast.tone === 'error'
              ? 'bg-rose-700'
              : 'bg-[#10231d]'
          }`}
        >
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
