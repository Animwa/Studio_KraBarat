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
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col justify-between px-4 py-8">
      <div className="h-4" aria-hidden="true" />

      <main className="w-full max-w-sm mx-auto">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-16 h-16 rounded-full overflow-hidden border border-slate-200 bg-slate-950 mb-4">
              <img
                src="/icon/logoos-192.png"
                alt="Logo OS Studio Karanganyar Barat"
                width={64}
                height={64}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              OS Studio
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">Karanganyar Barat</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="pin-input" className="block text-sm font-medium text-slate-700">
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
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 disabled:bg-slate-100 disabled:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                  className="absolute right-0 top-0 h-11 w-11 inline-flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {lockSeconds > 0 ? (
              <div role="alert" className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span>Akses diblokir sementara.</span>
                <span className="font-mono font-semibold tabular-nums">{formatCountdown(lockSeconds)}</span>
              </div>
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

            <button
              type="submit"
              disabled={busy || lockSeconds > 0}
              className="w-full h-11 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{busy ? 'Memverifikasi...' : 'Masuk'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>

      <footer className="text-center text-xs text-slate-500 mt-8">
        OS Studio Karanganyar Barat
      </footer>
    </div>
  );
}
