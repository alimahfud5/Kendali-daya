import { useMemo, useState } from 'react';
import { History, Search, Trash2 } from 'lucide-react';
import type { ActivityLogEntry } from '../shared/types';
import { getPowerActionLabel } from '../shared/validation';

interface ActivityLogViewProps {
  logs: ActivityLogEntry[];
  onClearLogs: () => Promise<void>;
}

const ACTION_LABELS: Record<string, string> = {
  create_device: 'Tambah PC',
  update_device: 'Ubah Konfigurasi',
  delete_device: 'Hapus PC',
  schedule_triggered: 'Jadwal Otomatis',
};

const MODE_LABELS: Record<string, string> = {
  demo: 'Simulasi',
  agent: 'Agen Lokal',
  lan_direct: 'UDP LAN',
  system: 'Sistem',
};

export function ActivityLogView({ logs, onClearLogs }: ActivityLogViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [clearing, setClearing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.deviceName.toLowerCase().includes(q) ||
        entry.message.toLowerCase().includes(q) ||
        (entry.targetAddress ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, query, statusFilter]);

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearLogs();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Riwayat Aktivitas</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Catatan setiap perintah hidupkan, matikan, jadwal, dan perubahan perangkat.
          </p>
        </div>
        {logs.length > 0 && (
          <button
            type="button"
            disabled={clearing}
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Bersihkan Log
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari perangkat atau keterangan…"
            aria-label="Cari riwayat aktivitas"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start overflow-x-auto">
          {[
            { id: 'all', label: 'Semua' },
            { id: 'berhasil', label: 'Berhasil' },
            { id: 'proses', label: 'Proses' },
            { id: 'antre', label: 'Antre' },
            { id: 'gagal', label: 'Gagal' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <History className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900">Tidak ada log yang cocok</p>
          <p className="mt-1 text-xs text-slate-500">
            Coba ubah filter pencarian atau jalankan perintah daya pada perangkat.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">Waktu</th>
                  <th className="py-3 px-3">Perangkat</th>
                  <th className="py-3 px-3">Perintah</th>
                  <th className="py-3 px-3">Mode</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 pr-5">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((entry) => {
                  const actionLabel =
                    ACTION_LABELS[entry.action] ?? getPowerActionLabel(entry.action as Parameters<typeof getPowerActionLabel>[0]);
                  const statusColor =
                    entry.status === 'berhasil'
                      ? 'text-emerald-700'
                      : entry.status === 'gagal'
                      ? 'text-red-700'
                      : entry.status === 'dibatalkan'
                      ? 'text-slate-500'
                      : 'text-amber-700';

                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {new Date(entry.createdAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {entry.deviceName}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{actionLabel}</td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                        {MODE_LABELS[entry.mode] ?? entry.mode}
                      </td>
                      <td className={`py-3 px-3 font-medium capitalize whitespace-nowrap ${statusColor}`}>
                        {entry.status}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-slate-600">
                        <div>{entry.message}</div>
                        {entry.magicPacketHex && (
                          <div className="mt-1 font-mono text-[11px] text-slate-400">
                            {entry.magicPacketHex}…
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-2.5">
            {filtered.map((entry) => {
              const actionLabel =
                ACTION_LABELS[entry.action] ?? getPowerActionLabel(entry.action as Parameters<typeof getPowerActionLabel>[0]);
              const statusColor =
                entry.status === 'berhasil'
                  ? 'text-emerald-700'
                  : entry.status === 'gagal'
                  ? 'text-red-700'
                  : entry.status === 'dibatalkan'
                  ? 'text-slate-500'
                  : 'text-amber-700';

              return (
                <div key={entry.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 truncate">{entry.deviceName}</span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(entry.createdAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500">
                    <span className="font-medium text-slate-700">{actionLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{MODE_LABELS[entry.mode] ?? entry.mode}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium capitalize ${statusColor}`}>{entry.status}</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{entry.message}</p>
                  {entry.magicPacketHex && (
                    <p className="font-mono text-[11px] text-slate-400 break-all">{entry.magicPacketHex}…</p>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
