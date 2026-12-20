import { Moon, Power, PowerOff, RotateCcw, XCircle } from 'lucide-react';
import type { ComputerDevice, PowerAction } from '../shared/types';
import { canPerformAction } from '../shared/validation';
import { formatUptime } from '../shared/wol';
import { PowerStatusIndicator } from './PowerStatusIndicator';

interface DeviceGridProps {
  devices: ComputerDevice[];
  selectedIds: Set<string>;
  busyDeviceId: string | null;
  onToggleSelect: (id: string) => void;
  onOpenDetail: (device: ComputerDevice) => void;
  onQuickAction: (device: ComputerDevice, action: PowerAction) => void;
}

export function DeviceGrid({
  devices,
  selectedIds,
  busyDeviceId,
  onToggleSelect,
  onOpenDetail,
  onQuickAction,
}: DeviceGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {devices.map((device) => {
        const isSelected = selectedIds.has(device.id);
        const isBusy = busyDeviceId === device.id;
        const canWake = canPerformAction(device.powerState, 'wake');
        const canShutdown = canPerformAction(device.powerState, 'shutdown');
        const canCancel = canPerformAction(device.powerState, 'cancel');

        return (
          <article
            key={device.id}
            className={`flex flex-col bg-white border rounded-xl p-5 transition-colors ${
              isSelected ? 'border-slate-900' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleSelect(device.id)}
                  aria-label={`Pilih ${device.name}`}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(device)}
                    className="text-left font-semibold text-slate-900 hover:underline truncate block max-w-full"
                  >
                    {device.name}
                  </button>
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    <span>{device.os}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{device.group}</span>
                  </p>
                </div>
              </div>
              <PowerStatusIndicator state={device.powerState} />
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-slate-100 pt-4 text-xs">
              <div>
                <dt className="text-slate-400">Alamat IP</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-800 tabular-nums">
                  {device.ipAddress}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Aktif</dt>
                <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                  {device.powerState === 'online' ? formatUptime(device.uptimeSeconds) : '—'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-400">Alamat MAC</dt>
                <dd className="mt-0.5 font-mono text-slate-700 tabular-nums">
                  {device.macAddress}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-400">Lokasi</dt>
                <dd className="mt-0.5 text-slate-600 truncate">{device.location}</dd>
              </div>
            </dl>

            <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
              {canCancel && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onQuickAction(device, 'cancel')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[40px]"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Batalkan
                </button>
              )}

              {canWake && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onQuickAction(device, 'wake')}
                  aria-label={`Hidupkan ${device.name}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 min-h-[40px]"
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  Hidupkan
                </button>
              )}

              {canShutdown && device.powerState === 'online' && (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onQuickAction(device, 'shutdown')}
                    aria-label={`Matikan ${device.name}`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 min-h-[40px]"
                  >
                    <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Matikan
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onQuickAction(device, 'reboot')}
                    title="Mulai Ulang"
                    aria-label={`Mulai ulang ${device.name}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 shrink-0"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onQuickAction(device, 'sleep')}
                    title="Mode Tidur"
                    aria-label={`Tidurkan ${device.name}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 shrink-0"
                  >
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
