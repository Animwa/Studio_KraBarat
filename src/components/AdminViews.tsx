import { useMemo, useState } from 'react';
import { Trash2, RotateCcw, FilterX } from 'lucide-react';
import type { ActivityItem, AdminDetailData, WilayahItem } from '../types';
import {
  calcPercent,
  extractMonthKey,
  formatMonthIndo,
  formatPercent,
  formatShortDateIndo,
  makeUniqueKey,
} from '../lib/format';

interface EvaluasiViewProps {
  wilayah: WilayahItem[];
  aktivitas: ActivityItem[];
  adminData: AdminDetailData;
}

export function EvaluasiView({ wilayah, aktivitas, adminData }: EvaluasiViewProps) {
  const [filterDesa, setFilterDesa] = useState('ALL');
  const [filterKelompok, setFilterKelompok] = useState('ALL');
  const [filterBulan, setFilterBulan] = useState('ALL');
  const [filterActivity, setFilterActivity] = useState('ALL');

  const desaList = useMemo(() => [...new Set(wilayah.map((w) => w.Desa))], [wilayah]);

  const monthList = useMemo(() => {
    const months = new Set<string>();
    for (const a of aktivitas) {
      const m = extractMonthKey(a.Tanggal);
      if (m) months.add(m);
    }
    return [...months].sort((a, b) => b.localeCompare(a));
  }, [aktivitas]);

  const activityDateMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of aktivitas) map[a.Id] = a.Tanggal;
    return map;
  }, [aktivitas]);

  const availableActivities = useMemo(() => {
    if (filterBulan === 'ALL') return aktivitas;
    return aktivitas.filter((a) => extractMonthKey(a.Tanggal) === filterBulan);
  }, [aktivitas, filterBulan]);

  const availableKelompok = useMemo(() => {
    const list = filterDesa === 'ALL' ? wilayah : wilayah.filter((w) => w.Desa === filterDesa);
    return [...list].sort((a, b) => {
      if (a.Desa !== b.Desa) return a.Desa.localeCompare(b.Desa);
      return a.Kelompok.localeCompare(b.Kelompok);
    });
  }, [wilayah, filterDesa]);

  const handleDesaChange = (nextDesa: string) => {
    setFilterDesa(nextDesa);
    if (filterKelompok !== 'ALL' && nextDesa !== 'ALL') {
      const [selectedDesa] = filterKelompok.split('||');
      if (selectedDesa !== nextDesa) setFilterKelompok('ALL');
    }
  };

  const handleBulanChange = (nextBulan: string) => {
    setFilterBulan(nextBulan);
    if (filterActivity !== 'ALL' && nextBulan !== 'ALL') {
      const actDate = activityDateMap[filterActivity];
      if (!actDate || extractMonthKey(actDate) !== nextBulan) {
        setFilterActivity('ALL');
      }
    }
  };

  const hasActiveFilter =
    filterDesa !== 'ALL' ||
    filterKelompok !== 'ALL' ||
    filterBulan !== 'ALL' ||
    filterActivity !== 'ALL';

  const resetFilters = () => {
    setFilterDesa('ALL');
    setFilterKelompok('ALL');
    setFilterBulan('ALL');
    setFilterActivity('ALL');
  };

  const filteredPresensi = useMemo(() => {
    return adminData.presensi.filter((p) => {
      if (filterActivity !== 'ALL' && p.ActivityId !== filterActivity) return false;
      if (filterBulan !== 'ALL') {
        const actDate = activityDateMap[p.ActivityId] || p.Timestamp;
        if (extractMonthKey(actDate) !== filterBulan) return false;
      }
      if (filterDesa !== 'ALL' && p.Desa !== filterDesa) return false;
      if (filterKelompok !== 'ALL' && `${p.Desa}||${p.Kelompok}` !== filterKelompok) return false;
      return true;
    });
  }, [adminData.presensi, filterActivity, filterBulan, filterDesa, filterKelompok, activityDateMap]);

  const displayedWilayah = useMemo(() => {
    return wilayah.filter((w) => {
      if (filterDesa !== 'ALL' && w.Desa !== filterDesa) return false;
      if (filterKelompok !== 'ALL' && `${w.Desa}||${w.Kelompok}` !== filterKelompok) return false;
      return true;
    });
  }, [wilayah, filterDesa, filterKelompok]);

  const missingGroups = useMemo(() => {
    if (filterActivity === 'ALL') return [];
    const filled = new Set(filteredPresensi.map((p) => `${p.Desa}||${p.Kelompok}`));
    return displayedWilayah.filter((w) => !filled.has(`${w.Desa}||${w.Kelompok}`));
  }, [filterActivity, filteredPresensi, displayedWilayah]);

  const rows = useMemo(() => {
    const prsMap: Record<
      string,
      {
        hadirL: number;
        hadirP: number;
        ijinL: number;
        ijinP: number;
        tanpaL: number;
        tanpaP: number;
        ket: string[];
      }
    > = {};

    for (const pr of filteredPresensi) {
      const k = `${pr.Desa}||${pr.Kelompok}`;
      if (!prsMap[k]) {
        prsMap[k] = { hadirL: 0, hadirP: 0, ijinL: 0, ijinP: 0, tanpaL: 0, tanpaP: 0, ket: [] };
      }
      prsMap[k].hadirL += Number(pr.HadirPutra || 0);
      prsMap[k].hadirP += Number(pr.HadirPutri || 0);
      prsMap[k].ijinL += Number(pr.IzinPutra || 0);
      prsMap[k].ijinP += Number(pr.IzinPutri || 0);
      prsMap[k].tanpaL += Number(pr.AlfaPutra || 0);
      prsMap[k].tanpaP += Number(pr.AlfaPutri || 0);
      if (pr.Keterangan && pr.Keterangan.trim()) {
        prsMap[k].ket.push(pr.Keterangan.trim());
      }
    }

    return displayedWilayah.map((w) => {
      const k = `${w.Desa}||${w.Kelompok}`;
      const p = prsMap[k] || {
        hadirL: 0,
        hadirP: 0,
        ijinL: 0,
        ijinP: 0,
        tanpaL: 0,
        tanpaP: 0,
        ket: [],
      };
      const hadirTotal = p.hadirL + p.hadirP;
      const ijinTotal = p.ijinL + p.ijinP;
      const tanpaTotal = p.tanpaL + p.tanpaP;
      const total = hadirTotal + ijinTotal + tanpaTotal;
      return {
        key: makeUniqueKey(w.Desa, w.Kelompok),
        kelompok: w.Kelompok,
        desa: w.Desa,
        total,
        hadirL: p.hadirL,
        hadirP: p.hadirP,
        ijinL: p.ijinL,
        ijinP: p.ijinP,
        tanpaL: p.tanpaL,
        tanpaP: p.tanpaP,
        hadirTotal,
        ijinTotal,
        tanpaTotal,
        hadirPct: calcPercent(hadirTotal, total),
        ijinPct: calcPercent(ijinTotal, total),
        tanpaPct: calcPercent(tanpaTotal, total),
        keterangan: p.ket.join('; '),
      };
    });
  }, [displayedWilayah, filteredPresensi]);

  const totals = useMemo(() => {
    let hadirL = 0;
    let hadirP = 0;
    let ijinL = 0;
    let ijinP = 0;
    let tanpaL = 0;
    let tanpaP = 0;
    for (const r of rows) {
      hadirL += r.hadirL;
      hadirP += r.hadirP;
      ijinL += r.ijinL;
      ijinP += r.ijinP;
      tanpaL += r.tanpaL;
      tanpaP += r.tanpaP;
    }
    const hadir = hadirL + hadirP;
    const ijin = ijinL + ijinP;
    const tanpa = tanpaL + tanpaP;
    return {
      hadirL,
      hadirP,
      ijinL,
      ijinP,
      tanpaL,
      tanpaP,
      hadir,
      ijin,
      tanpa,
      total: hadir + ijin + tanpa,
    };
  }, [rows]);

  return (
    <div className="space-y-6">
      <div className="hero-pine-surface rounded-2xl p-6 sm:p-7 text-white shadow-[0_14px_34px_-18px_rgba(7,38,29,0.55)]">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-emerald-200/90 tracking-wide">
              Panel Pengelolaan · Rekapitulasi Wilayah
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Evaluasi Kehadiran Kelompok
            </h1>
            <p className="text-sm text-white/75 mt-1.5 max-w-2xl">
              Pantau jumlah jama&apos;ah, rincian hadir, ijin, tanpa keterangan, dan persentase capaian berdasarkan desa, kelompok, bulan, atau kegiatan tertentu.
            </p>
          </div>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              className="h-10 px-4 rounded-xl bg-white/14 hover:bg-white/22 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer self-start sm:self-auto transition-colors"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="app-surface-card rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="eval-desa" className="block text-xs font-semibold text-[#1b362d]">
              Desa
            </label>
            <select
              id="eval-desa"
              value={filterDesa}
              onChange={(e) => handleDesaChange(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm font-medium focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
            >
              <option value="ALL">Semua Desa</option>
              {desaList.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="eval-kelompok" className="block text-xs font-semibold text-[#1b362d]">
              Kelompok
            </label>
            <select
              id="eval-kelompok"
              value={filterKelompok}
              onChange={(e) => setFilterKelompok(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm font-medium focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
            >
              <option value="ALL">Semua Kelompok</option>
              {availableKelompok.map((k) => (
                <option key={`${k.Desa}||${k.Kelompok}`} value={`${k.Desa}||${k.Kelompok}`}>
                  {filterDesa === 'ALL' ? `${k.Kelompok} (${k.Desa})` : k.Kelompok}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="eval-bulan" className="block text-xs font-semibold text-[#1b362d]">
              Bulan
            </label>
            <select
              id="eval-bulan"
              value={filterBulan}
              onChange={(e) => handleBulanChange(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm font-medium focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
            >
              <option value="ALL">Semua Bulan</option>
              {monthList.map((m) => (
                <option key={m} value={m}>{formatMonthIndo(m)}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="eval-act" className="block text-xs font-semibold text-[#1b362d]">
              Kegiatan
            </label>
            <select
              id="eval-act"
              value={filterActivity}
              onChange={(e) => setFilterActivity(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm font-medium focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
            >
              <option value="ALL">Semua Kegiatan</option>
              {availableActivities.map((a) => (
                <option key={a.Id} value={a.Id}>
                  {a.NamaKegiatan} ({formatShortDateIndo(a.Tanggal)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="app-surface-card rounded-2xl p-5 flex flex-col justify-between gap-2">
          <p className="text-xs font-semibold text-[#445a52]">Jumlah Jama&apos;ah (Total)</p>
          <p className="text-3xl font-bold text-[#10231d] font-mono tabular-nums tracking-tight">
            {totals.total}
          </p>
          <p className="text-xs text-[#5d736b] tabular-nums">
            Dari {displayedWilayah.length} kelompok
          </p>
        </div>

        <div className="app-surface-card rounded-2xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-semibold text-emerald-800">Total Hadir</p>
            <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
              {formatPercent(totals.hadir, totals.total)}
            </span>
          </div>
          <p className="text-3xl font-bold text-emerald-800 font-mono tabular-nums tracking-tight">
            {totals.hadir}
          </p>
          <div className="h-1.5 w-full rounded-full bg-emerald-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
              style={{ width: `${calcPercent(totals.hadir, totals.total)}%` }}
            />
          </div>
        </div>

        <div className="app-surface-card rounded-2xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-semibold text-amber-800">Total Ijin</p>
            <span className="text-xs font-mono font-semibold text-amber-700 tabular-nums">
              {formatPercent(totals.ijin, totals.total)}
            </span>
          </div>
          <p className="text-3xl font-bold text-amber-700 font-mono tabular-nums tracking-tight">
            {totals.ijin}
          </p>
          <div className="h-1.5 w-full rounded-full bg-amber-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-600 transition-all duration-300"
              style={{ width: `${calcPercent(totals.ijin, totals.total)}%` }}
            />
          </div>
        </div>

        <div className="app-surface-card rounded-2xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-semibold text-rose-800">Total Tanpa Ket.</p>
            <span className="text-xs font-mono font-semibold text-rose-700 tabular-nums">
              {formatPercent(totals.tanpa, totals.total)}
            </span>
          </div>
          <p className="text-3xl font-bold text-rose-700 font-mono tabular-nums tracking-tight">
            {totals.tanpa}
          </p>
          <div className="h-1.5 w-full rounded-full bg-rose-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-rose-600 transition-all duration-300"
              style={{ width: `${calcPercent(totals.tanpa, totals.total)}%` }}
            />
          </div>
        </div>
      </div>

      {filterActivity !== 'ALL' ? (
        <div
          className={`rounded-2xl border p-4 sm:p-5 space-y-2 ${
            missingGroups.length > 0
              ? 'bg-amber-50/80 border-amber-200'
              : 'bg-emerald-50/80 border-emerald-200'
          }`}
        >
          <h3
            className={`text-sm font-semibold ${
              missingGroups.length > 0 ? 'text-amber-950' : 'text-emerald-950'
            }`}
          >
            {missingGroups.length > 0
              ? `Kelompok Belum Melaporkan Presensi (${missingGroups.length})`
              : 'Seluruh kelompok pada filter ini sudah melaporkan presensi.'}
          </h3>
          {missingGroups.length > 0 ? (
            <p className="text-xs text-amber-900/85 leading-relaxed">
              {missingGroups.map((g) => `${g.Kelompok} (${g.Desa})`).join(' · ')}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="app-surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#f2f6f3] border-b border-[#d4e0d9] font-semibold text-[#1b362d]">
              <tr>
                <th className="px-3.5 py-3.5 whitespace-nowrap">KELOMPOK</th>
                <th className="px-3.5 py-3.5 whitespace-nowrap">DESA</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap">JUMLAH JAMA&apos;AH (TOTAL)</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-emerald-900">JUMLAH HADIR LAKI-LAKI</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-emerald-900">JUMLAH HADIR PEREMPUAN</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-amber-900">JUMLAH IJIN LAKI-LAKI</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-amber-900">JUMLAH IJIN PEREMPUAN</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-rose-900">JUMLAH TANPA KET. LAKI-LAKI</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-rose-900">JUMLAH TANPA KET. PEREMPUAN</th>
                <th className="px-3.5 py-3.5 whitespace-nowrap">KETERANGAN</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-emerald-900 bg-emerald-50/70">% HADIR</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-amber-900 bg-amber-50/60">% IJIN</th>
                <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-rose-900 bg-rose-50/60">% TANPA KET.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6ede9] text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-10 text-center text-sm text-[#5d736b]">
                    Tidak ada kelompok yang sesuai filter yang dipilih.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr
                    key={r.key}
                    className={`transition-colors hover:bg-[#edf5f0] ${
                      idx % 2 === 1 ? 'bg-[#fafcfb]' : 'bg-white'
                    }`}
                  >
                    <td className="px-3.5 py-3 font-semibold text-[#10231d] whitespace-nowrap">{r.kelompok}</td>
                    <td className="px-3.5 py-3 text-[#445a52] whitespace-nowrap">{r.desa}</td>
                    <td className="px-3.5 py-3 text-right font-bold text-[#10231d] font-mono tabular-nums">
                      {r.total}
                    </td>
                    <td className="px-3.5 py-3 text-right text-emerald-800 font-mono tabular-nums">{r.hadirL}</td>
                    <td className="px-3.5 py-3 text-right text-emerald-800 font-mono tabular-nums">{r.hadirP}</td>
                    <td className="px-3.5 py-3 text-right text-amber-800 font-mono tabular-nums">{r.ijinL}</td>
                    <td className="px-3.5 py-3 text-right text-amber-800 font-mono tabular-nums">{r.ijinP}</td>
                    <td className="px-3.5 py-3 text-right text-rose-800 font-mono tabular-nums">{r.tanpaL}</td>
                    <td className="px-3.5 py-3 text-right text-rose-800 font-mono tabular-nums">{r.tanpaP}</td>
                    <td className="px-3.5 py-3 text-xs text-[#445a52] max-w-xs">{r.keterangan || '-'}</td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-xs font-semibold text-emerald-800 bg-emerald-50/40 whitespace-nowrap">
                      <div className="flex flex-col items-end gap-1">
                        <span>{formatPercent(r.hadirTotal, r.total)}</span>
                        {r.total > 0 ? (
                          <div className="w-12 h-1 rounded-full bg-emerald-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-700"
                              style={{ width: `${r.hadirPct}%` }}
                            />
                          </div>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-xs font-semibold text-amber-800 bg-amber-50/35 whitespace-nowrap">
                      {formatPercent(r.ijinTotal, r.total)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-xs font-semibold text-rose-800 bg-rose-50/35 whitespace-nowrap">
                      {formatPercent(r.tanpaTotal, r.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 ? (
              <tfoot className="bg-[#eef4f0] border-t-2 border-[#c5d4cb] text-sm font-bold text-[#10231d]">
                <tr>
                  <td colSpan={2} className="px-3.5 py-3.5 whitespace-nowrap">
                    Total Keseluruhan
                  </td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums">{totals.total}</td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-emerald-900">{totals.hadirL}</td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-emerald-900">{totals.hadirP}</td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-amber-900">{totals.ijinL}</td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-amber-900">{totals.ijinP}</td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-rose-900">{totals.tanpaL}</td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-rose-900">{totals.tanpaP}</td>
                  <td className="px-3.5 py-3.5 text-xs font-medium text-[#445a52]">-</td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-xs text-emerald-900 bg-emerald-100/60 whitespace-nowrap">
                    {formatPercent(totals.hadir, totals.total)}
                  </td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-xs text-amber-900 bg-amber-100/50 whitespace-nowrap">
                    {formatPercent(totals.ijin, totals.total)}
                  </td>
                  <td className="px-3.5 py-3.5 text-right font-mono tabular-nums text-xs text-rose-900 bg-rose-100/50 whitespace-nowrap">
                    {formatPercent(totals.tanpa, totals.total)}
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </div>
    </div>
  );
}

interface RiwayatAdminViewProps {
  aktivitas: ActivityItem[];
  adminData: AdminDetailData;
  onRequestDeletePresensi: (id: string, label: string) => void;
  onRequestResetPresensi: (activityId: string, label: string) => void;
}

export function RiwayatAdminView({
  aktivitas,
  adminData,
  onRequestDeletePresensi,
  onRequestResetPresensi,
}: RiwayatAdminViewProps) {
  const [filterActivity, setFilterActivity] = useState('ALL');
  const [search, setSearch] = useState('');

  const activityTitleMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of aktivitas) map[a.Id] = a.NamaKegiatan;
    return map;
  }, [aktivitas]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return adminData.presensi.filter((p) => {
      if (filterActivity !== 'ALL' && p.ActivityId !== filterActivity) return false;
      if (!q) return true;
      return (
        p.Desa.toLowerCase().includes(q) ||
        p.Kelompok.toLowerCase().includes(q) ||
        (p.Keterangan || '').toLowerCase().includes(q)
      );
    });
  }, [adminData.presensi, filterActivity, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0b3b2e] tracking-wide">
            Panel Pengelolaan · Arsip Presensi
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#10231d] mt-1">
            Riwayat Detail Presensi
          </h1>
          <p className="text-sm text-[#445a52] mt-1">
            Daftar laporan lengkap per kelompok sesuai urutan kolom resmi.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onRequestResetPresensi(
              filterActivity,
              filterActivity === 'ALL'
                ? 'seluruh laporan presensi'
                : `seluruh presensi untuk "${activityTitleMap[filterActivity] || filterActivity}"`
            )
          }
          className="h-10 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap self-start md:self-auto transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Laporan</span>
        </button>
      </div>

      <div className="app-surface-card rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <label htmlFor="riwayat-search" className="block text-xs font-semibold text-[#1b362d]">
            Pencarian
          </label>
          <input
            id="riwayat-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kelompok, desa, atau keterangan..."
            className="w-full h-10 px-3.5 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="riwayat-act" className="block text-xs font-semibold text-[#1b362d]">
            Kegiatan
          </label>
          <select
            id="riwayat-act"
            value={filterActivity}
            onChange={(e) => setFilterActivity(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm font-medium focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/10 focus:border-[#0b3b2e]"
          >
            <option value="ALL">Semua Kegiatan</option>
            {aktivitas.map((a) => (
              <option key={a.Id} value={a.Id}>{a.NamaKegiatan}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="app-surface-card rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5d736b]">
            Belum ada catatan riwayat presensi yang sesuai filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#f2f6f3] border-b border-[#d4e0d9] font-semibold text-[#1b362d]">
                <tr>
                  <th className="px-3.5 py-3.5 whitespace-nowrap">KELOMPOK</th>
                  <th className="px-3.5 py-3.5 whitespace-nowrap">DESA</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap">JUMLAH JAMA&apos;AH (TOTAL)</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-emerald-900">JUMLAH HADIR LAKI-LAKI</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-emerald-900">JUMLAH HADIR PEREMPUAN</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-amber-900">JUMLAH IJIN LAKI-LAKI</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-amber-900">JUMLAH IJIN PEREMPUAN</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-rose-900">JUMLAH TANPA KET. LAKI-LAKI</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap text-rose-900">JUMLAH TANPA KET. PEREMPUAN</th>
                  <th className="px-3.5 py-3.5 whitespace-nowrap">KETERANGAN</th>
                  <th className="px-3.5 py-3.5 whitespace-nowrap">KEGIATAN</th>
                  <th className="px-3.5 py-3.5 whitespace-nowrap">WAKTU</th>
                  <th className="px-3.5 py-3.5 text-right whitespace-nowrap">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6ede9] text-sm">
                {filtered.map((item, idx) => {
                  const total =
                    Number(item.HadirPutra || 0) +
                    Number(item.HadirPutri || 0) +
                    Number(item.IzinPutra || 0) +
                    Number(item.IzinPutri || 0) +
                    Number(item.AlfaPutra || 0) +
                    Number(item.AlfaPutri || 0);

                  return (
                    <tr
                      key={item.Id}
                      className={`hover:bg-[#edf5f0] align-top transition-colors ${
                        idx % 2 === 1 ? 'bg-[#fafcfb]' : 'bg-white'
                      }`}
                    >
                      <td className="px-3.5 py-3 font-semibold text-[#10231d] whitespace-nowrap">{item.Kelompok}</td>
                      <td className="px-3.5 py-3 text-[#445a52] whitespace-nowrap">{item.Desa}</td>
                      <td className="px-3.5 py-3 text-right font-bold text-[#10231d] font-mono tabular-nums">
                        {total}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono tabular-nums text-emerald-800">
                        {item.HadirPutra}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono tabular-nums text-emerald-800">
                        {item.HadirPutri}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono tabular-nums text-amber-800">
                        {item.IzinPutra}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono tabular-nums text-amber-800">
                        {item.IzinPutri}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono tabular-nums text-rose-800">
                        {item.AlfaPutra}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono tabular-nums text-rose-800">
                        {item.AlfaPutri}
                      </td>
                      <td className="px-3.5 py-3 text-xs text-[#445a52] max-w-xs">
                        {item.Keterangan || '-'}
                      </td>
                      <td className="px-3.5 py-3 text-xs text-[#1b362d] font-medium whitespace-nowrap">
                        {activityTitleMap[item.ActivityId] || item.ActivityId}
                      </td>
                      <td className="px-3.5 py-3 text-xs text-[#5d736b] font-mono tabular-nums whitespace-nowrap">
                        {item.Timestamp || '-'}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onRequestDeletePresensi(item.Id, `${item.Kelompok} (${item.Desa})`)}
                          aria-label={`Hapus presensi ${item.Kelompok}`}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#5d736b] hover:text-rose-700 hover:bg-rose-50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
