import {
  Clock,
  History,
  Monitor,
  Power,
  Terminal,
  X,
} from 'lucide-react';

export type NavSection = 'devices' | 'schedules' | 'logs' | 'agents';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  counts: {
    online: number;
    total: number;
    schedules: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
  backendMode?: 'server' | 'local';
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Monitor;
}> = [
  { id: 'devices', label: 'Perangkat', icon: Monitor },
  { id: 'schedules', label: 'Jadwal Daya', icon: Clock },
  { id: 'logs', label: 'Riwayat Aktivitas', icon: History },
  { id: 'agents', label: 'Agen & Panduan', icon: Terminal },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  counts,
  mobileOpen,
  onCloseMobile,
  backendMode = 'server',
}: SidebarProps) {
  const handleSelect = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between px-6 border-b border-slate-200">
        <button
          type="button"
          onClick={() => handleSelect('devices')}
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 rounded"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Power className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-base font-bold tracking-tight text-slate-900">KendaliDaya</span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Menu utama">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap min-h-[44px] lg:min-h-[40px] ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </span>
              {item.id === 'devices' && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {counts.online}/{counts.total}
                </span>
              )}
              {item.id === 'schedules' && counts.schedules > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {counts.schedules}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-5 py-4">
        <p className="text-xs font-medium text-slate-700">
          {backendMode === 'local' ? 'Mode Lokal Browser' : 'Mode Kontrol'}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {backendMode === 'local'
            ? 'Data disimpan di browser ini (hosting statis tanpa backend API). Jalankan server Node untuk koneksi Agen Lokal nyata.'
            : 'Simulasi interaktif aktif. Hubungkan Agen Lokal di menu Agen & Panduan untuk mengendalikan PC nyata di jaringan Anda.'}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw]">{navContent}</div>
        </div>
      )}
    </>
  );
}
