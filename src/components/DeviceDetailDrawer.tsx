import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Moon,
  Pencil,
  Power,
  PowerOff,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { ActivityLogEntry, ComputerDevice, PowerAction } from '../shared/types';
import { formatMagicPacketRows, formatUptime } from '../shared/wol';
import { canPerformAction, getPowerActionLabel } from '../shared/validation';
import { generateLinuxAgentScript, generateWindowsAgentScript } from '../shared/agentScripts';
import { PowerStatusIndicator } from './PowerStatusIndicator';

interface DeviceDetailDrawerProps {
  device: ComputerDevice | null;
  logs: ActivityLogEntry[];
  serverUrl: string;
  busy: boolean;
  onClose: () => void;
  onEdit: (device: ComputerDevice) => void;
  onDelete: (device: ComputerDevice) => void;
  onPowerAction: (device: ComputerDevice, action: PowerAction) => void;
  onGenerateToken: (deviceId: string) => Promise<string>;
}

export function DeviceDetailDrawer({
  device,
  logs,
  serverUrl,
  busy,
  onClose,
  onEdit,
  onDelete,
  onPowerAction,
  onGenerateToken,
}: DeviceDetailDrawerProps) {
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setIssuedToken(null);
    setConfirmDelete(false);
  }, [device?.id]);

  useEffect(() => {
    if (!device) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [device, onClose]);

  if (!device) return null;

  const deviceLogs = logs.filter((l) => l.deviceId === device.id).slice(0, 6);
  const packetRows = formatMagicPacketRows(device.macAddress);
  const effectiveServerUrl = serverUrl || window.location.origin;
  const scriptPreview =
    device.os === 'Windows'
      ? generateWindowsAgentScript(
          effectiveServerUrl,
          device,
          issuedToken || 'TEMPEL_TOKEN_AGEN_DISINI'
        )
      : generateLinuxAgentScript(
          effectiveServerUrl,
          device,
          issuedToken || 'TEMPEL_TOKEN_AGEN_DISINI'
        );

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const handleCreateToken = async () => {
    setTokenLoading(true);
    try {
      const token = await onGenerateToken(device.id);
      setIssuedToken(token);
    } finally {
      setTokenLoading(false);
    }
  };

  const canWake = canPerformAction(device.powerState, 'wake');
  const canShutdown = canPerformAction(device.powerState, 'shutdown');
  const canCancel = canPerformAction(device.powerState, 'cancel');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-drawer-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col bg-white border-l border-slate-200 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 id="detail-drawer-title" className="text-lg font-bold text-slate-900 truncate">
                {device.name}
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <PowerStatusIndicator state={device.powerState} />
              <span aria-hidden="true">·</span>
              <span className="font-mono">{device.hostname}</span>
              <span aria-hidden="true">·</span>
              <span>{device.os}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel detail"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick power controls */}
          <section>
            <h3 className="text-xs font-semibold text-slate-500">Kontrol Daya</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {canCancel && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPowerAction(device, 'cancel')}
                  className="col-span-2 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Batalkan Transisi Daya
                </button>
              )}

              <button
                type="button"
                disabled={busy || !canWake}
                onClick={() => onPowerAction(device, 'wake')}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                Hidupkan (WoL)
              </button>

              <button
                type="button"
                disabled={busy || !canShutdown}
                onClick={() => onPowerAction(device, 'shutdown')}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
              >
                <PowerOff className="h-4 w-4" aria-hidden="true" />
                Matikan
              </button>

              <button
                type="button"
                disabled={busy || device.powerState !== 'online'}
                onClick={() => onPowerAction(device, 'reboot')}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Mulai Ulang
              </button>

              <button
                type="button"
                disabled={busy || device.powerState !== 'online'}
                onClick={() => onPowerAction(device, 'sleep')}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Mode Tidur
              </button>
            </div>
          </section>

          {/* Identity & Network */}
          <section className="border-t border-slate-200 pt-5">
            <h3 className="text-xs font-semibold text-slate-500">Identitas Jaringan</h3>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-slate-400">Alamat MAC</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-mono font-medium text-slate-900 tabular-nums">
                  {device.macAddress}
                  <button
                    type="button"
                    onClick={() => handleCopy('mac', device.macAddress)}
                    aria-label="Salin alamat MAC"
                    className="text-slate-400 hover:text-slate-800"
                  >
                    {copiedKey === 'mac' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Alamat IPv4</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                  {device.ipAddress}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Broadcast · Port</dt>
                <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                  {device.broadcastAddress}:{device.wolPort}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Lama Aktif</dt>
                <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                  {device.powerState === 'online' ? formatUptime(device.uptimeSeconds) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Lokasi</dt>
                <dd className="mt-0.5 text-slate-700">{device.location}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Total Paket WoL</dt>
                <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                  {device.wolPacketCount} terkirim
                </dd>
              </div>
              {device.description && (
                <div className="col-span-2">
                  <dt className="text-slate-400">Catatan</dt>
                  <dd className="mt-0.5 text-slate-600">{device.description}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* 102-byte Magic Packet Inspector */}
          <section className="border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-500">Paket Magic Wake-on-LAN (102 Byte)</h3>
              <span className="font-mono text-[11px] text-slate-400">UDP/{device.wolPort}</span>
            </div>
            <div className="mt-2.5 overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
              {packetRows.map((row) => (
                <div key={row.offset} className="flex gap-3 whitespace-nowrap">
                  <span className="text-slate-500 w-20 shrink-0">{row.offset}</span>
                  <span className="text-slate-100">{row.hex}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Local Agent Pairing */}
          <section className="border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-500">Agen Lokal (Kendali Nyata)</h3>
              <span className="text-xs text-slate-500">
                {device.agentPaired ? `Token: ${device.agentTokenPreview}` : 'Belum dipasangkan'}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              Jalankan skrip ringan di komputer ini agar perintah matikan/mulai ulang benar-benar dieksekusi tanpa membuka port router.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={tokenLoading}
                onClick={handleCreateToken}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                {tokenLoading ? 'Membuat…' : device.agentPaired ? 'Buat Ulang Token' : 'Buat Token Pairing'}
              </button>
              <button
                type="button"
                onClick={() => handleCopy('script', scriptPreview)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedKey === 'script' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'script' ? 'Disalin' : `Salin Skrip ${device.os === 'Windows' ? '.ps1' : '.sh'}`}
              </button>
            </div>
            {issuedToken && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">Token baru dibuat (hanya ditampilkan sekali):</p>
                <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] break-all">
                  <span>{issuedToken}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('token', issuedToken)}
                    className="shrink-0 rounded bg-amber-900 px-2 py-1 text-white"
                  >
                    {copiedKey === 'token' ? 'OK' : 'Salin'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Recent device activity */}
          <section className="border-t border-slate-200 pt-5">
            <h3 className="text-xs font-semibold text-slate-500">Riwayat Perangkat Ini</h3>
            {deviceLogs.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">Belum ada aktivitas untuk perangkat ini.</p>
            ) : (
              <ul className="mt-2.5 divide-y divide-slate-100">
                {deviceLogs.map((entry) => (
                  <li key={entry.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800">
                        {entry.action === 'create_device'
                          ? 'Ditambahkan'
                          : entry.action === 'update_device'
                          ? 'Diperbarui'
                          : entry.action === 'delete_device'
                          ? 'Dihapus'
                          : entry.action === 'schedule_triggered'
                          ? 'Jadwal'
                          : getPowerActionLabel(entry.action)}
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="font-normal text-slate-500 capitalize">{entry.status}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {new Date(entry.createdAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-500">{entry.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          {confirmDelete ? (
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-medium text-red-700">Hapus perangkat ini?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(device);
                    setConfirmDelete(false);
                  }}
                  className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hapus
              </button>
              <button
                type="button"
                onClick={() => onEdit(device)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Konfigurasi
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
