import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ComputerDevice, DeviceConnectionMode, DeviceGroup, OperatingSystem } from '../shared/types';
import { suggestBroadcastAddress } from '../shared/wol';
import { validateDeviceInput, type DeviceFormInput } from '../shared/validation';

interface DeviceFormModalProps {
  open: boolean;
  editingDevice: ComputerDevice | null;
  defaultBroadcast: string;
  defaultPort: number;
  onClose: () => void;
  onSubmit: (input: DeviceFormInput, deviceId?: string) => Promise<void>;
}

const OS_OPTIONS: OperatingSystem[] = ['Windows', 'Linux', 'macOS'];
const GROUP_OPTIONS: DeviceGroup[] = ['Kantor', 'Operasional', 'Lab & Desain', 'Server', 'Pribadi'];

export function DeviceFormModal({
  open,
  editingDevice,
  defaultBroadcast,
  defaultPort,
  onClose,
  onSubmit,
}: DeviceFormModalProps) {
  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [broadcastAddress, setBroadcastAddress] = useState(defaultBroadcast);
  const [wolPort, setWolPort] = useState(String(defaultPort));
  const [os, setOs] = useState<OperatingSystem>('Windows');
  const [group, setGroup] = useState<DeviceGroup>('Kantor');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [connectionMode, setConnectionMode] = useState<DeviceConnectionMode>('demo');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    if (editingDevice) {
      setName(editingDevice.name);
      setHostname(editingDevice.hostname);
      setMacAddress(editingDevice.macAddress);
      setIpAddress(editingDevice.ipAddress);
      setBroadcastAddress(editingDevice.broadcastAddress);
      setWolPort(String(editingDevice.wolPort));
      setOs(editingDevice.os);
      setGroup(editingDevice.group);
      setLocation(editingDevice.location);
      setDescription(editingDevice.description);
      setConnectionMode(editingDevice.connectionMode);
    } else {
      setName('');
      setHostname('');
      setMacAddress('');
      setIpAddress('');
      setBroadcastAddress(defaultBroadcast);
      setWolPort(String(defaultPort));
      setOs('Windows');
      setGroup('Kantor');
      setLocation('');
      setDescription('');
      setConnectionMode('demo');
    }
  }, [open, editingDevice, defaultBroadcast, defaultPort]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleIpBlur = () => {
    if (ipAddress && (!broadcastAddress || broadcastAddress === defaultBroadcast)) {
      const suggested = suggestBroadcastAddress(ipAddress);
      if (suggested !== '255.255.255.255') {
        setBroadcastAddress(suggested);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateDeviceInput({
      name,
      hostname,
      macAddress,
      ipAddress,
      broadcastAddress,
      wolPort: Number(wolPort),
      os,
      group,
      location,
      description,
      connectionMode,
    });

    if (!validation.valid || !validation.normalized) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(validation.normalized, editingDevice?.id);
      onClose();
    } catch (err) {
      const typed = err as Error & { fields?: Record<string, string> };
      if (typed.fields) setErrors(typed.fields);
      setFormError(typed.message || 'Gagal menyimpan perangkat.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-form-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-xl my-8">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="device-form-title" className="text-base font-semibold text-slate-900">
            {editingDevice ? 'Edit Konfigurasi Komputer' : 'Tambah Komputer Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup formulir perangkat"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {formError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dev-name" className="block text-xs font-medium text-slate-700">
                Nama Komputer *
              </label>
              <input
                id="dev-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: PC Direktur"
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                  errors.name ? 'border-red-500' : 'border-slate-300 focus:border-slate-900'
                }`}
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="dev-hostname" className="block text-xs font-medium text-slate-700">
                Hostname (opsional)
              </label>
              <input
                id="dev-hostname"
                type="text"
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                placeholder="DIR-PC-01"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="dev-mac" className="block text-xs font-medium text-slate-700">
                Alamat MAC (Wake-on-LAN) *
              </label>
              <input
                id="dev-mac"
                type="text"
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                placeholder="A4:BB:6D:12:34:56"
                className={`mt-1 w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none ${
                  errors.macAddress ? 'border-red-500' : 'border-slate-300 focus:border-slate-900'
                }`}
              />
              {errors.macAddress && <p className="mt-1 text-xs text-red-600">{errors.macAddress}</p>}
            </div>

            <div>
              <label htmlFor="dev-ip" className="block text-xs font-medium text-slate-700">
                Alamat IPv4 *
              </label>
              <input
                id="dev-ip"
                type="text"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                onBlur={handleIpBlur}
                placeholder="192.168.1.55"
                className={`mt-1 w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none ${
                  errors.ipAddress ? 'border-red-500' : 'border-slate-300 focus:border-slate-900'
                }`}
              />
              {errors.ipAddress && <p className="mt-1 text-xs text-red-600">{errors.ipAddress}</p>}
            </div>

            <div>
              <label htmlFor="dev-broadcast" className="block text-xs font-medium text-slate-700">
                Alamat Broadcast WoL
              </label>
              <input
                id="dev-broadcast"
                type="text"
                value={broadcastAddress}
                onChange={(e) => setBroadcastAddress(e.target.value)}
                placeholder="192.168.1.255"
                className={`mt-1 w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none ${
                  errors.broadcastAddress ? 'border-red-500' : 'border-slate-300 focus:border-slate-900'
                }`}
              />
              {errors.broadcastAddress && <p className="mt-1 text-xs text-red-600">{errors.broadcastAddress}</p>}
            </div>

            <div>
              <label htmlFor="dev-port" className="block text-xs font-medium text-slate-700">
                Port UDP WoL
              </label>
              <input
                id="dev-port"
                type="number"
                min={1}
                max={65535}
                value={wolPort}
                onChange={(e) => setWolPort(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:outline-none ${
                  errors.wolPort ? 'border-red-500' : 'border-slate-300 focus:border-slate-900'
                }`}
              />
              {errors.wolPort && <p className="mt-1 text-xs text-red-600">{errors.wolPort}</p>}
            </div>

            <div>
              <label htmlFor="dev-os" className="block text-xs font-medium text-slate-700">
                Sistem Operasi
              </label>
              <select
                id="dev-os"
                value={os}
                onChange={(e) => setOs(e.target.value as OperatingSystem)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {OS_OPTIONS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dev-group" className="block text-xs font-medium text-slate-700">
                Grup
              </label>
              <select
                id="dev-group"
                value={group}
                onChange={(e) => setGroup(e.target.value as DeviceGroup)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {GROUP_OPTIONS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dev-location" className="block text-xs font-medium text-slate-700">
                Lokasi / Ruangan *
              </label>
              <input
                id="dev-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Contoh: Lantai 2 · Ruang Admin"
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                  errors.location ? 'border-red-500' : 'border-slate-300 focus:border-slate-900'
                }`}
              />
              {errors.location && <p className="mt-1 text-xs text-red-600">{errors.location}</p>}
            </div>

            <div>
              <label htmlFor="dev-mode" className="block text-xs font-medium text-slate-700">
                Mode Koneksi
              </label>
              <select
                id="dev-mode"
                value={connectionMode}
                onChange={(e) => setConnectionMode(e.target.value as DeviceConnectionMode)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="demo">Simulasi (Uji Coba)</option>
                <option value="agent">Agen Lokal (Jarak Jauh Nyata)</option>
                <option value="lan_direct">UDP LAN Langsung (Self-Hosted)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="dev-desc" className="block text-xs font-medium text-slate-700">
              Catatan (opsional)
            </label>
            <textarea
              id="dev-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Jangan matikan saat jam backup malam"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan…' : editingDevice ? 'Simpan Perubahan' : 'Simpan Komputer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
