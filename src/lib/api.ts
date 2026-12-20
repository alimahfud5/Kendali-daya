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
import { localStoreApi } from './localStore';
import {
  BackendUnavailableError,
  isValidBootstrapPayload,
  parseJsonResponse,
} from './responseGuard';

export type BackendMode = 'server' | 'local';

export interface BootstrapResponse {
  devices: ComputerDevice[];
  schedules: PowerSchedule[];
  logs: ActivityLogEntry[];
  settings: AppSettings;
  summary: DashboardSummary;
  backendMode: BackendMode;
}

let activeMode: BackendMode = 'server';

export function getBackendMode(): BackendMode {
  return activeMode;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
      ...options,
    });
  } catch {
    throw new BackendUnavailableError('Tidak dapat terhubung ke server API.', 'network');
  }
  return parseJsonResponse<T>(res);
}

async function withFallback<T>(
  serverCall: () => Promise<T>,
  localCall: () => Promise<T>
): Promise<T> {
  if (activeMode === 'local') {
    return localCall();
  }
  try {
    return await serverCall();
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      activeMode = 'local';
      return localCall();
    }
    throw err;
  }
}

export const api = {
  bootstrap: async (): Promise<BootstrapResponse> => {
    if (activeMode === 'local') {
      const localData = await localStoreApi.bootstrap();
      return { ...localData, backendMode: 'local' };
    }
    try {
      const payload = await requestJson<unknown>('/api/bootstrap');
      if (!isValidBootstrapPayload(payload)) {
        throw new BackendUnavailableError(
          'Struktur data /api/bootstrap tidak valid.',
          'invalid_payload'
        );
      }
      activeMode = 'server';
      return { ...payload, backendMode: 'server' };
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        activeMode = 'local';
        const localData = await localStoreApi.bootstrap();
        return { ...localData, backendMode: 'local' };
      }
      throw err;
    }
  },

  createDevice: (input: DeviceFormInput) =>
    withFallback(
      () =>
        requestJson<{ device: ComputerDevice }>('/api/devices', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      () => localStoreApi.createDevice(input)
    ),

  updateDevice: (id: string, input: Partial<DeviceFormInput>) =>
    withFallback(
      () =>
        requestJson<{ device: ComputerDevice }>(`/api/devices/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(input),
        }),
      () => localStoreApi.updateDevice(id, input)
    ),

  deleteDevice: (id: string) =>
    withFallback(
      () =>
        requestJson<{ ok: boolean; id: string }>(`/api/devices/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
      () => localStoreApi.deleteDevice(id)
    ),

  sendPowerAction: (id: string, action: PowerAction, delaySeconds = 0) =>
    withFallback(
      () =>
        requestJson<{
          ok: boolean;
          device: ComputerDevice;
          log: ActivityLogEntry;
          magicPacketHex?: string;
        }>(`/api/devices/${encodeURIComponent(id)}/power`, {
          method: 'POST',
          body: JSON.stringify({ action, delaySeconds }),
        }),
      () => localStoreApi.sendPowerAction(id, action, delaySeconds)
    ),

  sendBatchPowerAction: (deviceIds: string[], action: PowerAction, delaySeconds = 0) =>
    withFallback(
      () =>
        requestJson<{
          ok: boolean;
          succeeded: number;
          failed: number;
          devices: ComputerDevice[];
        }>('/api/devices/batch-power', {
          method: 'POST',
          body: JSON.stringify({ deviceIds, action, delaySeconds }),
        }),
      () => localStoreApi.sendBatchPowerAction(deviceIds, action, delaySeconds)
    ),

  generateAgentToken: (id: string) =>
    withFallback(
      () =>
        requestJson<{ token: string; preview: string; device: ComputerDevice }>(
          `/api/devices/${encodeURIComponent(id)}/agent-token`,
          { method: 'POST' }
        ),
      () => localStoreApi.generateAgentToken(id)
    ),

  createSchedule: (input: {
    name: string;
    action: 'wake' | 'shutdown' | 'sleep' | 'reboot';
    time: string;
    days: ScheduleDay[];
    targetType: 'all' | 'group' | 'device';
    targetValue: string;
  }) =>
    withFallback(
      () =>
        requestJson<{ schedule: PowerSchedule }>('/api/schedules', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      () => localStoreApi.createSchedule(input)
    ),

  toggleSchedule: (id: string, enabled: boolean) =>
    withFallback(
      () =>
        requestJson<{ schedule: PowerSchedule }>(`/api/schedules/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled }),
        }),
      () => localStoreApi.toggleSchedule(id, enabled)
    ),

  deleteSchedule: (id: string) =>
    withFallback(
      () =>
        requestJson<{ ok: boolean; id: string }>(`/api/schedules/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
      () => localStoreApi.deleteSchedule(id)
    ),

  clearLogs: () =>
    withFallback(
      () =>
        requestJson<{ ok: boolean }>('/api/logs', {
          method: 'DELETE',
        }),
      () => localStoreApi.clearLogs()
    ),

  updateSettings: (settings: Partial<AppSettings>) =>
    withFallback(
      () =>
        requestJson<{ settings: AppSettings }>('/api/settings', {
          method: 'PATCH',
          body: JSON.stringify(settings),
        }),
      () => localStoreApi.updateSettings(settings)
    ),
};
