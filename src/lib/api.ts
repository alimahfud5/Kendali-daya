import type {
  ActivityLogEntry,
  AppSettings,
  ComputerDevice,
  DashboardSummary,
  PowerAction,
  PowerSchedule,
  ScheduleDay,
} from '../shared/types';
import type { DeviceFormInput } from '../shared/validation';

export interface BootstrapResponse {
  devices: ComputerDevice[];
  schedules: PowerSchedule[];
  logs: ActivityLogEntry[];
  settings: AppSettings;
  summary: DashboardSummary;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(payload?.error || `Permintaan gagal (${res.status})`) as Error & {
      fields?: Record<string, string>;
      status?: number;
    };
    err.fields = payload?.fields;
    err.status = res.status;
    throw err;
  }
  return payload as T;
}

export const api = {
  bootstrap: () => requestJson<BootstrapResponse>('/api/bootstrap'),

  createDevice: (input: DeviceFormInput) =>
    requestJson<{ device: ComputerDevice }>('/api/devices', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateDevice: (id: string, input: Partial<DeviceFormInput>) =>
    requestJson<{ device: ComputerDevice }>(`/api/devices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  deleteDevice: (id: string) =>
    requestJson<{ ok: boolean; id: string }>(`/api/devices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  sendPowerAction: (id: string, action: PowerAction, delaySeconds = 0) =>
    requestJson<{
      ok: boolean;
      device: ComputerDevice;
      log: ActivityLogEntry;
      magicPacketHex?: string;
    }>(`/api/devices/${encodeURIComponent(id)}/power`, {
      method: 'POST',
      body: JSON.stringify({ action, delaySeconds }),
    }),

  sendBatchPowerAction: (deviceIds: string[], action: PowerAction, delaySeconds = 0) =>
    requestJson<{
      ok: boolean;
      succeeded: number;
      failed: number;
      devices: ComputerDevice[];
    }>('/api/devices/batch-power', {
      method: 'POST',
      body: JSON.stringify({ deviceIds, action, delaySeconds }),
    }),

  generateAgentToken: (id: string) =>
    requestJson<{ token: string; preview: string; device: ComputerDevice }>(
      `/api/devices/${encodeURIComponent(id)}/agent-token`,
      { method: 'POST' }
    ),

  createSchedule: (input: {
    name: string;
    action: 'wake' | 'shutdown' | 'sleep' | 'reboot';
    time: string;
    days: ScheduleDay[];
    targetType: 'all' | 'group' | 'device';
    targetValue: string;
  }) =>
    requestJson<{ schedule: PowerSchedule }>('/api/schedules', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  toggleSchedule: (id: string, enabled: boolean) =>
    requestJson<{ schedule: PowerSchedule }>(`/api/schedules/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  deleteSchedule: (id: string) =>
    requestJson<{ ok: boolean; id: string }>(`/api/schedules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  clearLogs: () =>
    requestJson<{ ok: boolean }>('/api/logs', {
      method: 'DELETE',
    }),

  updateSettings: (settings: Partial<AppSettings>) =>
    requestJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),
};
