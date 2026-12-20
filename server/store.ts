import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ActivityLogEntry,
  AppSettings,
  ComputerDevice,
  PowerSchedule,
  QueuedAgentCommand,
} from '../src/shared/types.ts';

export interface StoredDevice extends ComputerDevice {
  agentTokenHash: string | null;
}

export interface StoreData {
  devices: StoredDevice[];
  logs: ActivityLogEntry[];
  schedules: PowerSchedule[];
  commands: QueuedAgentCommand[];
  settings: AppSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

function minutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}

function hoursAgo(hrs: number): string {
  return new Date(Date.now() - hrs * 3600_000).toISOString();
}

export function hashAgentToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function verifyAgentToken(provided: string, expectedHash: string | null): boolean {
  if (!expectedHash || !provided) return false;
  const providedBuf = Buffer.from(hashAgentToken(provided), 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function createAgentToken(): { raw: string; hash: string; preview: string } {
  const raw = `kd_${crypto.randomBytes(20).toString('hex')}`;
  const hash = hashAgentToken(raw);
  const preview = `${raw.slice(0, 7)}…${raw.slice(-4)}`;
  return { raw, hash, preview };
}

export function toPublicDevice(device: StoredDevice): ComputerDevice {
  const { agentTokenHash: _hidden, ...pub } = device;
  return pub;
}

function createInitialData(): StoreData {
  const devices: StoredDevice[] = [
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
      agentTokenHash: null,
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
      agentTokenHash: null,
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
      agentTokenHash: null,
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
      agentTokenHash: null,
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
      agentTokenHash: null,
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
      agentTokenHash: null,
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
    logs,
    schedules,
    commands: [],
    settings: {
      defaultWolPort: 9,
      defaultBroadcastAddress: '192.168.1.255',
      defaultShutdownDelaySeconds: 10,
      lanWolEnabled: process.env.ALLOW_LAN_WOL === 'true',
      publicServerUrl: process.env.APP_URL || '',
    },
  };
}

class JsonStore {
  private data: StoreData;

  constructor() {
    this.data = this.load();
  }

  private ensureDir(): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  private load(): StoreData {
    this.ensureDir();
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createInitialData();
      this.writeAtomically(initial);
      return initial;
    }
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      const initial = createInitialData();
      return {
        devices: Array.isArray(parsed.devices) ? parsed.devices : initial.devices,
        logs: Array.isArray(parsed.logs) ? parsed.logs : initial.logs,
        schedules: Array.isArray(parsed.schedules) ? parsed.schedules : initial.schedules,
        commands: Array.isArray(parsed.commands) ? parsed.commands : [],
        settings: {
          ...initial.settings,
          ...(parsed.settings || {}),
          lanWolEnabled: process.env.ALLOW_LAN_WOL === 'true' || Boolean(parsed.settings?.lanWolEnabled),
        },
      };
    } catch {
      const initial = createInitialData();
      this.writeAtomically(initial);
      return initial;
    }
  }

  private writeAtomically(data: StoreData): void {
    this.ensureDir();
    const tmpPath = path.resolve(DATA_DIR, `store.${process.pid}.tmp`);
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  }

  public get(): StoreData {
    return this.data;
  }

  public save(): void {
    this.writeAtomically(this.data);
  }

  public addLog(entry: Omit<ActivityLogEntry, 'id' | 'createdAt'>): ActivityLogEntry {
    const item: ActivityLogEntry = {
      ...entry,
      id: `log-${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.data.logs.unshift(item);
    if (this.data.logs.length > 250) {
      this.data.logs = this.data.logs.slice(0, 250);
    }
    this.save();
    return item;
  }
}

export const store = new JsonStore();
