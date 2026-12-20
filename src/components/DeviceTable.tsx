import {
  ChevronRight,
  Moon,
  Power,
  PowerOff,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { ComputerDevice, PowerAction } from '../shared/types';
import { formatUptime } from '../shared/wol';
import { canPerformAction } from '../shared/validation';
import { PowerStatusIndicator } from './PowerStatusIndicator';

interface DeviceTableProps {
  devices: ComputerDevice[];
  selectedIds: Set<string>;
  busyDeviceId: string | null;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onOpenDetail: (device: ComputerDevice) => void;
  onQuickAction: (device: ComputerDevice, action: PowerAction) => void;
}

export function DeviceTable({
  devices,
  selectedIds,
  busyDeviceId,
  onToggleSelect,
  onToggleSelectAll,
  onOpenDetail,
  onQuickAction,
}: DeviceTableProps) {
  const allSelected = devices.length > 0 && devices.every((d) => selectedIds.has(d.id));

  return (
    <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
            <th className="w-11 py-3 pl-4 pr-2">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onToggleSelectAll}
                aria-label="Pilih semua perangkat yang ditampilkan"
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
            </th>
            <th className="py-3 px-3">Komputer</th>
            <th className="py-3 px-3">Status</th>
            <th className="py-3 px-3">Alamat IP · MAC</th>
            <th className="py-3 px-3">Sistem · Lokasi</th>
            <th className="py-3 px-3 text-right">Aktif</th>
            <th className="py-3 pl-3 pr-4 text-right">Kontrol Daya</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {devices.map((device) => {
            const isSelected = selectedIds.has(device.id);
            const isBusy = busyDeviceId === device.id;
            const canWake = canPerformAction(device.powerState, 'wake');
            const canShutdown = canPerformAction(device.powerState, 'shutdown');
            const canCancel = canPerformAction(device.powerState, 'cancel');

            return (
              <tr
                key={device.id}
                className={`transition-colors ${
                  isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <td className="py-3.5 pl-4 pr-2 align-middle">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelect(device.id)}
                    aria-label={`Pilih ${device.name}`}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                </td>

                <td className="py-3.5 px-3 align-middle min-w-[180px]">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(device)}
                    className="group text-left focus-visible:outline-2 rounded"
                  >
                    <div className="font-semibold text-slate-900 group-hover:underline whitespace-nowrap">
                      {device.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 whitespace-nowrap">
                      <span className="font-mono">{device.hostname}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{device.group}</span>
                    </div>
                  </button>
                </td>

                <td className="py-3.5 px-3 align-middle">
                  <PowerStatusIndicator state={device.powerState} />
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {device.agentPaired ? 'Agen lokal' : device.connectionMode === 'lan_direct' ? 'UDP LAN' : 'Simulasi'}
                  </div>
                </td>

                <td className="py-3.5 px-3 align-middle">
                  <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                    {device.ipAddress}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                    {device.macAddress}
                  </div>
                </td>

                <td className="py-3.5 px-3 align-middle">
                  <div className="text-xs font-medium text-slate-800">{device.os}</div>
                  <div className="mt-0.5 text-xs text-slate-500 truncate max-w-[190px]">
                    {device.location}
                  </div>
                </td>

                <td className="py-3.5 px-3 align-middle text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                  {device.powerState === 'online' ? formatUptime(device.uptimeSeconds) : '—'}
                </td>

                <td className="py-3.5 pl-3 pr-4 align-middle">
                  <div className="flex items-center justify-end gap-1.5">
                    {canCancel && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onQuickAction(device, 'cancel')}
                        aria-label={`Batalkan perintah daya untuk ${device.name}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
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
                          onClick={() => onQuickAction(device, 'reboot')}
                          title={`Mulai ulang ${device.name}`}
                          aria-label={`Mulai ulang ${device.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 shrink-0"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onQuickAction(device, 'sleep')}
                          title={`Tidurkan ${device.name}`}
                          aria-label={`Tidurkan ${device.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 shrink-0"
                        >
                          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onQuickAction(device, 'shutdown')}
                          aria-label={`Matikan ${device.name}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Matikan
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenDetail(device)}
                      aria-label={`Lihat detail ${device.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 shrink-0"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
