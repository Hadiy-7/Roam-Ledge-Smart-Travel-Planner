import type { AvailabilityStatus } from '../types/travel';

interface StatusBadgeProps {
  status: AvailabilityStatus;
}

const STYLE_MAP: Record<AvailabilityStatus, string> = {
  Available:
    'bg-light-secondary-container dark:bg-dark-secondary-container text-success dark:text-dark-primary border-success/40 dark:border-dark-primary/40',
  'Sold out':
    'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error/30 dark:border-dark-error/30',
  'Not checked':
    'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant',
  Stale:
    'bg-light-tertiary-container/15 dark:bg-dark-tertiary-container/25 text-warning dark:text-dark-tertiary border-warning/40 dark:border-dark-tertiary/40',
  'Provider unavailable':
    'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-sm border font-label text-[11px] leading-[15px] font-semibold whitespace-nowrap ${STYLE_MAP[status]}`}
    >
      {status}
    </span>
  );
}
