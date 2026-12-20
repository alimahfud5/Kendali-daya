import type {
  ActivityLogEntry,
  AppSettings,
  ComputerDevice,
  DashboardSummary,
  PowerAction,
  PowerSchedule,
  ScheduleDay,
} from '../shared/types.ts';
import {
  canPerformAction,
  computeDashboardSummary,
  isValidScheduleTime,
  validateDeviceInput,
  type DeviceFormInput,
} from '../shared/validation.ts';
import { buildMagicPacketBytes, formatMagicPacketHex } from '../shared/wol.ts';

export const LOCAL_STORE_KEY = 'kendalidaya_local_store_v1';

interface LocalStoreData {
  devices: ComputerDevice[];
  schedules: PowerSchedule[];
  logs: ActivityLogEntry[];
  settings: AppSettings;
}

export interface LocalBootstrapResult {
  devices: ComputerDevice[];
  schedules: PowerSchedule[];
  logs: ActivityLogEntry[];
  settings: AppSettings;
  summary: DashboardSummary;
}

const VALID_DAYS: ScheduleDay[] = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const VALID_SCHEDULE_ACTIONS: Array<PowerSchedule['action']> = ['wake', 'shutdown', 'sleep', 'reboot'];

function minutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}

function hoursAgo(hrs: number): string {
  return new Date(Date.now() - hrs * 3600_000).toISOString();
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Browser tidak mendukung generator acak kriptografis.');
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function createHttpError(message: string, status = 400, fields?: Record<string, string>) {
  const err = new Error(message) as Error & {
    fields?: Record<string, string>;
    status?: number;
  };
  err.status = status;
  if (fields) err.fields = fields;
  return err;
}

function createInitialLocalData(): LocalStoreData {
  const devices: ComputerDevice[] = [
    {
      id: 'pc-kasir-01',
      name: 'PC Kasir Utama',
      hostname: 'KASIR-01',
      macAddress: 'A4:BB:6D:18:4C:01',
      ipAddress: '192.168.1.101',
      broadcastAddress: '192.168.1.255',
      wolPort: 9,
      os: 'Windows',
      group: 'Operasional',
      location: 'Lantai 1 · Meja Kasir',
      description: 'Terminal kasir utama dengan printer struk thermal.',
      powerState: 'online',
      connectionMode: 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      lastHeartbeatAt: minutesAgo(1),
      lastPowerChangeAt: hoursAgo(6),
      uptimeSeconds: 21840,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 14,
      createdAt: hoursAgo(720),
    },
    {
      id: 'pc-desain-02',
      name: 'Workstation Desain',
      hostname: 'DESAIN-WS02',
      macAddress: 'D8:CB:8A:4F:92:14',
      ipAddress: '192.168.1.114',
      broadcastAddress: '192.168.1.255',
      wolPort: 9,
      os: 'Windows',
      group: 'Lab & Desain',
      location: 'Lantai 2 · Studio Kreatif',
      description: 'PC rendering grafis & video editing.',
      powerState: 'offline',
      connectionMode: 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      lastHeartbeatAt: hoursAgo(12),
      lastPowerChangeAt: hoursAgo(12),
      uptimeSeconds: 0,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 29,
      createdAt: hoursAgo(680),
    },
    {
      id: 'srv-arsip-01',
      name: 'Server Arsip Lokal',
      hostname: 'SRV-ARSIP',
      macAddress: '00:1B:21:88:3E:40',
      ipAddress: '192.168.1.10',
      broadcastAddress: '192.168.1.255',
      wolPort: 9,
      os: 'Linux',
      group: 'Server',
      location: 'Ruang Server · Rak A',
      description: 'NAS & cadangan dokumen harian (Ubuntu Server).',
      powerState: 'online',
      connectionMode: 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      lastHeartbeatAt: minutesAgo(1),
      lastPowerChangeAt: hoursAgo(96),
      uptimeSeconds: 345900,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 5,
      createdAt: hoursAgo(1200),
    },
    {
      id: 'pc-resepsionis',
      name: 'PC Resepsionis',
      hostname: 'RESEP-01',
      macAddress: 'B4:2E:99:11:7A:88',
      ipAddress: '192.168.1.105',
      broadcastAddress: '192.168.1.255',
      wolPort: 9,
      os: 'Windows',
      group: 'Kantor',
      location: 'Lobi Utama',
      description: 'Pencatatan tamu & jadwal ruang rapat.',
      powerState: 'sleep',
      connectionMode: 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      lastHeartbeatAt: minutesAgo(28),
      lastPowerChangeAt: minutesAgo(28),
      uptimeSeconds: 14200,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 19,
      createdAt: hoursAgo(500),
    },
    {
      id: 'pc-rapat-01',
      name: 'PC Ruang Rapat A',
      hostname: 'RAPAT-A',
      macAddress: '7C:10:C9:5D:22:09',
      ipAddress: '192.168.1.121',
      broadcastAddress: '192.168.1.255',
      wolPort: 9,
      os: 'macOS',
      group: 'Kantor',
      location: 'Lantai 2 · Ruang Rapat A',
      description: 'Mac mini presentasi & konferensi video.',
      powerState: 'offline',
      connectionMode: 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      lastHeartbeatAt: hoursAgo(20),
      lastPowerChangeAt: hoursAgo(20),
      uptimeSeconds: 0,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 11,
      createdAt: hoursAgo(420),
    },
    {
      id: 'pc-admin-gudang',
      name: 'PC Admin Gudang',
      hostname: 'GUDANG-01',
      macAddress: '4C:CC:6A:90:15:E3',
      ipAddress: '192.168.1.132',
      broadcastAddress: '192.168.1.255',
      wolPort: 9,
      os: 'Linux',
      group: 'Operasional',
      location: 'Area Gudang Belakang',
      description: 'Inventaris stok barang & label pengiriman.',
      powerState: 'online',
      connectionMode: 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      lastHeartbeatAt: minutesAgo(2),
      lastPowerChangeAt: hoursAgo(4),
      uptimeSeconds: 14820,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 8,
      createdAt: hoursAgo(390),
    },
  ];

  const schedules: PowerSchedule[] = [
    {
      id: 'sch-morning-wake',
      name: 'Nyalakan PC Operasional Pagi',
      action: 'wake',
      time: '07:45',
      days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'],
      targetType: 'group',
      targetValue: 'Operasional',
      enabled: true,
      lastRunAt: hoursAgo(23),
      createdAt: hoursAgo(300),
    },
    {
      id: 'sch-evening-off',
      name: 'Matikan Otomatis Area Kantor',
      action: 'shutdown',
      time: '18:30',
      days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'],
      targetType: 'group',
      targetValue: 'Kantor',
      enabled: true,
      lastRunAt: hoursAgo(13),
      createdAt: hoursAgo(300),
    },
    {
      id: 'sch-weekend-sleep',
      name: 'Tidurkan Workstation Akhir Pekan',
      action: 'sleep',
      time: '21:00',
      days: ['Sab', 'Min'],
      targetType: 'device',
      targetValue: 'pc-desain-02',
      enabled: false,
      lastRunAt: null,
      createdAt: hoursAgo(180),
    },
  ];

  const logs: ActivityLogEntry[] = [
    {
      id: 'log-seed-1',
      deviceId: 'pc-kasir-01',
      deviceName: 'PC Kasir Utama',
      action: 'wake',
      mode: 'demo',
      status: 'berhasil',
      message: 'Paket Wake-on-LAN (102 byte) disimulasikan ke 192.168.1.255:9',
      magicPacketHex: 'FF FF FF FF FF FF A4 BB 6D 18 4C 01',
      targetAddress: '192.168.1.255:9',
      createdAt: hoursAgo(6),
    },
    {
      id: 'log-seed-2',
      deviceId: 'pc-desain-02',
      deviceName: 'Workstation Desain',
      action: 'shutdown',
      mode: 'demo',
      status: 'berhasil',
      message: 'Perintah matikan normal dijalankan setelah jeda 10 detik.',
      targetAddress: '192.168.1.114',
      createdAt: hoursAgo(12),
    },
    {
      id: 'log-seed-3',
      deviceId: 'pc-resepsionis',
      deviceName: 'PC Resepsionis',
      action: 'sleep',
      mode: 'demo',
      status: 'berhasil',
      message: 'Perangkat masuk ke mode tidur hemat daya.',
      targetAddress: '192.168.1.105',
      createdAt: minutesAgo(28),
    },
  ];

  return {
    devices,
    schedules,
    logs,
    settings: {
      defaultWolPort: 9,
      defaultBroadcastAddress: '192.168.1.255',
      defaultShutdownDelaySeconds: 10,
      lanWolEnabled: false,
      publicServerUrl: '',
    },
  };
}

let memoryFallback: LocalStoreData | null = null;

function readStorage(): LocalStoreData {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(LOCAL_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
        const initial = createInitialLocalData();
        return {
          devices: Array.isArray(parsed.devices) ? parsed.devices : initial.devices,
          schedules: Array.isArray(parsed.schedules) ? parsed.schedules : initial.schedules,
          logs: Array.isArray(parsed.logs) ? parsed.logs : initial.logs,
          settings: {
            ...initial.settings,
            ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}),
            lanWolEnabled: false,
          },
        };
      }
      const initial = createInitialLocalData();
      window.localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(initial));
      return initial;
    }
  } catch {
    // Fallback to in-memory store if localStorage is blocked or corrupted
  }
  if (!memoryFallback) {
    memoryFallback = createInitialLocalData();
  }
  return memoryFallback;
}

