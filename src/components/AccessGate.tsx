import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { postApi, setAccessToken, setAdminToken } from '../lib/api';
import type { SessionRole } from '../types';

interface AccessGateProps {
  initialNotice?: string;
  onUnlocked: (role: SessionRole) => void;
}

export function AccessGate({ initialNotice, onUnlocked }: AccessGateProps) {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialNotice || '');
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockSeconds, setLockSeconds] = useState<number>(0);

  useEffect(() => {
    setError(initialNotice || '');
  }, [initialNotice]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  const formatCountdown = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (lockSeconds > 0 || busy) return;
    const clean = pin.trim();
    if (!clean) {
      setError('Masukkan PIN terlebih dahulu.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await postApi('verifyAccess', { pin: clean });
      if (res.valid && res.accessToken) {
        setPin('');
        setRemainingAttempts(null);
        setLockSeconds(0);
        setAccessToken(res.accessToken);
        if (res.role === 'admin' && res.adminToken) {
          setAdminToken(res.adminToken);
          onUnlocked('admin');
        } else {
          onUnlocked('viewer');
        }
        return;
      }
      if (typeof res.remainingAttempts === 'number') {
        setRemainingAttempts(res.remainingAttempts);
      }
      if (typeof res.retryAfter === 'number' && res.retryAfter > 0) {
        setLockSeconds(res.retryAfter);
      }
      setError(res.message || 'PIN tidak valid.');
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi internet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[100dvh] gate-backdrop flex flex-col justify-between px-4 py-8">
      <div className="h-4 relative z-10" aria-hidden="true" />

      <main className="relative z-10 w-full max-w-[400px] mx-auto">
        <div className="bg-white/98 rounded-2xl border border-white/25 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)] overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0b3b2e] via-[#14634c] to-[#d97706]" aria-hidden="true" />

          <div className="p-8 sm:p-9">
            <div className="flex flex-col items-center text-center mb-7">
              <div className="w-[72px] h-[72px] rounded-full overflow-hidden ring-4 ring-[#edf2ef] bg-[#180800] mb-4 shadow-md">
                <img
                  src="/icon/logoos-192.png"
                  alt="Logo OS Studio Karanganyar Barat"
                  width={72}
                  height={72}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#10231d]">
                OS Studio
              </h1>
              <p className="text-sm font-medium text-[#445a52] mt-1">
                Karanganyar Barat
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <label htmlFor="pin-input" className="block text-sm font-semibold text-[#1b362d]">
                  Masukkan PIN
                </label>
                <div className="relative">
                  <input
                    id="pin-input"
                    type={showPin ? 'text' : 'password'}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    disabled={busy || lockSeconds > 0}
                    placeholder="Masukkan PIN"
                    autoComplete="current-password"
                    autoFocus
                    className="w-full h-12 pl-4 pr-12 rounded-xl border border-[#c5d4cb] bg-[#f7faf8] text-[#10231d] text-sm font-medium placeholder:text-[#6f857c] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0b3b2e]/12 focus:border-[#0b3b2e] transition-colors disabled:bg-slate-100 disabled:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                    className="absolute right-0 top-0 h-12 w-12 inline-flex items-center justify-center text-[#536c63] hover:text-[#0b3b2e] cursor-pointer transition-colors"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {lockSeconds > 0 ? (
                <div role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span>Akses diblokir sementara.</span>
                  <span className="font-mono font-semibold tabular-nums">{formatCountdown(lockSeconds)}</span>
                </div>
              ) : error ? (
                <p role="alert" className="text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              ) : null}

              {remainingAttempts !== null && remainingAttempts > 0 && lockSeconds === 0 ? (
                <p className="text-xs font-medium text-[#536c63] tabular-nums">
                  Sisa percobaan: {remainingAttempts}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || lockSeconds > 0}
                className="w-full h-12 rounded-xl bg-[#0b3b2e] hover:bg-[#0f4c3b] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-[0_8px_18px_-8px_rgba(11,59,46,0.6)]"
              >
                <span>{busy ? 'Memverifikasi...' : 'Masuk'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-white/65 tracking-wide mt-8">
        OS Studio Karanganyar Barat
      </footer>
    </div>
  );
}
