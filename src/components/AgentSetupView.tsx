import { useState, type FormEvent } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { AppSettings, ComputerDevice } from '../shared/types';
import {
  generateBridgeNodeScript,
  generateLinuxAgentScript,
  generateWindowsAgentScript,
} from '../shared/agentScripts';

interface AgentSetupViewProps {
  devices: ComputerDevice[];
  settings: AppSettings;
  backendMode?: 'server' | 'local';
  onSaveSettings: (next: Partial<AppSettings>) => Promise<void>;
}

type ScriptTab = 'windows' | 'linux' | 'bridge';

export function AgentSetupView({
  devices,
  settings,
  backendMode = 'server',
  onSaveSettings,
}: AgentSetupViewProps) {
  const [tab, setTab] = useState<ScriptTab>('windows');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(devices[0]?.id || '');
  const [copied, setCopied] = useState(false);

  const [wolPort, setWolPort] = useState(String(settings.defaultWolPort));
  const [broadcast, setBroadcast] = useState(settings.defaultBroadcastAddress);
  const [delay, setDelay] = useState(String(settings.defaultShutdownDelaySeconds));
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const activeDevice = devices.find((d) => d.id === selectedDeviceId) || devices[0];
  const originUrl = settings.publicServerUrl || window.location.origin;

  const scriptContent =
    tab === 'bridge'
      ? generateBridgeNodeScript(originUrl, 'TEMPEL_TOKEN_AGEN_DISINI')
      : activeDevice
      ? tab === 'windows'
        ? generateWindowsAgentScript(originUrl, activeDevice, 'TEMPEL_TOKEN_AGEN_DISINI')
        : generateLinuxAgentScript(originUrl, activeDevice, 'TEMPEL_TOKEN_AGEN_DISINI')
      : '// Tambahkan minimal 1 komputer terlebih dahulu.';

  const filename =
    tab === 'windows'
      ? 'kendalidaya-agent.ps1'
      : tab === 'linux'
      ? 'kendalidaya-agent.sh'
      : 'wol-bridge.mjs';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(scriptContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    const blob = new Blob([scriptContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        defaultWolPort: Number(wolPort) || 9,
        defaultBroadcastAddress: broadcast.trim() || '192.168.1.255',
        defaultShutdownDelaySeconds: Math.max(0, Math.min(300, Number(delay) || 0)),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Agen Lokal & Panduan Jaringan</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Hubungkan komputer di rumah atau kantor Anda agar dapat dimatikan dan dihidupkan secara nyata.
        </p>
      </div>

      {/* How it works — clean 3-column typographic steps */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="font-mono text-xs text-slate-400">01</p>
          <h3 className="mt-2 text-sm font-semibold text-slate-900">Aktifkan Wake-on-LAN di BIOS</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Masuk ke BIOS/UEFI → Power Management → aktifkan <strong>Wake on LAN / PCI-E Power On</strong>. Gunakan kabel Ethernet agar sinyal magic packet diterima saat PC mati.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="font-mono text-xs text-slate-400">02</p>
          <h3 className="mt-2 text-sm font-semibold text-slate-900">Pasang Agen untuk Mematikan</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Buka detail komputer → klik <strong>Buat Token Pairing</strong> → jalankan skrip PowerShell (Windows) atau Bash (Linux/macOS). Agen terhubung keluar sehingga aman tanpa port forwarding.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="font-mono text-xs text-slate-400">03</p>
          <h3 className="mt-2 text-sm font-semibold text-slate-900">Gunakan Bridge untuk Menghidupkan</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Karena cloud tidak dapat menyiarkan UDP ke LAN pribadi, jalankan <code className="font-mono text-[11px]">wol-bridge.mjs</code> di 1 mini-PC/Raspberry Pi yang selalu menyala di jaringan lokal Anda.
          </p>
        </div>
      </div>

      {/* Script Generator */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            {[
              { id: 'windows', label: 'Windows PowerShell' },
              { id: 'linux', label: 'Linux / macOS' },
              { id: 'bridge', label: 'LAN WoL Bridge' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as ScriptTab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab !== 'bridge' && devices.length > 0 && (
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                aria-label="Pilih komputer untuk skrip"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Unduh {filename}
            </button>
          </div>
        </div>

        <pre className="max-h-[420px] overflow-auto bg-slate-950 p-5 pr-8 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre">
          <code>{scriptContent}</code>
        </pre>
      </section>

      {/* Default Network Settings */}
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Pengaturan Default Daya & Jaringan</h3>
            <p className="text-xs text-slate-500">
              Nilai awal saat menambahkan perangkat baru atau mengirim perintah matikan.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            Backend API:{' '}
            <strong className="text-slate-800">
              {backendMode === 'local'
                ? 'Lokal Browser (Statis)'
                : settings.lanWolEnabled
                ? 'Aktif (UDP LAN)'
                : 'Aktif (Cloud)'}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="set-broadcast" className="block text-xs font-medium text-slate-700">
              Broadcast Default
            </label>
            <input
              id="set-broadcast"
              type="text"
              value={broadcast}
              onChange={(e) => setBroadcast(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="set-port" className="block text-xs font-medium text-slate-700">
              Port UDP Default
            </label>
            <input
              id="set-port"
              type="number"
              min={1}
              max={65535}
              value={wolPort}
              onChange={(e) => setWolPort(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-delay" className="block text-xs font-medium text-slate-700">
              Jeda Matikan Default (detik)
            </label>
            <input
              id="set-delay"
              type="number"
              min={0}
              max={300}
              value={delay}
              onChange={(e) => setDelay(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          {savedNotice && <span className="text-xs font-medium text-emerald-700">Pengaturan tersimpan.</span>}
          <button
            type="submit"
            disabled={savingSettings}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {savingSettings ? 'Menyimpan…' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}
