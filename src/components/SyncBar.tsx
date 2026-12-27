import { Check, RefreshCw } from 'lucide-react';
import type { SyncState } from '../hooks/useSyncTimer';

interface SyncBarProps {
  sync: SyncState;
}

export function SyncBar({ sync }: SyncBarProps) {
  return (
    <div className="pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <RefreshCw
          className={`w-3.5 h-3.5 text-success dark:text-dark-primary shrink-0 ${sync.justSynced ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
          {sync.statusText}
        </span>
      </div>
      <button
        type="button"
        onClick={sync.triggerSync}
        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-120 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary min-h-[30px]"
      >
        {sync.justSynced ? (
          <Check className="w-3.5 h-3.5 text-success dark:text-dark-primary" aria-hidden="true" />
        ) : (
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
        )}
        <span className="font-label text-[12px] font-semibold">
          {sync.justSynced ? 'Synced ✓' : 'Refresh'}
        </span>
      </button>
    </div>
  );
}