function writeStorage(data: LocalStoreData): void {
  memoryFallback = data;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
    }
  } catch {
    // Ignore quota / private-browsing storage errors
  }
}

function appendLog(
  data: LocalStoreData,
  entry: Omit<ActivityLogEntry, 'id' | 'createdAt'>
): ActivityLogEntry {
  const item: ActivityLogEntry = {
    ...entry,
    id: `log-${randomHex(6)}`,
    createdAt: new Date().toISOString(),
  };
  data.logs.unshift(item);
  if (data.logs.length > 250) {
    data.logs = data.logs.slice(0, 250);
  }
  return item;
}

/**
 * Resolves any completed booting/shutting_down/rebooting transitions whose target time has passed.
 * Persisting pendingTargetAt lets transitions finish reliably across reloads.
 */
function resolveDueTransitions(data: LocalStoreData): boolean {
  const now = Date.now();
  let changed = false;

  for (const device of data.devices) {
    if (!device.pendingTargetAt) continue;
    const dueAt = Date.parse(device.pendingTargetAt);
    if (!Number.isFinite(dueAt) || now < dueAt) continue;

    if (device.powerState === 'booting') {
      device.powerState = 'online';
      device.uptimeSeconds = 1;
      device.lastHeartbeatAt = new Date().toISOString();
      device.lastPowerChangeAt = new Date().toISOString();
      device.pendingAction = null;
      device.pendingTargetAt = null;
      appendLog(data, {
        deviceId: device.id,
        deviceName: device.name,
        action: 'wake',
        mode: 'demo',
        status: 'berhasil',
        message: `${device.name} selesai menyala (simulasi lokal browser).`,
        targetAddress: `${device.broadcastAddress}:${device.wolPort}`,
      });
      changed = true;
    } else if (device.powerState === 'shutting_down') {
      const wasForced = device.pendingAction === 'force_shutdown';
      device.powerState = 'offline';
      device.uptimeSeconds = 0;
      device.lastPowerChangeAt = new Date().toISOString();
      device.pendingAction = null;
      device.pendingTargetAt = null;
      appendLog(data, {
        deviceId: device.id,
        deviceName: device.name,
        action: wasForced ? 'force_shutdown' : 'shutdown',
        mode: 'demo',
        status: 'berhasil',
        message: `${device.name} telah dimatikan (simulasi lokal browser).`,
        targetAddress: device.ipAddress,
      });
      changed = true;
    } else if (device.powerState === 'rebooting') {
      device.powerState = 'online';
      device.uptimeSeconds = 1;
      device.lastHeartbeatAt = new Date().toISOString();
      device.lastPowerChangeAt = new Date().toISOString();
      device.pendingAction = null;
      device.pendingTargetAt = null;
      appendLog(data, {
        deviceId: device.id,
        deviceName: device.name,
        action: 'reboot',
        mode: 'demo',
        status: 'berhasil',
        message: `${device.name} selesai dimulai ulang (simulasi lokal browser).`,
        targetAddress: device.ipAddress,
      });
      changed = true;
    }
  }

  return changed;
}

