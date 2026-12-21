import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// ==========================================================
// KONSTANTA KEAMANAN & SKEMA OS STUDIO KARANGANYAR BARAT
// ==========================================================
const TIMEZONE = 'Asia/Jakarta';
const ACCESS_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 jam sliding TTL
const ADMIN_TOKEN_TTL_MS = 60 * 60 * 1000;      // 1 jam sliding TTL
const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 15 * 60 * 1000;              // 15 menit
const MAX_COUNT = 200;

const MASTER_WILAYAH_SEED: Array<{ Desa: string; Kelompok: string }> = [
  ['Banjarharjo', 'Mojotelu Timur'], ['Banjarharjo', 'Mojotelu Barat'], ['Banjarharjo', 'Babatok Selatan'],
  ['Banjarharjo', 'Babatok Utara'], ['Banjarharjo', 'Manggal Barat'], ['Banjarharjo', 'Manggal Utara'],
  ['Banjarharjo', 'Manggal Timur'], ['Banjarharjo', 'Mirukun'], ['Banjarharjo', 'Karangmanis'],
  ['Banjarharjo', 'Sumberan'], ['Banjarharjo', 'Jatiarum'],
  ['Kaling', 'Sarirejo'], ['Kaling', 'Alastuwo'], ['Kaling', 'Ngemplak'], ['Kaling', 'Kaling'],
  ['Kaling', 'Kauman'], ['Kaling', 'Celengan'], ['Kaling', 'Gulunan'], ['Kaling', 'Pandeyan'],
  ['Kaling', 'Suruh 1'], ['Kaling', 'Suruh 2'], ['Kaling', 'Kalijirak'],
  ['Karangmojo', 'Karangmojo Timur'], ['Karangmojo', 'Karangmojo Barat'], ['Karangmojo', 'Karangmojo Utara'],
  ['Karangmojo', 'Jongkang'], ['Karangmojo', 'Ngamban Timur'], ['Karangmojo', 'Ngamban Barat'],
  ['Karangmojo', 'Sawahan'], ['Karangmojo', 'Tegalarum'], ['Karangmojo', 'Kodokan'],
  ['Karangmojo', 'Kranggan'], ['Karangmojo', 'Jetis'], ['Karangmojo', 'Dawan'],
  ['Jaten', 'Celep'], ['Jaten', 'Bulu Utara'], ['Jaten', 'Bulu Selatan 1'], ['Jaten', 'Bulu Selatan 2'],
  ['Jaten', 'Jatimalang'], ['Jaten', 'Sapen'], ['Jaten', 'Ngiri Barat'], ['Jaten', 'Ngiri Timur'],
  ['Jaten', 'Ngiri Utara'], ['Jaten', 'Karangsono'], ['Jaten', 'Jumok 1'], ['Jaten', 'Jumok 2'],
].map(([Desa, Kelompok]) => ({ Desa, Kelompok }));

interface ActivityRow {
  Id: string;
  NamaKegiatan: string;
  Tanggal: string;
  Materi: string;
  Penyampai: string;
}

interface PenyapaanRow {
  Id: string;
  Tanggal: string;
  NamaKegiatan: string;
  Desa: string;
  Kelompok: string;
  Status: 'Sapa';
}

interface PresensiRow {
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

interface CredPair {
  salt: string;
  hash: string;
}

interface SessionEntry {
  expiresAt: number;
}

interface LockState {
  count: number;
  lockedUntil: number;
}

// ==========================================================
// HELPER VALIDASI URL GAS (ANTI-SSRF & STRICT FORMAT)
// ==========================================================
function validateGasWebAppUrl(rawUrl: string | undefined): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.hostname !== 'script.google.com') return null;
  if (!parsed.pathname.endsWith('/exec')) return null;
  if (parsed.search || parsed.hash) return null;
  return parsed.toString();
}

const CONFIGURED_GAS_URL = validateGasWebAppUrl(process.env.GAS_WEBAPP_URL);

