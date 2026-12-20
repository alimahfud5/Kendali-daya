import { useState, type FormEvent } from 'react';
import { Clock, Plus, Trash2 } from 'lucide-react';
import type { ComputerDevice, DeviceGroup, PowerSchedule, ScheduleDay } from '../shared/types';
import { getPowerActionLabel } from '../shared/validation';

interface SchedulesViewProps {
  schedules: PowerSchedule[];
  devices: ComputerDevice[];
  onCreateSchedule: (input: {
    name: string;
    action: 'wake' | 'shutdown' | 'sleep' | 'reboot';
    time: string;
    days: ScheduleDay[];
    targetType: 'all' | 'group' | 'device';
    targetValue: string;
  }) => Promise<void>;
  onToggleSchedule: (id: string, enabled: boolean) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const ALL_DAYS: ScheduleDay[] = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const GROUPS: DeviceGroup[] = ['Kantor', 'Operasional', 'Lab & Desain', 'Server', 'Pribadi'];

export function SchedulesView({
  schedules,
  devices,
  onCreateSchedule,
  onToggleSchedule,
  onDeleteSchedule,
}: SchedulesViewProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [action, setAction] = useState<'wake' | 'shutdown' | 'sleep' | 'reboot'>('shutdown');
  const [time, setTime] = useState('18:00');
  const [days, setDays] = useState<ScheduleDay[]>(['Sen', 'Sel', 'Rab', 'Kam', 'Jum']);
  const [targetType, setTargetType] = useState<'all' | 'group' | 'device'>('group');
  const [targetValue, setTargetValue] = useState<string>('Kantor');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleDay = (day: ScheduleDay) => {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const formatTarget = (schedule: PowerSchedule) => {
    if (schedule.targetType === 'all') return 'Semua Komputer';
    if (schedule.targetType === 'group') return `Grup ${schedule.targetValue}`;
    const device = devices.find((d) => d.id === schedule.targetValue);
    return device ? device.name : schedule.targetValue;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Nama jadwal minimal 2 karakter.');
      return;
    }
    if (days.length === 0) {
      setError('Pilih minimal 1 hari pelaksanaan.');
      return;
    }
    setSaving(true);
    try {
      await onCreateSchedule({
        name: name.trim(),
        action,
        time,
        days,
        targetType,
        targetValue: targetType === 'all' ? 'all' : targetValue,
      });
      setName('');
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Jadwal Daya Otomatis</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Atur waktu hidupkan (Wake-on-LAN) dan matikan komputer secara berkala.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {formOpen ? 'Tutup Formulir' : 'Tambah Jadwal'}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">Jadwal Baru</h3>
          {error && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="sch-name" className="block text-xs font-medium text-slate-700">
                Nama Jadwal
              </label>
              <input
                id="sch-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Matikan Lab Malam Hari"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sch-action" className="block text-xs font-medium text-slate-700">
                Aksi Daya
              </label>
              <select
                id="sch-action"
                value={action}
                onChange={(e) => setAction(e.target.value as 'wake' | 'shutdown' | 'sleep' | 'reboot')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="wake">Hidupkan (WoL)</option>
                <option value="shutdown">Matikan</option>
                <option value="sleep">Mode Tidur</option>
                <option value="reboot">Mulai Ulang</option>
              </select>
            </div>

            <div>
              <label htmlFor="sch-time" className="block text-xs font-medium text-slate-700">
                Jam Eksekusi
              </label>
              <input
                id="sch-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sch-target-type" className="block text-xs font-medium text-slate-700">
                Target Perangkat
              </label>
              <div className="mt-1 flex gap-2">
                <select
                  id="sch-target-type"
                  value={targetType}
                  onChange={(e) => {
                    const next = e.target.value as 'all' | 'group' | 'device';
                    setTargetType(next);
                    if (next === 'group') setTargetValue('Kantor');
                    if (next === 'device') setTargetValue(devices[0]?.id || '');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="all">Semua</option>
                  <option value="group">Per Grup</option>
                  <option value="device">Satu PC</option>
                </select>
                {targetType === 'group' && (
                  <select
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    aria-label="Pilih grup target"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {GROUPS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                )}
                {targetType === 'device' && (
                  <select
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    aria-label="Pilih komputer target"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700">Hari Aktif</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {ALL_DAYS.map((day) => {
                  const selected = days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      aria-pressed={selected}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? 'Menyimpan…' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      )}

      {schedules.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Clock className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900">Belum ada jadwal otomatis</p>
          <p className="mt-1 text-xs text-slate-500">
            Tambahkan jadwal untuk menghidupkan atau mematikan komputer tanpa intervensi manual.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">Nama Jadwal</th>
                  <th className="py-3 px-3">Aksi</th>
                  <th className="py-3 px-3">Waktu</th>
                  <th className="py-3 px-3">Hari</th>
                  <th className="py-3 px-3">Target</th>
                  <th className="py-3 pl-3 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((sch) => (
                  <tr key={sch.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pl-5 pr-3 font-medium text-slate-900">{sch.name}</td>
                    <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                      {getPowerActionLabel(sch.action)}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {sch.time}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600">
                      {sch.days.join(', ')}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600">{formatTarget(sch)}</td>
                    <td className="py-3.5 pl-3 pr-5">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={sch.enabled}
                          aria-label={`Aktifkan jadwal ${sch.name}`}
                          onClick={() => onToggleSchedule(sch.id, !sch.enabled)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                            sch.enabled ? 'bg-slate-900' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                              sch.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSchedule(sch.id)}
                          aria-label={`Hapus jadwal ${sch.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {schedules.map((sch) => (
              <div key={sch.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900">{sch.name}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      <span>{getPowerActionLabel(sch.action)}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-slate-800 tabular-nums">{sch.time}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{formatTarget(sch)}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">{sch.days.join(', ')}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sch.enabled}
                      aria-label={`Aktifkan jadwal ${sch.name}`}
                      onClick={() => onToggleSchedule(sch.id, !sch.enabled)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        sch.enabled ? 'bg-slate-900' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          sch.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSchedule(sch.id)}
                      aria-label={`Hapus jadwal ${sch.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
