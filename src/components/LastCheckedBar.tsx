import { Clock, RefreshCw } from 'lucide-react';
import { formatTimestamp } from '../data/tripData';

interface LastCheckedBarProps {
  lastCheckedAt: string | null;
  isChecking: boolean;
  onRefresh: () => void;
  compact?: boolean;
}

export function LastCheckedBar({
  lastCheckedAt,
  isChecking,
  onRefresh,
  compact = false,
}: LastCheckedBarProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Clock
          className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
          aria-hidden="true"
        />
        <span className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Last checked:{' '}
          <strong className="font-mono text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {formatTimestamp(lastCheckedAt)}
          </strong>
        </span>
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={isChecking}
        aria-label="Check provider connections"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors font-label text-[12px] font-semibold disabled:opacity-60 whitespace-nowrap shrink-0 min-h-[30px]"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{isChecking ? 'Checking…' : 'Check providers'}</span>
      </button>
    </div>
  );
}
