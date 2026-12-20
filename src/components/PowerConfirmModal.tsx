import { useEffect, useState } from 'react';
import { AlertTriangle, PowerOff, RotateCcw, X } from 'lucide-react';
import type { PowerAction } from '../shared/types';

interface PowerConfirmModalProps {
  open: boolean;
  targetLabel: string;
  initialAction: PowerAction;
  defaultDelaySeconds: number;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (action: PowerAction, delaySeconds: number) => void;
}

const DELAY_OPTIONS = [
  { label: 'Segera (0 dtk)', value: 0 },
  { label: '10 detik', value: 10 },
  { label: '30 detik', value: 30 },
  { label: '60 detik', value: 60 },
];

export function PowerConfirmModal({
  open,
  targetLabel,
  initialAction,
  defaultDelaySeconds,
  submitting,
  onCancel,
  onConfirm,
}: PowerConfirmModalProps) {
  const [action, setAction] = useState<PowerAction>(initialAction);
  const [delaySeconds, setDelaySeconds] = useState<number>(defaultDelaySeconds);

  useEffect(() => {
    if (open) {
      setAction(initialAction);
      setDelaySeconds(initialAction === 'force_shutdown' ? 0 : defaultDelaySeconds);
    }
  }, [open, initialAction, defaultDelaySeconds]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const isShutdown = action === 'shutdown' || action === 'force_shutdown';
  const isReboot = action === 'reboot';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="power-confirm-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isShutdown ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isReboot ? (
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
              ) : (
                <PowerOff className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 id="power-confirm-title" className="text-base font-semibold text-slate-900">
                {isReboot ? 'Konfirmasi Mulai Ulang' : 'Konfirmasi Matikan Komputer'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Perintah akan dikirim ke <span className="font-semibold text-slate-900">{targetLabel}</span>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="-mr-2 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {isShutdown && (
            <fieldset>
              <legend className="text-xs font-medium text-slate-700">Metode Mematikan</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAction('shutdown')}
                  className={`rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                    action === 'shutdown'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-semibold">Matikan Normal</div>
                  <div className={`mt-0.5 ${action === 'shutdown' ? 'text-slate-300' : 'text-slate-500'}`}>
                    Tutup aplikasi secara aman
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setAction('force_shutdown')}
                  className={`rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                    action === 'force_shutdown'
                      ? 'border-red-700 bg-red-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-semibold">Paksa Mati</div>
                  <div className={`mt-0.5 ${action === 'force_shutdown' ? 'text-red-100' : 'text-slate-500'}`}>
                    Abaikan aplikasi terbuka
                  </div>
                </button>
              </div>
            </fieldset>
          )}

          <div>
            <label htmlFor="power-delay-select" className="block text-xs font-medium text-slate-700">
              Jeda Waktu Eksekusi
            </label>
            <select
              id="power-delay-select"
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {DELAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {action === 'force_shutdown' && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-xs text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>Dokumen yang belum disimpan pada komputer target berisiko hilang.</span>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onConfirm(action, delaySeconds)}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${
              isShutdown
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {submitting
              ? 'Mengirim…'
              : action === 'force_shutdown'
              ? 'Paksa Mati Sekarang'
              : isReboot
              ? 'Ya, Mulai Ulang'
              : 'Ya, Matikan'}
          </button>
        </div>
      </div>
    </div>
  );
}
