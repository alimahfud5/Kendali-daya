import { Loader2, Moon, Power, PowerOff } from 'lucide-react';
import type { PowerState } from '../shared/types';
import { getPowerStateLabel } from '../shared/validation';

interface PowerStatusIndicatorProps {
  state: PowerState;
  size?: 'sm' | 'md';
}

export function PowerStatusIndicator({ state, size = 'sm' }: PowerStatusIndicatorProps) {
  const label = getPowerStateLabel(state);
  const textClass = size === 'md' ? 'text-sm font-semibold' : 'text-xs font-medium';

  if (state === 'online') {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-emerald-700 ${textClass}`}>
        <Power className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }

  if (state === 'offline') {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-slate-500 ${textClass}`}>
        <PowerOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }

  if (state === 'sleep') {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-amber-700 ${textClass}`}>
        <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }

  if (state === 'booting') {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-blue-700 ${textClass}`}>
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
        {label}…
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-amber-700 ${textClass}`}>
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
      {label}…
    </span>
  );
}
