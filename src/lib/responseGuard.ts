import type {
  ActivityLogEntry,
  AppSettings,
  ComputerDevice,
  DashboardSummary,
  PowerSchedule,
} from '../shared/types.ts';

export class BackendUnavailableError extends Error {
  public readonly reason: 'non_json' | 'invalid_payload' | 'network';

  constructor(message: string, reason: 'non_json' | 'invalid_payload' | 'network') {
    super(message);
    this.name = 'BackendUnavailableError';
    this.reason = reason;
  }
}

export interface ValidBootstrapPayload {
  devices: ComputerDevice[];
  schedules: PowerSchedule[];
  logs: ActivityLogEntry[];
  settings: AppSettings;
  summary: DashboardSummary;
}

export function isJsonContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  const lowered = contentType.toLowerCase();
  return lowered.includes('application/json') || lowered.includes('+json');
}

export function isValidBootstrapPayload(value: unknown): value is ValidBootstrapPayload {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    Array.isArray(v.devices) &&
    Array.isArray(v.schedules) &&
    Array.isArray(v.logs) &&
    Boolean(v.settings) &&
    typeof v.settings === 'object' &&
    Boolean(v.summary) &&
    typeof v.summary === 'object'
  );
}

export async function parseJsonResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type');
  if (!isJsonContentType(contentType)) {
    throw new BackendUnavailableError(
      'Server mengembalikan respons non-JSON (kemungkinan hosting statis tanpa backend API).',
      'non_json'
    );
  }

  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    throw new BackendUnavailableError(
      'Respons JSON dari server tidak dapat diurai.',
      'invalid_payload'
    );
  }

  if (!res.ok) {
    const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const err = new Error(
      typeof obj.error === 'string' && obj.error ? obj.error : `Permintaan gagal (${res.status})`
    ) as Error & {
      fields?: Record<string, string>;
      status?: number;
    };
    if (obj.fields && typeof obj.fields === 'object') {
      err.fields = obj.fields as Record<string, string>;
    }
    err.status = res.status;
    throw err;
  }

  return payload as T;
}