function dispatchLocalPowerAction(
  data: LocalStoreData,
  device: ComputerDevice,
  action: PowerAction,
  delaySeconds = 0
): { log: ActivityLogEntry; magicPacketHex?: string } {
  const safeDelay = Math.max(0, Math.min(300, Math.round(Number(delaySeconds) || 0)));

  if (!canPerformAction(device.powerState, action)) {
    throw createHttpError(
      `Aksi "${action}" tidak dapat dijalankan saat komputer berstatus "${device.powerState}".`,
      409
    );
  }

  if (action === 'cancel') {
    const prevAction = device.pendingAction;
    if (device.powerState === 'booting') {
      device.powerState = 'offline';
    } else {
      device.powerState = 'online';
    }
    device.pendingAction = null;
    device.pendingTargetAt = null;
    device.lastPowerChangeAt = new Date().toISOString();
    const log = appendLog(data, {
      deviceId: device.id,
      deviceName: device.name,
      action: 'cancel',
      mode: 'demo',
      status: 'dibatalkan',
      message: `Transisi daya (${prevAction || 'tertunda'}) pada ${device.name} dibatalkan.`,
      targetAddress: device.ipAddress,
    });
    return { log };
  }

  if (action === 'wake') {
    const packetBytes = buildMagicPacketBytes(device.macAddress);
    const fullHex = formatMagicPacketHex(packetBytes, false);
    const previewHex = formatMagicPacketHex(packetBytes, true);
    const durationMs = 2600;
    device.powerState = 'booting';
    device.pendingAction = 'wake';
    device.pendingTargetAt = new Date(Date.now() + durationMs).toISOString();
    device.lastPowerChangeAt = new Date().toISOString();
    device.wolPacketCount += 1;

    const log = appendLog(data, {
      deviceId: device.id,
      deviceName: device.name,
      action: 'wake',
      mode: 'demo',
      status: 'proses',
      message: `Magic Packet (102 byte) disimulasikan ke ${device.broadcastAddress}:${device.wolPort} (mode lokal browser).`,
      magicPacketHex: previewHex,
      targetAddress: `${device.broadcastAddress}:${device.wolPort}`,
    });
    return { log, magicPacketHex: fullHex };
  }

  if (action === 'sleep') {
    device.powerState = 'sleep';
    device.pendingAction = null;
    device.pendingTargetAt = null;
    device.lastPowerChangeAt = new Date().toISOString();
    const log = appendLog(data, {
      deviceId: device.id,
      deviceName: device.name,
      action: 'sleep',
      mode: 'demo',
      status: 'berhasil',
      message: `${device.name} masuk ke mode tidur hemat daya (simulasi lokal browser).`,
      targetAddress: device.ipAddress,
    });
    return { log };
  }

  if (action === 'reboot') {
    const durationMs = Math.max(2800, safeDelay * 1000);
    device.powerState = 'rebooting';
    device.pendingAction = 'reboot';
    device.pendingTargetAt = new Date(Date.now() + durationMs).toISOString();
    device.lastPowerChangeAt = new Date().toISOString();
    const log = appendLog(data, {
      deviceId: device.id,
      deviceName: device.name,
      action: 'reboot',
      mode: 'demo',
      status: 'proses',
      message: `Perintah mulai ulang dijadwalkan (${safeDelay} detik, simulasi lokal browser).`,
      targetAddress: device.ipAddress,
    });
    return { log };
  }

  // shutdown or force_shutdown
  const durationMs = action === 'force_shutdown' ? 1400 : Math.max(2200, Math.min(8000, safeDelay * 1000 || 2200));
  device.powerState = 'shutting_down';
  device.pendingAction = action;
  device.pendingTargetAt = new Date(Date.now() + durationMs).toISOString();
  device.lastPowerChangeAt = new Date().toISOString();
  const log = appendLog(data, {
    deviceId: device.id,
    deviceName: device.name,
    action,
    mode: 'demo',
    status: 'proses',
    message:
      action === 'force_shutdown'
        ? `Perintah paksa mati dijalankan pada ${device.name} (simulasi lokal browser).`
        : `Perintah matikan normal dijalankan (jeda ${safeDelay} detik, simulasi lokal browser).`,
    targetAddress: device.ipAddress,
  });
  return { log };
}

