import type { ComputerDevice, DashboardSummary, DeviceGroup, OperatingSystem, PowerAction, PowerState } from './types.ts';
import { isValidIpv4, isValidWolPort, normalizeMacAddress } from './wol.ts';

export interface DeviceFormInput {
  name: string;
  hostname?: string;
  macAddress: string;
  ipAddress: string;
  broadcastAddress: string;
  wolPort: number;
  os: OperatingSystem;
  group: DeviceGroup;
  location: string;
  description?: string;
  connectionMode?: 'demo' | 'agent' | 'lan_direct';
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  normalized?: DeviceFormInput;
}

const VALID_OS: OperatingSystem[] = ['Windows', 'Linux', 'macOS'];
const VALID_GROUPS: DeviceGroup[] = ['Kantor', 'Lab & Desain', 'Server', 'Operasional', 'Pribadi'];

export function validateDeviceInput(input: Partial<DeviceFormInput>): ValidationResult {
  const errors: Record<string, string> = {};

  const name = (input.name ?? '').trim();
  if (!name || name.length < 2) {
    errors.name = 'Nama komputer minimal 2 karakter.';
  } else if (name.length > 60) {
    errors.name = 'Nama komputer maksimal 60 karakter.';
  }

  const macRaw = (input.macAddress ?? '').trim();
  const normalizedMac = normalizeMacAddress(macRaw);
  if (!normalizedMac) {
    errors.macAddress = 'Format MAC tidak valid. Contoh: A4:BB:6D:12:34:56';
  }

  const ip = (input.ipAddress ?? '').trim();
  if (!isValidIpv4(ip)) {
    errors.ipAddress = 'Alamat IPv4 tidak valid. Contoh: 192.168.1.25';
  }

  const broadcast = (input.broadcastAddress ?? '').trim() || '255.255.255.255';
  if (!isValidIpv4(broadcast)) {
    errors.broadcastAddress = 'Alamat broadcast tidak valid. Contoh: 192.168.1.255';
  }

  const port = Number(input.wolPort ?? 9);
  if (!isValidWolPort(port)) {
    errors.wolPort = 'Port UDP harus antara 1 sampai 65535 (umumnya 9 atau 7).';
  }

  const os = input.os && VALID_OS.includes(input.os) ? input.os : 'Windows';
  const group = input.group && VALID_GROUPS.includes(input.group) ? input.group : 'Kantor';
  const location = (input.location ?? '').trim();
  if (!location) {
    errors.location = 'Lokasi perangkat wajib diisi.';
  }

  const hostname = (input.hostname ?? '').trim() || name.toUpperCase().replace(/[^A-Z0-9\-]/g, '-');
  const description = (input.description ?? '').trim();
  const connectionMode =
    input.connectionMode === 'agent' || input.connectionMode === 'lan_direct'
      ? input.connectionMode
      : 'demo';

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    normalized: {
      name,
      hostname,
      macAddress: normalizedMac!,
      ipAddress: ip,
      broadcastAddress: broadcast,
      wolPort: port,
      os,
      group,
      location,
      description,
      connectionMode,
    },
  };
}

export function canPerformAction(state: PowerState, action: PowerAction): boolean {
  if (action === 'cancel') {
    return state === 'shutting_down' || state === 'rebooting' || state === 'booting';
  }
  if (action === 'wake') {
    return state === 'offline' || state === 'sleep';
  }
  // shutdown, force_shutdown, reboot, sleep
  return state === 'online' || state === 'sleep' || (action === 'force_shutdown' && state === 'shutting_down');
}

export function computeDashboardSummary(devices: ComputerDevice[], activeSchedules: number): DashboardSummary {
  let online = 0;
  let offline = 0;
  let sleep = 0;
  let transitioning = 0;
  let agentsPaired = 0;

  for (const d of devices) {
    if (d.agentPaired) agentsPaired++;
    if (d.powerState === 'online') online++;
    else if (d.powerState === 'offline') offline++;
    else if (d.powerState === 'sleep') sleep++;
    else transitioning++;
  }

  return {
    total: devices.length,
    online,
    offline,
    sleep,
    transitioning,
    agentsPaired,
    activeSchedules,
  };
}

export function getPowerStateLabel(state: PowerState): string {
  switch (state) {
    case 'online':
      return 'Nyala';
    case 'offline':
      return 'Mati';
    case 'sleep':
      return 'Tidur';
    case 'booting':
      return 'Menyalakan';
    case 'shutting_down':
      return 'Mematikan';
    case 'rebooting':
      return 'Memulai ulang';
  }
}

export function getPowerActionLabel(action: PowerAction): string {
  switch (action) {
    case 'wake':
      return 'Hidupkan';
    case 'shutdown':
      return 'Matikan';
    case 'force_shutdown':
      return 'Paksa Mati';
    case 'reboot':
      return 'Mulai Ulang';
    case 'sleep':
      return 'Tidur';
    case 'cancel':
      return 'Batalkan';
  }
}

export function isValidScheduleTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time.trim());
}
