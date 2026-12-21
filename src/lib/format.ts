const TIMEZONE = 'Asia/Jakarta';

export function getTodayJakarta(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function normalizeDateKey(value: string | undefined | null): string {
  if (!value) return '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value).trim());
  return match ? match[1] : '';
}

export function formatDateIndo(dateStr: string | undefined | null): string {
  const key = normalizeDateKey(dateStr);
  if (!key) return '-';
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return key;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatShortDateIndo(dateStr: string | undefined | null): string {
  const key = normalizeDateKey(dateStr);
  if (!key) return '-';
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return key;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

/** Mencegah bug format jam 1899 dari Google Sheets */
export function cleanTimeHHmm(raw: string | undefined | null): string {
  if (!raw) return '';
  const match = /(\d{1,2}):(\d{2})/.exec(String(raw).trim());
  if (!match) return '';
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function stripLeadingPunctuation(text: string | undefined | null): string {
  if (!text) return '';
  return String(text).replace(/^[\s:;,\-–—]+/, '').trim();
}

export function makeUniqueKey(...parts: Array<string | number | undefined | null>): string {
  return parts.map((p) => String(p ?? '').trim().toLowerCase()).join('__');
}

export function makeAnonPresensiKey(activityId: string, desa: string, kelompok: string): string {
  return `${activityId}||${desa}||${kelompok}`;
}

export function extractMonthKey(dateStr: string | undefined | null): string {
  const key = normalizeDateKey(dateStr);
  return key ? key.slice(0, 7) : '';
}

export function formatMonthIndo(monthKey: string | undefined | null): string {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return '-';
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return monthKey;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: TIMEZONE,
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function calcPercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return (part / total) * 100;
}

export function formatPercent(part: number, total: number): string {
  if (!Number.isFinite(total) || total <= 0) return '-';
  const value = (part / total) * 100;
  return `${new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}
