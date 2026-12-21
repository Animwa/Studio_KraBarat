import { useMemo, useState } from 'react';
import { Trash2, RotateCcw } from 'lucide-react';
import type { ActivityItem, AdminDetailData, WilayahItem } from '../types';
import { formatShortDateIndo, makeUniqueKey } from '../lib/format';

interface EvaluasiViewProps {
  wilayah: WilayahItem[];
  aktivitas: ActivityItem[];
  adminData: AdminDetailData;
}

export function EvaluasiView({ wilayah, aktivitas, adminData }: EvaluasiViewProps) {
  const [filterDesa, setFilterDesa] = useState('ALL');
  const [filterActivity, setFilterActivity] = useState('ALL');

  const desaList = useMemo(() => [...new Set(wilayah.map((w) => w.Desa))], [wilayah]);

  const filteredPresensi = useMemo(() => {
    if (filterActivity === 'ALL') return adminData.presensi;
    return adminData.presensi.filter((p) => p.ActivityId === filterActivity);
  }, [adminData.presensi, filterActivity]);

  const missingGroups = useMemo(() => {
    if (filterActivity === 'ALL') return [];
    const filled = new Set(filteredPresensi.map((p) => `${p.Desa}||${p.Kelompok}`));
    return wilayah.filter(
      (w) => (filterDesa === 'ALL' || w.Desa === filterDesa) && !filled.has(`${w.Desa}||${w.Kelompok}`)
    );
  }, [filterActivity, filterDesa, filteredPresensi, wilayah]);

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

    const displayed = filterDesa === 'ALL' ? wilayah : wilayah.filter((w) => w.Desa === filterDesa);
    return displayed.map((w) => {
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
      const total = p.hadirL + p.hadirP + p.ijinL + p.ijinP + p.tanpaL + p.tanpaP;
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
        keterangan: p.ket.join('; '),
      };
    });
  }, [filterDesa, filteredPresensi, wilayah]);

  const totals = useMemo(() => {
    let hadir = 0;
    let ijin = 0;
    let tanpa = 0;
    for (const r of rows) {
      hadir += r.hadirL + r.hadirP;
      ijin += r.ijinL + r.ijinP;
      tanpa += r.tanpaL + r.tanpaP;
    }
    return { hadir, ijin, tanpa, total: hadir + ijin + tanpa };
  }, [rows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Evaluasi Kehadiran Kelompok</h2>
          <p className="text-sm text-slate-500 mt-1">
            Rekapitulasi jumlah jama&apos;ah, hadir, ijin, tanpa keterangan, dan catatan per kelompok.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="eval-desa" className="block text-xs font-medium text-slate-600">
              Desa
            </label>
            <select
              id="eval-desa"
              value={filterDesa}
              onChange={(e) => setFilterDesa(e.target.value)}
              className="w-full sm:w-44 h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-emerald-700"
            >
              <option value="ALL">Semua Desa</option>
              {desaList.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="eval-act" className="block text-xs font-medium text-slate-600">
              Kegiatan
            </label>
            <select
              id="eval-act"
              value={filterActivity}
              onChange={(e) => setFilterActivity(e.target.value)}
              className="w-full sm:w-56 h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-emerald-700"
            >
              <option value="ALL">Semua Kegiatan</option>
              {aktivitas.map((a) => (
                <option key={a.Id} value={a.Id}>
                  {a.NamaKegiatan} ({formatShortDateIndo(a.Tanggal)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Jumlah Jama&apos;ah (Total)</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{totals.total}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Hadir</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">{totals.hadir}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Ijin</p>
          <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">{totals.ijin}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Tanpa Ket.</p>
          <p className="mt-1 text-2xl font-semibold text-rose-700 tabular-nums">{totals.tanpa}</p>
        </div>
      </div>

      {filterActivity !== 'ALL' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">
            {missingGroups.length > 0
              ? `Kelompok Belum Melaporkan Presensi (${missingGroups.length})`
              : 'Seluruh kelompok pada filter ini sudah melaporkan presensi.'}
          </h3>
          {missingGroups.length > 0 ? (
            <p className="text-xs text-slate-600 leading-relaxed">
              {missingGroups.map((g) => `${g.Kelompok} (${g.Desa})`).join(' · ')}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
              <tr>
                <th className="px-3.5 py-3 whitespace-nowrap">KELOMPOK</th>
                <th className="px-3.5 py-3 whitespace-nowrap">DESA</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH JAMA&apos;AH (TOTAL)</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH HADIR LAKI-LAKI</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH HADIR PEREMPUAN</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH IJIN LAKI-LAKI</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH IJIN PEREMPUAN</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH TANPA KET. LAKI-LAKI</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH TANPA KET. PEREMPUAN</th>
                <th className="px-3.5 py-3 whitespace-nowrap">KETERANGAN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.map((r) => (
                <tr key={r.key} className="hover:bg-slate-50/70">
                  <td className="px-3.5 py-2.5 font-medium text-slate-900 whitespace-nowrap">{r.kelompok}</td>
                  <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap">{r.desa}</td>
                  <td className="px-3.5 py-2.5 text-right font-semibold text-slate-900 font-mono tabular-nums">
                    {r.total}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-emerald-800 font-mono tabular-nums">{r.hadirL}</td>
                  <td className="px-3.5 py-2.5 text-right text-emerald-800 font-mono tabular-nums">{r.hadirP}</td>
                  <td className="px-3.5 py-2.5 text-right text-amber-800 font-mono tabular-nums">{r.ijinL}</td>
                  <td className="px-3.5 py-2.5 text-right text-amber-800 font-mono tabular-nums">{r.ijinP}</td>
                  <td className="px-3.5 py-2.5 text-right text-rose-800 font-mono tabular-nums">{r.tanpaL}</td>
                  <td className="px-3.5 py-2.5 text-right text-rose-800 font-mono tabular-nums">{r.tanpaP}</td>
                  <td className="px-3.5 py-2.5 text-xs text-slate-600 max-w-xs">{r.keterangan || '-'}</td>
                </tr>
              ))}
            </tbody>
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
          <h2 className="text-xl font-semibold text-slate-900">Riwayat Detail Presensi</h2>
          <p className="text-sm text-slate-500 mt-1">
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
          className="h-10 px-4 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap self-start md:self-auto"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Laporan</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari kelompok, desa, atau keterangan..."
          className="h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-emerald-700"
        />
        <select
          value={filterActivity}
          onChange={(e) => setFilterActivity(e.target.value)}
          className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-emerald-700"
        >
          <option value="ALL">Semua Kegiatan</option>
          {aktivitas.map((a) => (
            <option key={a.Id} value={a.Id}>{a.NamaKegiatan}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada catatan riwayat presensi yang sesuai filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
                <tr>
                  <th className="px-3.5 py-3 whitespace-nowrap">KELOMPOK</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">DESA</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH JAMA&apos;AH (TOTAL)</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH HADIR LAKI-LAKI</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH HADIR PEREMPUAN</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH IJIN LAKI-LAKI</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH IJIN PEREMPUAN</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH TANPA KET. LAKI-LAKI</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">JUMLAH TANPA KET. PEREMPUAN</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">KETERANGAN</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">KEGIATAN</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">WAKTU</th>
                  <th className="px-3.5 py-3 text-right whitespace-nowrap">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const total =
                    Number(item.HadirPutra || 0) +
                    Number(item.HadirPutri || 0) +
                    Number(item.IzinPutra || 0) +
                    Number(item.IzinPutri || 0) +
                    Number(item.AlfaPutra || 0) +
                    Number(item.AlfaPutri || 0);

                  return (
                    <tr key={item.Id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-3.5 py-3 font-medium text-slate-900 whitespace-nowrap">{item.Kelompok}</td>
                      <td className="px-3.5 py-3 text-slate-700 whitespace-nowrap">{item.Desa}</td>
                      <td className="px-3.5 py-3 text-right font-semibold text-slate-900 font-mono tabular-nums">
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
                      <td className="px-3.5 py-3 text-xs text-slate-600 max-w-xs">
                        {item.Keterangan || '-'}
                      </td>
                      <td className="px-3.5 py-3 text-xs text-slate-700 whitespace-nowrap">
                        {activityTitleMap[item.ActivityId] || item.ActivityId}
                      </td>
                      <td className="px-3.5 py-3 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                        {item.Timestamp || '-'}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onRequestDeletePresensi(item.Id, `${item.Kelompok} (${item.Desa})`)}
                          aria-label={`Hapus presensi ${item.Kelompok}`}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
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
