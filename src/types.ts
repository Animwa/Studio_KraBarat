export interface WilayahItem {
  Desa: string;
  Kelompok: string;
}

export interface ActivityItem {
  Id: string;
  NamaKegiatan: string;
  Tanggal: string;
  Materi: string;
  Penyampai: string;
}

export interface RekapSesiItem {
  key: string;
  namaKegiatan: string;
  tanggal: string;
  totalDisapa: number;
  perDesaCount: Record<string, number>;
  perDesaKelompok?: Record<string, string[]>;
}

export interface RingkasanOperasional {
  totalAktivitas: number;
  totalWilayah: number;
  totalLaporanMasuk: number;
  totalHadir: number;
  totalIzin: number;
  totalAlfa: number;
}

export interface OperationalData {
  wilayah: WilayahItem[];
  aktivitas: ActivityItem[];
  penyapaanFreq: Record<string, number>;
  rekapSesi: RekapSesiItem[];
  presensiAnonKeys: string[];
  ringkasan: RingkasanOperasional;
}

export interface PresensiRecord {
  Id: string;
  ActivityId: string;
  Kelompok: string;
  Desa: string;
  JumlahJamaahTotal: number;
  HadirPutra: number;
  HadirPutri: number;
  IzinPutra: number;
  IzinPutri: number;
  AlfaPutra: number;
  AlfaPutri: number;
  Keterangan: string;
  Timestamp: string;
}

export interface PenyapaanRecord {
  Id: string;
  Tanggal: string;
  NamaKegiatan: string;
  Desa: string;
  Kelompok: string;
  Status: string;
}

export interface AdminDetailData {
  presensi: PresensiRecord[];
  penyapaan: PenyapaanRecord[];
  diagnostics?: {
    mode: string;
    hasAccessCreds: boolean;
    hasAdminCreds: boolean;
    timezone: string;
    checkedAt: string;
  };
}

export type SessionRole = 'viewer' | 'admin';

export interface ApiResponse<T = Record<string, unknown>> {
  status: string;
  code?: string;
  valid?: boolean;
  role?: SessionRole;
  message?: string;
  remainingAttempts?: number;
  retryAfter?: number;
  accessToken?: string;
  adminToken?: string;
  configured?: boolean;
  accessLocked?: boolean;
  accessRetryAfter?: number;
  id?: string;
  updated?: boolean;
  mode?: string;
  data?: T;
  [key: string]: unknown;
}

export type TabId = 'beranda' | 'penyapaan' | 'rekap' | 'evaluasi' | 'riwayat';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'error';
}
