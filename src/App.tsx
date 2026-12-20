import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  List,
  Menu,
  Monitor,
  Plus,
  Power,
  PowerOff,
  Search,
  X,
} from 'lucide-react';
import type {
  ActivityLogEntry,
  AppSettings,
  ComputerDevice,
  PowerAction,
  PowerSchedule,
  ScheduleDay,
} from './shared/types';
import { computeDashboardSummary, getPowerActionLabel } from './shared/validation';
import type { DeviceFormInput } from './shared/validation';
import { api, type BackendMode } from './lib/api';
import { Sidebar, type NavSection } from './components/Sidebar';
import { DeviceTable } from './components/DeviceTable';
import { DeviceGrid } from './components/DeviceGrid';
import { DeviceDetailDrawer } from './components/DeviceDetailDrawer';
import { DeviceFormModal } from './components/DeviceFormModal';
import { PowerConfirmModal } from './components/PowerConfirmModal';
import { SchedulesView } from './components/SchedulesView';
import { ActivityLogView } from './components/ActivityLogView';
import { AgentSetupView } from './components/AgentSetupView';

type StatusFilter = 'all' | 'online' | 'sleep' | 'offline';
type ViewMode = 'table' | 'grid';

interface ToastState {
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

interface ConfirmTarget {
  deviceIds: string[];
  label: string;
  action: PowerAction;
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultWolPort: 9,
  defaultBroadcastAddress: '192.168.1.255',
  defaultShutdownDelaySeconds: 10,
  lanWolEnabled: false,
  publicServerUrl: '',
};

const SECTION_TITLES: Record<NavSection, string> = {
  devices: 'Perangkat',
  schedules: 'Jadwal Daya',
  logs: 'Riwayat Aktivitas',
  agents: 'Agen & Panduan',
};

export default function App() {
  const [section, setSection] = useState<NavSection>('devices');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [devices, setDevices] = useState<ComputerDevice[]>([]);
  const [schedules, setSchedules] = useState<PowerSchedule[]>([]);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [backendMode, setBackendMode] = useState<BackendMode>('server');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Modals / Drawer
  const [detailDeviceId, setDetailDeviceId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<ComputerDevice | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'neutral') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.bootstrap();
      setDevices(Array.isArray(data?.devices) ? data.devices : []);
      setSchedules(Array.isArray(data?.schedules) ? data.schedules : []);
      setLogs(Array.isArray(data?.logs) ? data.logs : []);
      setSettings(
        data?.settings && typeof data.settings === 'object'
          ? { ...DEFAULT_SETTINGS, ...data.settings }
          : DEFAULT_SETTINGS
      );
      setBackendMode(data?.backendMode === 'local' ? 'local' : 'server');
      setLoadError(null);
    } catch (err) {
      if (!silent) {
        setLoadError(err instanceof Error ? err.message : 'Gagal memuat data dari server.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll(false);
  }, [fetchAll]);

  // Poll faster when any computer is booting / shutting down / rebooting
  const hasTransitioning = useMemo(
    () => devices.some((d) => d.powerState === 'booting' || d.powerState === 'shutting_down' || d.powerState === 'rebooting'),
    [devices]
  );

  useEffect(() => {
    const intervalMs = hasTransitioning ? 1200 : 12000;
    const id = window.setInterval(() => {
      fetchAll(true);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [hasTransitioning, fetchAll]);

  // Clean up selected IDs if deleted
  useEffect(() => {
    setSelectedIds((prev) => {
      const validIds = new Set(devices.map((d) => d.id));
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [devices]);

  const activeSchedulesCount = useMemo(
    () => schedules.filter((s) => s.enabled).length,
    [schedules]
  );

  const summary = useMemo(
    () => computeDashboardSummary(devices, activeSchedulesCount),
    [devices, activeSchedulesCount]
  );

  const groups = useMemo(() => {
    const unique = new Set(devices.map((d) => d.group));
    return Array.from(unique).sort();
  }, [devices]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devices.filter((d) => {
      if (statusFilter === 'online' && d.powerState !== 'online' && d.powerState !== 'booting' && d.powerState !== 'rebooting') {
        return false;
      }
      if (statusFilter === 'sleep' && d.powerState !== 'sleep') return false;
      if (statusFilter === 'offline' && d.powerState !== 'offline' && d.powerState !== 'shutting_down') {
        return false;
      }
      if (groupFilter !== 'all' && d.group !== groupFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.hostname.toLowerCase().includes(q) ||
        d.ipAddress.toLowerCase().includes(q) ||
        d.macAddress.toLowerCase().includes(q) ||
        d.location.toLowerCase().includes(q)
      );
    });
  }, [devices, searchQuery, statusFilter, groupFilter]);

  const detailDevice = useMemo(
    () => devices.find((d) => d.id === detailDeviceId) ?? null,
    [devices, detailDeviceId]
  );

  const executeSingleAction = async (device: ComputerDevice, action: PowerAction, delaySeconds = 0) => {
    setBusyDeviceId(device.id);
    try {
      const res = await api.sendPowerAction(device.id, action, delaySeconds);
      setDevices((prev) => prev.map((d) => (d.id === res.device.id ? res.device : d)));
      setLogs((prev) => [res.log, ...prev]);
      showToast(
        action === 'wake'
          ? `Perintah hidupkan (WoL) dikirim ke ${device.name}.`
          : action === 'cancel'
          ? `Transisi daya ${device.name} dibatalkan.`
          : `${getPowerActionLabel(action)} dikirim ke ${device.name}.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menjalankan perintah daya.', 'error');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleQuickAction = (device: ComputerDevice, action: PowerAction) => {
    if (action === 'shutdown' || action === 'force_shutdown' || action === 'reboot') {
      setConfirmTarget({
        deviceIds: [device.id],
        label: device.name,
        action,
      });
      return;
    }
    executeSingleAction(device, action, 0);
  };

  const handleConfirmPower = async (action: PowerAction, delaySeconds: number) => {
    if (!confirmTarget) return;
    setConfirmSubmitting(true);
    try {
      if (confirmTarget.deviceIds.length === 1) {
        const device = devices.find((d) => d.id === confirmTarget.deviceIds[0]);
        if (device) {
          await executeSingleAction(device, action, delaySeconds);
        }
      } else {
        const res = await api.sendBatchPowerAction(confirmTarget.deviceIds, action, delaySeconds);
        setDevices(res.devices);
        setSelectedIds(new Set());
        showToast(
          `Perintah ${getPowerActionLabel(action).toLowerCase()} dikirim ke ${res.succeeded} perangkat.`,
          res.succeeded > 0 ? 'success' : 'error'
        );
        fetchAll(true);
      }
      setConfirmTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim perintah massal.', 'error');
    } finally {
      setConfirmSubmitting(false);
    }
  };

  const handleBatchWake = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const res = await api.sendBatchPowerAction(ids, 'wake', 0);
      setDevices(res.devices);
      setSelectedIds(new Set());
      showToast(
        res.succeeded > 0
          ? `Wake-on-LAN dikirim ke ${res.succeeded} perangkat.`
          : 'Tidak ada perangkat terpilih dalam kondisi mati/tidur.',
        res.succeeded > 0 ? 'success' : 'neutral'
      );
      fetchAll(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghidupkan perangkat terpilih.', 'error');
    }
  };

  const handleSaveDevice = async (input: DeviceFormInput, deviceId?: string) => {
    if (deviceId) {
      const res = await api.updateDevice(deviceId, input);
      setDevices((prev) => prev.map((d) => (d.id === res.device.id ? res.device : d)));
      showToast(`Konfigurasi ${res.device.name} disimpan.`, 'success');
    } else {
      const res = await api.createDevice(input);
      setDevices((prev) => [res.device, ...prev]);
      showToast(`${res.device.name} berhasil ditambahkan.`, 'success');
    }
    fetchAll(true);
  };

  const handleDeleteDevice = async (device: ComputerDevice) => {
    try {
      await api.deleteDevice(device.id);
      setDevices((prev) => prev.filter((d) => d.id !== device.id));
      setDetailDeviceId(null);
      showToast(`${device.name} dihapus dari daftar.`, 'success');
      fetchAll(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus perangkat.', 'error');
    }
  };

  const handleGenerateToken = async (deviceId: string) => {
    const res = await api.generateAgentToken(deviceId);
    setDevices((prev) => prev.map((d) => (d.id === res.device.id ? res.device : d)));
    showToast(`Token Agen Lokal dibuat untuk ${res.device.name}.`, 'success');
    fetchAll(true);
    return res.token;
  };

  const handleCreateSchedule = async (input: {
    name: string;
    action: 'wake' | 'shutdown' | 'sleep' | 'reboot';
    time: string;
    days: ScheduleDay[];
    targetType: 'all' | 'group' | 'device';
    targetValue: string;
  }) => {
    const res = await api.createSchedule(input);
    setSchedules((prev) => [res.schedule, ...prev]);
    showToast(`Jadwal "${res.schedule.name}" dibuat.`, 'success');
  };

  const handleToggleSchedule = async (id: string, enabled: boolean) => {
    const res = await api.toggleSchedule(id, enabled);
    setSchedules((prev) => prev.map((s) => (s.id === id ? res.schedule : s)));
  };

  const handleDeleteSchedule = async (id: string) => {
    await api.deleteSchedule(id);
    setSchedules((prev) => prev.filter((s) => s.id !== id));
    showToast('Jadwal dihapus.', 'success');
  };

  const handleClearLogs = async () => {
    await api.clearLogs();
    setLogs([]);
    showToast('Riwayat aktivitas dibersihkan.', 'success');
  };

  const handleSaveSettings = async (next: Partial<AppSettings>) => {
    const res = await api.updateSettings(next);
    setSettings(res.settings);
    showToast('Pengaturan default diperbarui.', 'success');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const allFilteredSelected =
      filteredDevices.length > 0 && filteredDevices.every((d) => selectedIds.has(d.id));
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredDevices.map((d) => d.id)));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={section}
        onSelectSection={setSection}
        counts={{
          online: summary.online,
          total: summary.total,
          schedules: summary.activeSchedules,
        }}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        backendMode={backendMode}
      />

      <div className="lg:pl-64 flex min-h-screen flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              {SECTION_TITLES[section]}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingDevice(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Tambah Komputer</span>
          </button>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 w-full max-w-[1280px] px-4 py-6 sm:px-8 sm:py-8 mx-auto">
          {loadError && (
            <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {loadError}
            </div>
          )}

          {section === 'devices' && (
            <div className="space-y-6">
              {/* Compact 4-column summary strip (single container, clean hairline grid) */}
              <div
                className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 bg-white overflow-hidden"
                data-testid="summary-strip"
              >
                {[
                  { id: 'all' as StatusFilter, label: 'Total Komputer', value: summary.total, note: 'Terdaftar' },
                  { id: 'online' as StatusFilter, label: 'Nyala', value: summary.online, note: summary.transitioning > 0 ? `${summary.transitioning} transisi` : 'Siap dipakai' },
                  { id: 'sleep' as StatusFilter, label: 'Tidur', value: summary.sleep, note: 'Hemat daya' },
                  { id: 'offline' as StatusFilter, label: 'Mati', value: summary.offline, note: 'Siap dibangunkan' },
                ].map((stat, idx) => {
                  const active = statusFilter === stat.id;
                  const borderClasses = [
                    idx % 2 === 0 ? 'border-r border-slate-200' : '',
                    idx < 2 ? 'border-b border-slate-200 lg:border-b-0' : '',
                    idx === 1 ? 'lg:border-r lg:border-slate-200' : '',
                  ].join(' ');
                  return (
                    <button
                      key={stat.id}
                      type="button"
                      onClick={() => setStatusFilter(stat.id)}
                      className={`p-4 sm:p-5 text-left transition-colors ${borderClasses} ${
                        active ? 'bg-slate-50/90 shadow-[inset_0_-2px_0_#0f172a]' : 'bg-white hover:bg-slate-50/60'
                      }`}
                    >
                      <div className={`text-xs font-medium ${active ? 'text-slate-900' : 'text-slate-500'}`}>
                        {stat.label}
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-2.5">
                        <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                          {stat.value}
                        </span>
                        <span className="text-xs text-slate-400 truncate">{stat.note}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Toolbar: Search + Filter Tabs + Group + View Switcher */}
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative flex-1 max-w-sm">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama, IP, atau MAC…"
                      aria-label="Cari komputer"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none min-h-[40px]"
                    />
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start overflow-x-auto max-w-full">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'online', label: 'Nyala' },
                        { id: 'sleep', label: 'Tidur' },
                        { id: 'offline', label: 'Mati' },
                      ] as Array<{ id: StatusFilter; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        aria-pressed={statusFilter === tab.id}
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

                <div className="flex items-center gap-2 self-start md:self-auto">
                  <select
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value)}
                    aria-label="Filter berdasarkan grup"
                    className="rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2 text-xs font-medium text-slate-700 min-h-[40px]"
                  >
                    <option value="all">Semua Grup</option>
                    {groups.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>

                  <div className="hidden xl:flex items-center rounded-lg border border-slate-300 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('table')}
                      aria-label="Tampilan tabel"
                      aria-pressed={viewMode === 'table'}
                      className={`flex h-8 w-8 items-center justify-center rounded-md ${
                        viewMode === 'table' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <List className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Tampilan kartu"
                      aria-pressed={viewMode === 'grid'}
                      className={`flex h-8 w-8 items-center justify-center rounded-md ${
                        viewMode === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Batch Action Bar */}
              {selectedIds.size > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-900 bg-slate-900 px-4 py-3 text-white">
                  <div className="text-sm font-medium tabular-nums">
                    {selectedIds.size} komputer dipilih
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBatchWake}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      Hidupkan Terpilih
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmTarget({
                          deviceIds: Array.from(selectedIds),
                          label: `${selectedIds.size} komputer terpilih`,
                          action: 'shutdown',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                    >
                      <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                      Matikan Terpilih
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      aria-label="Batalkan pilihan"
                      className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Content area */}
              {loading ? (
                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                      <div className="h-4 w-4 rounded bg-slate-200" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-40 rounded bg-slate-200" />
                        <div className="h-3 w-28 rounded bg-slate-100" />
                      </div>
                      <div className="h-4 w-24 rounded bg-slate-100 hidden sm:block" />
                      <div className="h-8 w-24 rounded-lg bg-slate-200" />
                    </div>
                  ))}
                </div>
              ) : filteredDevices.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
                  <Monitor className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    {devices.length === 0
                      ? 'Belum ada komputer terdaftar'
                      : 'Tidak ada komputer yang sesuai filter'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {devices.length === 0
                      ? 'Tambahkan komputer pertama Anda dengan alamat MAC dan IPv4.'
                      : 'Coba ubah kata kunci pencarian atau pilih tab Semua.'}
                  </p>
                  <div className="mt-4">
                    {devices.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDevice(null);
                          setFormOpen(true);
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Tambah Komputer Pertama
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('all');
                          setGroupFilter('all');
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Reset Filter
                      </button>
                    )}
                  </div>
                </div>
              ) : viewMode === 'table' ? (
                <>
                  <div className="hidden xl:block">
                    <DeviceTable
                      devices={filteredDevices}
                      selectedIds={selectedIds}
                      busyDeviceId={busyDeviceId}
                      onToggleSelect={toggleSelect}
                      onToggleSelectAll={toggleSelectAll}
                      onOpenDetail={(d) => setDetailDeviceId(d.id)}
                      onQuickAction={handleQuickAction}
                    />
                  </div>
                  <div className="xl:hidden">
                    <DeviceGrid
                      devices={filteredDevices}
                      selectedIds={selectedIds}
                      busyDeviceId={busyDeviceId}
                      onToggleSelect={toggleSelect}
                      onOpenDetail={(d) => setDetailDeviceId(d.id)}
                      onQuickAction={handleQuickAction}
                    />
                  </div>
                </>
              ) : (
                <DeviceGrid
                  devices={filteredDevices}
                  selectedIds={selectedIds}
                  busyDeviceId={busyDeviceId}
                  onToggleSelect={toggleSelect}
                  onOpenDetail={(d) => setDetailDeviceId(d.id)}
                  onQuickAction={handleQuickAction}
                />
              )}
            </div>
          )}

          {section === 'schedules' && (
            <SchedulesView
              schedules={schedules}
              devices={devices}
              onCreateSchedule={handleCreateSchedule}
              onToggleSchedule={handleToggleSchedule}
              onDeleteSchedule={handleDeleteSchedule}
            />
          )}

          {section === 'logs' && (
            <ActivityLogView logs={logs} onClearLogs={handleClearLogs} />
          )}

          {section === 'agents' && (
            <AgentSetupView
              devices={devices}
              settings={settings}
              backendMode={backendMode}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <DeviceDetailDrawer
        device={detailDevice}
        logs={logs}
        serverUrl={settings.publicServerUrl}
        busy={detailDevice ? busyDeviceId === detailDevice.id : false}
        onClose={() => setDetailDeviceId(null)}
        onEdit={(device) => {
          setEditingDevice(device);
          setFormOpen(true);
        }}
        onDelete={handleDeleteDevice}
        onPowerAction={handleQuickAction}
        onGenerateToken={handleGenerateToken}
      />

      <DeviceFormModal
        open={formOpen}
        editingDevice={editingDevice}
        defaultBroadcast={settings.defaultBroadcastAddress}
        defaultPort={settings.defaultWolPort}
        onClose={() => {
          setFormOpen(false);
          setEditingDevice(null);
        }}
        onSubmit={handleSaveDevice}
      />

      <PowerConfirmModal
        open={confirmTarget !== null}
        targetLabel={confirmTarget?.label ?? ''}
        initialAction={confirmTarget?.action ?? 'shutdown'}
        defaultDelaySeconds={settings.defaultShutdownDelaySeconds}
        submitting={confirmSubmitting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmPower}
      />

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl border px-4 py-3 text-sm font-medium shadow-lg transition-opacity ${
            toast.tone === 'error'
              ? 'border-red-200 bg-red-700 text-white'
              : toast.tone === 'success'
              ? 'border-slate-800 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