export const localStoreApi = {
  bootstrap: async (): Promise<LocalBootstrapResult> => {
    const data = readStorage();
    if (resolveDueTransitions(data)) {
      writeStorage(data);
    }
    const activeSchedules = data.schedules.filter((s) => s.enabled).length;
    return {
      devices: data.devices,
      schedules: data.schedules,
      logs: data.logs,
      settings: data.settings,
      summary: computeDashboardSummary(data.devices, activeSchedules),
    };
  },

  createDevice: async (input: DeviceFormInput): Promise<{ device: ComputerDevice }> => {
    const validation = validateDeviceInput(input);
    if (!validation.valid || !validation.normalized) {
      throw createHttpError('Periksa kembali data perangkat.', 400, validation.errors);
    }
    const data = readStorage();
    const norm = validation.normalized;
    const now = new Date().toISOString();
    const device: ComputerDevice = {
      id: `pc-${randomHex(4)}`,
      name: norm.name,
      hostname: norm.hostname || norm.name.toUpperCase().replace(/[^A-Z0-9-]/g, '-'),
      macAddress: norm.macAddress,
      ipAddress: norm.ipAddress,
      broadcastAddress: norm.broadcastAddress,
      wolPort: norm.wolPort,
      os: norm.os,
      group: norm.group,
      location: norm.location,
      description: norm.description || '',
      powerState: 'offline',
      connectionMode: 'demo',
      agentPaired: false,
      agentTokenPreview: null,
      lastHeartbeatAt: null,
      lastPowerChangeAt: now,
      uptimeSeconds: 0,
      pendingAction: null,
      pendingTargetAt: null,
      wolPacketCount: 0,
      createdAt: now,
    };
    data.devices.unshift(device);
    appendLog(data, {
      deviceId: device.id,
      deviceName: device.name,
      action: 'create_device',
      mode: 'system',
      status: 'berhasil',
      message: `Perangkat baru ditambahkan ke penyimpanan browser (${device.ipAddress}).`,
      targetAddress: device.ipAddress,
    });
    writeStorage(data);
    return { device };
  },

  updateDevice: async (id: string, input: Partial<DeviceFormInput>): Promise<{ device: ComputerDevice }> => {
    const data = readStorage();
    const device = data.devices.find((d) => d.id === id);
    if (!device) throw createHttpError('Perangkat tidak ditemukan.', 404);

    const merged: DeviceFormInput = {
      name: input.name ?? device.name,
      hostname: input.hostname ?? device.hostname,
      macAddress: input.macAddress ?? device.macAddress,
      ipAddress: input.ipAddress ?? device.ipAddress,
      broadcastAddress: input.broadcastAddress ?? device.broadcastAddress,
      wolPort: input.wolPort ?? device.wolPort,
      os: input.os ?? device.os,
      group: input.group ?? device.group,
      location: input.location ?? device.location,
      description: input.description ?? device.description,
      connectionMode: input.connectionMode ?? device.connectionMode,
    };

    const validation = validateDeviceInput(merged);
    if (!validation.valid || !validation.normalized) {
      throw createHttpError('Periksa kembali data perangkat.', 400, validation.errors);
    }

    const norm = validation.normalized;
    device.name = norm.name;
    device.hostname = norm.hostname || device.hostname;
    device.macAddress = norm.macAddress;
    device.ipAddress = norm.ipAddress;
    device.broadcastAddress = norm.broadcastAddress;
    device.wolPort = norm.wolPort;
    device.os = norm.os;
    device.group = norm.group;
    device.location = norm.location;
    device.description = norm.description || '';

    appendLog(data, {
      deviceId: device.id,
      deviceName: device.name,
      action: 'update_device',
      mode: 'system',
      status: 'berhasil',
      message: `Konfigurasi perangkat diperbarui di browser (${device.ipAddress}).`,
      targetAddress: device.ipAddress,
    });
    writeStorage(data);
    return { device };
  },

  deleteDevice: async (id: string): Promise<{ ok: boolean; id: string }> => {
    const data = readStorage();
    const idx = data.devices.findIndex((d) => d.id === id);
    if (idx === -1) throw createHttpError('Perangkat tidak ditemukan.', 404);
    const [removed] = data.devices.splice(idx, 1);
    appendLog(data, {
      deviceId: null,
      deviceName: removed.name,
      action: 'delete_device',
      mode: 'system',
      status: 'berhasil',
      message: `Perangkat "${removed.name}" dihapus dari daftar lokal.`,
    });
    writeStorage(data);
    return { ok: true, id };
  },

  sendPowerAction: async (id: string, action: PowerAction, delaySeconds = 0) => {
    const data = readStorage();
    resolveDueTransitions(data);
    const device = data.devices.find((d) => d.id === id);
    if (!device) throw createHttpError('Perangkat tidak ditemukan.', 404);
    const { log, magicPacketHex } = dispatchLocalPowerAction(data, device, action, delaySeconds);
    writeStorage(data);
    return { ok: true, device, log, magicPacketHex };
  },

  sendBatchPowerAction: async (deviceIds: string[], action: PowerAction, delaySeconds = 0) => {
    const data = readStorage();
    resolveDueTransitions(data);
    let succeeded = 0;
    let failed = 0;
    for (const id of deviceIds) {
      const device = data.devices.find((d) => d.id === id);
      if (!device) {
        failed += 1;
        continue;
      }
      try {
        dispatchLocalPowerAction(data, device, action, delaySeconds);
        succeeded += 1;
      } catch {
        failed += 1;
      }
    }
    writeStorage(data);
    return { ok: true, succeeded, failed, devices: data.devices };
  },

  generateAgentToken: async (id: string) => {
    const data = readStorage();
    const device = data.devices.find((d) => d.id === id);
    if (!device) throw createHttpError('Perangkat tidak ditemukan.', 404);
    const raw = `kd_${randomHex(20)}`;
    const preview = `${raw.slice(0, 7)}…${raw.slice(-4)}`;
    device.agentPaired = false;
    device.agentTokenPreview = preview;
    appendLog(data, {
      deviceId: device.id,
      deviceName: device.name,
      action: 'update_device',
      mode: 'system',
      status: 'berhasil',
      message: 'Token pratinjau dibuat di browser. Jalankan backend Node untuk pairing agen nyata.',
    });
    writeStorage(data);
    return { token: raw, preview, device };
  },

  createSchedule: async (input: {
    name: string;
    action: 'wake' | 'shutdown' | 'sleep' | 'reboot';
    time: string;
    days: ScheduleDay[];
    targetType: 'all' | 'group' | 'device';
    targetValue: string;
  }) => {
    const name = (input.name ?? '').trim();
    if (!name) throw createHttpError('Nama jadwal wajib diisi.');
    if (!VALID_SCHEDULE_ACTIONS.includes(input.action)) throw createHttpError('Aksi jadwal tidak valid.');
    if (!isValidScheduleTime(input.time)) throw createHttpError('Format jam harus HH:mm (contoh 07:30).');
    const days = Array.isArray(input.days) ? input.days.filter((d) => VALID_DAYS.includes(d)) : [];
    if (days.length === 0) throw createHttpError('Pilih minimal 1 hari.');

    const data = readStorage();
    const schedule: PowerSchedule = {
      id: `sch-${randomHex(4)}`,
      name,
      action: input.action,
      time: input.time.trim(),
      days,
      targetType: input.targetType,
      targetValue: input.targetValue,
      enabled: true,
      lastRunAt: null,
      createdAt: new Date().toISOString(),
    };
    data.schedules.unshift(schedule);
    writeStorage(data);
    return { schedule };
  },

  toggleSchedule: async (id: string, enabled: boolean) => {
    const data = readStorage();
    const schedule = data.schedules.find((s) => s.id === id);
    if (!schedule) throw createHttpError('Jadwal tidak ditemukan.', 404);
    schedule.enabled = Boolean(enabled);
    writeStorage(data);
    return { schedule };
  },

  deleteSchedule: async (id: string) => {
    const data = readStorage();
    const idx = data.schedules.findIndex((s) => s.id === id);
    if (idx === -1) throw createHttpError('Jadwal tidak ditemukan.', 404);
    data.schedules.splice(idx, 1);
    writeStorage(data);
    return { ok: true, id };
  },

  clearLogs: async () => {
    const data = readStorage();
    data.logs = [];
    writeStorage(data);
    return { ok: true };
  },

  updateSettings: async (next: Partial<AppSettings>) => {
    const data = readStorage();
    if (typeof next.defaultBroadcastAddress === 'string' && next.defaultBroadcastAddress.trim()) {
      data.settings.defaultBroadcastAddress = next.defaultBroadcastAddress.trim();
    }
    if (next.defaultWolPort !== undefined) {
      const p = Number(next.defaultWolPort);
      if (Number.isInteger(p) && p >= 1 && p <= 65535) data.settings.defaultWolPort = p;
    }
    if (next.defaultShutdownDelaySeconds !== undefined) {
      const d = Number(next.defaultShutdownDelaySeconds);
      if (Number.isFinite(d) && d >= 0 && d <= 300) data.settings.defaultShutdownDelaySeconds = Math.round(d);
    }
    if (typeof next.publicServerUrl === 'string') {
      data.settings.publicServerUrl = next.publicServerUrl.trim();
    }
    writeStorage(data);
    return { settings: data.settings };
  },
};
