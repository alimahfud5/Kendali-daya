export type PowerState = 'online' | 'offline' | 'sleep' | 'booting' | 'shutting_down' | 'rebooting';

export type PowerAction = 'wake' | 'shutdown' | 'force_shutdown' | 'reboot' | 'sleep' | 'cancel';

export type OperatingSystem = 'Windows' | 'Linux' | 'macOS';

export type DeviceConnectionMode = 'demo' | 'agent' | 'lan_direct';

export type DeviceGroup = 'Kantor' | 'Lab & Desain' | 'Server' | 'Operasional' | 'Pribadi';

export interface ComputerDevice {
  id: string;
  name: string;
  hostname: string;
  macAddress: string;
  ipAddress: string;
  broadcastAddress: string;
  wolPort: number;
  os: OperatingSystem;
  group: DeviceGroup;
  location: string;
  description: string;
  powerState: PowerState;
  connectionMode: DeviceConnectionMode;
  agentPaired: boolean;
  agentTokenPreview: string | null;
  lastHeartbeatAt: string | null;
  lastPowerChangeAt: string;
  uptimeSeconds: number;
  pendingAction: PowerAction | null;
  pendingTargetAt: string | null;
  wolPacketCount: number;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  deviceId: string | null;
  deviceName: string;
  action: PowerAction | 'create_device' | 'update_device' | 'delete_device' | 'schedule_triggered';
  mode: DeviceConnectionMode | 'system';
  status: 'berhasil' | 'antre' | 'proses' | 'gagal' | 'dibatalkan';
  message: string;
  magicPacketHex?: string;
  targetAddress?: string;
  createdAt: string;
}

export type ScheduleDay = 'Sen' | 'Sel' | 'Rab' | 'Kam' | 'Jum' | 'Sab' | 'Min';

export interface PowerSchedule {
  id: string;
  name: string;
  action: 'wake' | 'shutdown' | 'sleep' | 'reboot';
  time: string; // HH:mm
  days: ScheduleDay[];
  targetType: 'all' | 'group' | 'device';
  targetValue: string;
  enabled: boolean;
  lastRunAt: string | null;
  createdAt: string;
}

export interface QueuedAgentCommand {
  id: string;
  deviceId: string;
  action: PowerAction;
  delaySeconds: number;
  targetMac?: string;
  targetBroadcast?: string;
  targetPort?: number;
  createdAt: string;
  status: 'pending' | 'dispatched' | 'completed' | 'failed';
}

export interface AppSettings {
  defaultWolPort: number;
  defaultBroadcastAddress: string;
  defaultShutdownDelaySeconds: number;
  lanWolEnabled: boolean;
  publicServerUrl: string;
}

export interface DashboardSummary {
  total: number;
  online: number;
  offline: number;
  sleep: number;
  transitioning: number;
  agentsPaired: number;
  activeSchedules: number;
}