// ==========================================================
// HELPER KRIPTOGRAFI: SHA-256 + SALT + CONSTANT-TIME
// ==========================================================
function hashWithSalt(value: string, salt: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${value}`, 'utf8')
    .digest('base64');
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function createToken(): string {
  return `${crypto.randomUUID()}-${crypto.randomBytes(16).toString('hex')}`;
}

function readEnvCreds(saltVar: string, hashVar: string, rawPinVar: string): CredPair | null {
  const envSalt = String(process.env[saltVar] || '').trim();
  const envHash = String(process.env[hashVar] || '').trim();
  if (envSalt && envHash) {
    return { salt: envSalt, hash: envHash };
  }
  const rawPin = String(process.env[rawPinVar] || '').trim();
  if (rawPin && rawPin.length >= 4) {
    const salt = crypto.randomUUID();
    return { salt, hash: hashWithSalt(rawPin, salt) };
  }
  return null;
}

// ==========================================================
// SANITASI & NORMALISASI DATA (ANTI-FORMULA & ANTI-1899)
// ==========================================================
function stripLeadingPunctuation(value: string): string {
  return value.replace(/^[\s:;,\-–—]+/, '').trim();
}

function sanitizeText(val: unknown, maxLen: number, stripPrefix = false): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return '';
  let s = String(val).trim();
  if (stripPrefix) s = stripLeadingPunctuation(s);
  if (s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

function sanitizeForSheetExport(val: string): string {
  if (/^[=+\-@\t\r]/.test(val)) return `'${val}`;
  return val;
}

function sanitizeNonNegInt(val: unknown): number {
  const num = Math.floor(Number(val));
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(num, MAX_COUNT);
}

function formatDateJakarta(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function formatTimestampJakarta(date: Date = new Date()): string {
  const d = formatDateJakarta(date);
  const t = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${d} ${t}`;
}

function normalizeDateIso(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return formatDateJakarta(val);
  }
  const s = String(val).trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return match ? match[1] : '';
}

function normalizeTimeClean(val: unknown): string {
  if (!val) return '';
  const s = String(val).trim();
  const match = /(\d{1,2}):(\d{2})/.exec(s);
  if (!match) return '';
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ==========================================================
// ASYNC MUTEX (MIRROR LOCKSERVICE + FINALLY)
// ==========================================================
let mutexTail: Promise<void> = Promise.resolve();
async function withLock<T>(fn: () => Promise<T> | T): Promise<T> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = mutexTail;
  mutexTail = prev.then(() => gate);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

// ==========================================================
// IN-MEMORY STORE (MODE MANDIRI SAAT GAS_WEBAPP_URL KOSONG)
// ==========================================================
const envAccessCreds = readEnvCreds('OS_ACCESS_SALT', 'OS_ACCESS_HASH', 'OS_ACCESS_PIN');
const envAdminCreds = readEnvCreds('OS_ADMIN_SALT', 'OS_ADMIN_HASH', 'OS_ADMIN_PIN');

function getAccessCreds(): CredPair | null {
  return envAccessCreds;
}

function getAdminCreds(): CredPair | null {
  return envAdminCreds;
}

function hasAnyConfiguredCred(): boolean {
  return Boolean(getAccessCreds() || getAdminCreds());
}

const accessSessions = new Map<string, SessionEntry>();
const adminSessions = new Map<string, SessionEntry>();
let accessLock: LockState = { count: 0, lockedUntil: 0 };
let adminLock: LockState = { count: 0, lockedUntil: 0 };

const store = {
  wilayah: MASTER_WILAYAH_SEED,
  aktivitas: [
    {
      Id: 'ACT_DEMO_1',
      NamaKegiatan: 'Pengajian Rutin Bulanan',
      Tanggal: formatDateJakarta(),
      Materi: 'Evaluasi Program & Koordinasi Wilayah',
      Penyampai: 'Tim Pembina Karanganyar Barat',
    },
  ] as ActivityRow[],
  penyapaan: [] as PenyapaanRow[],
  presensi: [] as PresensiRow[],
};

function checkLockout(state: LockState): { locked: boolean; remainingSec: number } {
  const now = Date.now();
  if (state.lockedUntil > now) {
    return { locked: true, remainingSec: Math.ceil((state.lockedUntil - now) / 1000) };
  }
  if (state.lockedUntil !== 0 && state.lockedUntil <= now) {
    state.count = 0;
    state.lockedUntil = 0;
  }
  return { locked: false, remainingSec: 0 };
}

function recordFailure(state: LockState): { locked: boolean; remainingAttempts: number; remainingSec: number } {
  state.count += 1;
  if (state.count >= MAX_ATTEMPTS) {
    state.lockedUntil = Date.now() + LOCKOUT_MS;
    return { locked: true, remainingAttempts: 0, remainingSec: Math.ceil(LOCKOUT_MS / 1000) };
  }
  return { locked: false, remainingAttempts: MAX_ATTEMPTS - state.count, remainingSec: 0 };
}

function validateAndRefresh(map: Map<string, SessionEntry>, token: unknown, ttlMs: number): boolean {
  const clean = typeof token === 'string' ? token.trim() : '';
  if (!clean) return false;
  const entry = map.get(clean);
  if (!entry) return false;
  const now = Date.now();
  if (entry.expiresAt <= now) {
    map.delete(clean);
    return false;
  }
  entry.expiresAt = now + ttlMs;
  return true;
}

function isValidWilayah(desa: string, kelompok: string): boolean {
  const d = desa.trim().toLowerCase();
  const k = kelompok.trim().toLowerCase();
  return store.wilayah.some((w) => w.Desa.toLowerCase() === d && w.Kelompok.toLowerCase() === k);
}

function isValidActivity(id: string): boolean {
  return store.aktivitas.some((a) => a.Id === id);
}

function extractBearerToken(req: Request, headerName: string): string {
  const raw = req.header(headerName) || '';
  if (headerName.toLowerCase() === 'authorization' && raw.toLowerCase().startsWith('bearer ')) {
    return raw.slice(7).trim();
  }
  return raw.trim();
}

function buildPublicOperationalData() {
  const penyapaanFreq: Record<string, number> = {};
  const sessionMap: Record<
    string,
    {
      key: string;
      namaKegiatan: string;
      tanggal: string;
      totalDisapa: number;
      perDesaCount: Record<string, number>;
      perDesaKelompok: Record<string, string[]>;
    }
  > = {};

  for (const p of store.penyapaan) {
    if (p.Status !== 'Sapa') continue;
    const wk = `${p.Desa}||${p.Kelompok}`;
    penyapaanFreq[wk] = (penyapaanFreq[wk] || 0) + 1;

    const sk = `${p.NamaKegiatan}|||${p.Tanggal}`;
    if (!sessionMap[sk]) {
      sessionMap[sk] = {
        key: sk,
        namaKegiatan: p.NamaKegiatan,
        tanggal: p.Tanggal,
        totalDisapa: 0,
        perDesaCount: {},
        perDesaKelompok: {},
      };
    }
    sessionMap[sk].totalDisapa += 1;
    sessionMap[sk].perDesaCount[p.Desa] = (sessionMap[sk].perDesaCount[p.Desa] || 0) + 1;
    if (!sessionMap[sk].perDesaKelompok[p.Desa]) {
      sessionMap[sk].perDesaKelompok[p.Desa] = [];
    }
    if (!sessionMap[sk].perDesaKelompok[p.Desa].includes(p.Kelompok)) {
      sessionMap[sk].perDesaKelompok[p.Desa].push(p.Kelompok);
    }
  }
  for (const sess of Object.values(sessionMap)) {
    for (const desa of Object.keys(sess.perDesaKelompok)) {
      sess.perDesaKelompok[desa].sort((a, b) => a.localeCompare(b));
    }
  }

  // Privasi: hanya kirim kunci anonim activityId||desa||kelompok (tanpa jumlah/keterangan/waktu)
  const presensiAnonKeys = store.presensi.map((pr) => `${pr.ActivityId}||${pr.Desa}||${pr.Kelompok}`);

  let totalHadir = 0;
  let totalIzin = 0;
  let totalAlfa = 0;
  for (const pr of store.presensi) {
    totalHadir += pr.HadirPutra + pr.HadirPutri;
    totalIzin += pr.IzinPutra + pr.IzinPutri;
    totalAlfa += pr.AlfaPutra + pr.AlfaPutri;
  }

  return {
    status: 'success',
    wilayah: store.wilayah,
    aktivitas: [...store.aktivitas].sort((a, b) => b.Tanggal.localeCompare(a.Tanggal)),
    penyapaanFreq,
    rekapSesi: Object.values(sessionMap).sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    presensiAnonKeys,
    ringkasan: {
      totalAktivitas: store.aktivitas.length,
      totalWilayah: store.wilayah.length,
      totalLaporanMasuk: store.presensi.length,
      totalHadir,
      totalIzin,
      totalAlfa,
    },
  };
}

function buildAdminDetailData() {
  return {
    status: 'success',
    presensi: [...store.presensi].sort((a, b) => b.Timestamp.localeCompare(a.Timestamp)),
    penyapaan: [...store.penyapaan].sort((a, b) => b.Tanggal.localeCompare(a.Tanggal)),
    diagnostics: {
      mode: CONFIGURED_GAS_URL ? 'gas-proxy' : 'local-secure-store',
      hasAccessCreds: Boolean(getAccessCreds()),
      hasAdminCreds: Boolean(getAdminCreds()),
      accessLocked: checkLockout(accessLock).locked,
      adminLocked: checkLockout(adminLock).locked,
      timezone: TIMEZONE,
      checkedAt: formatTimestampJakarta(),
    },
  };
}

async function handleLocalEngine(action: string, data: Record<string, unknown>, accessTok: string, adminTok: string) {
  // Status minimal (tidak mengembalikan data atau rahasia apa pun)
  if (action === 'checkStatus') {
    const lockInfo = checkLockout(accessLock);
    return {
      status: 'ok',
      mode: 'local',
      configured: hasAnyConfiguredCred(),
      accessLocked: lockInfo.locked,
      accessRetryAfter: lockInfo.remainingSec,
    };
  }

  // 1. Verifikasi PIN Tunggal di Layar Utama:
  //    - Cocok PIN Admin  -> role: 'admin' (terbitkan accessToken + adminToken)
  //    - Cocok PIN Akses  -> role: 'viewer' (terbitkan accessToken saja)
  if (action === 'verifyAccess') {
    if (!hasAnyConfiguredCred()) {
      return {
        status: 'error',
        valid: false,
        code: 'NOT_CONFIGURED',
        message: 'PIN belum dikonfigurasi di server. Atur OS_ACCESS_PIN / OS_ADMIN_PIN (atau hash SHA-256 + salt) pada environment variable.',
      };
    }
    const lockInfo = checkLockout(accessLock);
    if (lockInfo.locked) {
      return {
        status: 'error',
        valid: false,
        code: 'LOCKED_OUT',
        retryAfter: lockInfo.remainingSec,
        remainingAttempts: 0,
        message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(lockInfo.remainingSec / 60)} menit.`,
      };
    }
    const pin = sanitizeText(data.pin, 64);
    const adminCreds = getAdminCreds();
    const accessCreds = getAccessCreds();

    // Evaluasi kedua kredensial secara constant-time tanpa short-circuit
    const matchesAdmin = Boolean(
      adminCreds && pin && constantTimeEquals(hashWithSalt(pin, adminCreds.salt), adminCreds.hash)
    );
    const matchesAccess = Boolean(
      accessCreds && pin && constantTimeEquals(hashWithSalt(pin, accessCreds.salt), accessCreds.hash)
    );

    if (matchesAdmin) {
      accessLock = { count: 0, lockedUntil: 0 };
      adminLock = { count: 0, lockedUntil: 0 };
      const newAccessTok = createToken();
      const newAdminTok = createToken();
      accessSessions.set(newAccessTok, { expiresAt: Date.now() + ACCESS_TOKEN_TTL_MS });
      adminSessions.set(newAdminTok, { expiresAt: Date.now() + ADMIN_TOKEN_TTL_MS });
      return {
        status: 'success',
        valid: true,
        role: 'admin',
        accessToken: newAccessTok,
        adminToken: newAdminTok,
        expiresIn: Math.floor(ACCESS_TOKEN_TTL_MS / 1000),
      };
    }

    if (matchesAccess) {
      accessLock = { count: 0, lockedUntil: 0 };
      const newAccessTok = createToken();
      accessSessions.set(newAccessTok, { expiresAt: Date.now() + ACCESS_TOKEN_TTL_MS });
      return {
        status: 'success',
        valid: true,
        role: 'viewer',
        accessToken: newAccessTok,
        expiresIn: Math.floor(ACCESS_TOKEN_TTL_MS / 1000),
      };
    }

    const fail = recordFailure(accessLock);
    return {
      status: 'error',
      valid: false,
      remainingAttempts: fail.remainingAttempts,
      retryAfter: fail.remainingSec,
      message: fail.locked
        ? `PIN salah ${MAX_ATTEMPTS} kali. Akses diblokir sementara selama 15 menit.`
        : `PIN tidak valid. Sisa percobaan: ${fail.remainingAttempts}.`,
    };
  }

  if (action === 'logoutAccess') {
    if (accessTok) accessSessions.delete(accessTok);
    if (adminTok) adminSessions.delete(adminTok);
    return { status: 'success' };
  }

  // 2. Wajib lolos PIN Akses untuk seluruh endpoint berikutnya
  if (!validateAndRefresh(accessSessions, accessTok, ACCESS_TOKEN_TTL_MS)) {
    return {
      status: 'error',
      code: 'ACCESS_REQUIRED',
      message: 'Akses ditolak. Silakan masukkan PIN terlebih dahulu.',
    };
  }

  // 3. Verifikasi PIN Admin tersembunyi (klik logo 5x / Ctrl+M setelah masuk viewer)
  if (action === 'verifyAdmin') {
    const lockInfo = checkLockout(adminLock);
    if (lockInfo.locked) {
      return {
        status: 'error',
        valid: false,
        code: 'LOCKED_OUT',
        retryAfter: lockInfo.remainingSec,
        remainingAttempts: 0,
        message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(lockInfo.remainingSec / 60)} menit.`,
      };
    }
    const password = sanitizeText(data.password, 64);
    const creds = getAdminCreds();
    if (!creds || !password || !constantTimeEquals(hashWithSalt(password, creds.salt), creds.hash)) {
      const fail = recordFailure(adminLock);
      return {
        status: 'error',
        valid: false,
        remainingAttempts: fail.remainingAttempts,
        retryAfter: fail.remainingSec,
        message: fail.locked
          ? `Kredensial salah ${MAX_ATTEMPTS} kali. Diblokir sementara selama 15 menit.`
          : `PIN Admin salah. Sisa percobaan: ${fail.remainingAttempts}.`,
      };
    }
    adminLock = { count: 0, lockedUntil: 0 };
    const token = createToken();
    adminSessions.set(token, { expiresAt: Date.now() + ADMIN_TOKEN_TTL_MS });
    return {
      status: 'success',
      valid: true,
      role: 'admin',
      adminToken: token,
      expiresIn: Math.floor(ADMIN_TOKEN_TTL_MS / 1000),
    };
  }

  if (action === 'logoutAdmin') {
    if (adminTok) adminSessions.delete(adminTok);
    return { status: 'success' };
  }

  // 4. Endpoint operasional (aman untuk viewer & admin)
  if (action === 'getAllData') {
    return buildPublicOperationalData();
  }

  if (action === 'savePresensi') {
    return withLock(() => {
      const activityId = sanitizeText(data.activityId, 80);
      const desa = sanitizeText(data.desa, 80);
      const kelompok = sanitizeText(data.kelompok, 80);
      if (!activityId || !desa || !kelompok) {
        return { status: 'error', message: 'Data kegiatan, kelompok, atau desa belum lengkap.' };
      }
      if (!isValidActivity(activityId) || !isValidWilayah(desa, kelompok)) {
        return { status: 'error', message: 'Kegiatan atau wilayah tidak terdaftar.' };
      }

      const hadirPutra = sanitizeNonNegInt(data.hadirPutra);
      const hadirPutri = sanitizeNonNegInt(data.hadirPutri);
      const izinPutra = sanitizeNonNegInt(data.izinPutra);
      const izinPutri = sanitizeNonNegInt(data.izinPutri);
      const alfaPutra = sanitizeNonNegInt(data.alfaPutra);
      const alfaPutri = sanitizeNonNegInt(data.alfaPutri);
      const jumlahJamaahTotal =
        hadirPutra + hadirPutri + izinPutra + izinPutri + alfaPutra + alfaPutri;
      const keterangan = sanitizeForSheetExport(sanitizeText(data.keterangan, 400));

      const nowTs = formatTimestampJakarta();
      const idx = store.presensi.findIndex(
        (p) => p.ActivityId === activityId && p.Desa === desa && p.Kelompok === kelompok
      );
      if (idx > -1) {
        store.presensi[idx] = {
          ...store.presensi[idx],
          Kelompok: kelompok,
          Desa: desa,
          JumlahJamaahTotal: jumlahJamaahTotal,
          HadirPutra: hadirPutra,
          HadirPutri: hadirPutri,
          IzinPutra: izinPutra,
          IzinPutri: izinPutri,
          AlfaPutra: alfaPutra,
          AlfaPutri: alfaPutri,
          Keterangan: keterangan,
          Timestamp: nowTs,
        };
        return { status: 'success', id: store.presensi[idx].Id, updated: true };
      }
      const id = `PRS_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      store.presensi.push({
        Id: id,
        ActivityId: activityId,
        Kelompok: kelompok,
        Desa: desa,
        JumlahJamaahTotal: jumlahJamaahTotal,
        HadirPutra: hadirPutra,
        HadirPutri: hadirPutri,
        IzinPutra: izinPutra,
        IzinPutri: izinPutri,
        AlfaPutra: alfaPutra,
        AlfaPutri: alfaPutri,
        Keterangan: keterangan,
        Timestamp: nowTs,
      });
      return { status: 'success', id, updated: false };
    });
  }

  // 5. Endpoint khusus Admin (wajib accessToken + adminToken valid)
  const adminActions = new Set([
    'getRiwayatAdmin',
    'saveActivity',
    'deleteActivity',
    'savePenyapaan',
    'deletePresensi',
    'resetPresensiData',
  ]);

  if (adminActions.has(action)) {
    if (!validateAndRefresh(adminSessions, adminTok, ADMIN_TOKEN_TTL_MS)) {
      return {
        status: 'error',
        code: 'UNAUTHORIZED',
        message: 'Sesi admin tidak valid atau sudah kedaluwarsa.',
      };
    }

    if (action === 'getRiwayatAdmin') {
      return buildAdminDetailData();
    }

    return withLock(() => {
      if (action === 'saveActivity') {
        const namaKegiatan = sanitizeText(data.namaKegiatan, 160, true);
        const tanggal = normalizeDateIso(data.tanggal);
        const materi = sanitizeText(data.materi, 300, true);
        const penyampai = sanitizeText(data.penyampai, 120, true);
        if (!namaKegiatan || !tanggal) {
          return { status: 'error', message: 'Nama kegiatan dan tanggal wajib diisi.' };
        }
        const id = `ACT_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        store.aktivitas.push({
          Id: id,
          NamaKegiatan: namaKegiatan,
          Tanggal: tanggal,
          Materi: materi,
          Penyampai: penyampai,
        });
        return { status: 'success', id };
      }

      if (action === 'deleteActivity') {
        const id = sanitizeText(data.id, 80);
        const before = store.aktivitas.length;
        store.aktivitas = store.aktivitas.filter((a) => a.Id !== id);
        if (store.aktivitas.length === before) {
          return { status: 'error', message: 'Kegiatan tidak ditemukan.' };
        }
        store.presensi = store.presensi.filter((p) => p.ActivityId !== id);
        return { status: 'success' };
      }

      if (action === 'savePenyapaan') {
        const namaKegiatan = sanitizeText(data.namaKegiatan, 160, true);
        const tanggal = normalizeDateIso(data.tanggal);
        const rawItems = Array.isArray(data.items) ? data.items : [];
        if (!namaKegiatan || !tanggal) {
          return { status: 'error', message: 'Nama kegiatan dan tanggal wajib diisi.' };
        }

        const actKey = namaKegiatan.toLowerCase();
        const keep = store.penyapaan.filter(
          (row) => !(row.NamaKegiatan.toLowerCase() === actKey && row.Tanggal === tanggal)
        );
        const seen = new Set<string>();
        const now = Date.now();
        rawItems.forEach((item, idx) => {
          if (!item || typeof item !== 'object') return;
          const obj = item as Record<string, unknown>;
          const desa = sanitizeText(obj.desa, 80);
          const kelompok = sanitizeText(obj.kelompok, 80);
          const status = sanitizeText(obj.status, 20);
          if (status !== 'Sapa' || !desa || !kelompok || !isValidWilayah(desa, kelompok)) return;
          const dedupeKey = `${desa.toLowerCase()}|${kelompok.toLowerCase()}`;
          if (seen.has(dedupeKey)) return;
          seen.add(dedupeKey);
          keep.push({
            Id: `PEN_${now}_${idx}`,
            Tanggal: tanggal,
            NamaKegiatan: namaKegiatan,
            Desa: desa,
            Kelompok: kelompok,
            Status: 'Sapa',
          });
        });
        store.penyapaan = keep;
        return { status: 'success' };
      }

      if (action === 'deletePresensi') {
        const id = sanitizeText(data.id, 80);
        const before = store.presensi.length;
        store.presensi = store.presensi.filter((p) => p.Id !== id);
        if (store.presensi.length === before) {
          return { status: 'error', message: 'Data presensi tidak ditemukan.' };
        }
        return { status: 'success' };
      }

      if (action === 'resetPresensiData') {
        const activityId = sanitizeText(data.activityId, 80);
        if (activityId && activityId !== 'ALL') {
          store.presensi = store.presensi.filter((p) => p.ActivityId !== activityId);
        } else {
          store.presensi = [];
        }
        return { status: 'success' };
      }

      return { status: 'error', message: 'Aksi tidak dikenal.' };
    });
  }

  return { status: 'error', message: 'Aksi tidak valid.' };
}

// ==========================================================
// EXPRESS APP & MIDDLEWARE
// ==========================================================
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

// Tolak GET langsung ke /api/gas agar token/PIN tidak pernah dikirim lewat URL query string
app.get('/api/gas', (_req: Request, res: Response) => {
  res.status(405).json({
    status: 'error',
    code: 'ACCESS_REQUIRED',
    message: 'Gunakan metode POST dengan payload JSON.',
  });
});

app.post('/api/gas', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  try {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const action = sanitizeText(body.action, 64);
    if (!action) {
      res.status(400).json({ status: 'error', message: 'Parameter action wajib diisi.' });
      return;
    }

    const accessTok =
      sanitizeText(body.accessToken, 256) ||
      extractBearerToken(req, 'x-access-token') ||
      extractBearerToken(req, 'authorization');
    const adminTok =
      sanitizeText(body.adminToken, 256) ||
      extractBearerToken(req, 'x-admin-token');

    if (CONFIGURED_GAS_URL) {
      if (action === 'checkStatus') {
        res.json({ status: 'ok', mode: 'gas-proxy', configured: true });
        return;
      }
      const forwardPayload: Record<string, unknown> = { ...body, action };
      if (accessTok) forwardPayload.accessToken = accessTok;
      if (adminTok) forwardPayload.adminToken = adminTok;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const upstream = await fetch(CONFIGURED_GAS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(forwardPayload),
          redirect: 'follow',
          signal: controller.signal,
        });
        const text = await upstream.text();
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          res.status(502).json({
            status: 'error',
            message: 'Respons server backend bukan JSON valid.',
          });
          return;
        }
        res.status(upstream.ok ? 200 : 502).json(parsed);
        return;
      } finally {
        clearTimeout(timeoutId);
      }
    }

    const result = await handleLocalEngine(action, body, accessTok, adminTok);
    res.json(result);
  } catch (err) {
    console.error('API proxy error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ status: 'error', message: 'Terjadi kesalahan pada server.' });
  }
});

void normalizeTimeClean;

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use((_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OS Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
