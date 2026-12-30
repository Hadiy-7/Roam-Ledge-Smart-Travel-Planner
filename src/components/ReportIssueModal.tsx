import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ProviderReport } from '../types/travel';

interface ReportIssueModalProps {
  isOpen: boolean;
  providerName: string;
  itemLabel: string;
  onClose: () => void;
  onSubmitReport: (data: {
    reason: ProviderReport['reason'];
    details: string;
  }) => void;
}

const REASON_OPTIONS: Array<{ value: ProviderReport['reason']; label: string }> = [
  { value: 'broken_link', label: 'Provider link is broken or wrong page' },
  { value: 'wrong_price', label: 'Fare or room total does not match provider' },
  { value: 'unavailable', label: 'Marked available but actually sold out' },
  { value: 'wrong_details', label: 'Wrong dates, route, occupancy, or phone number' },
  { value: 'other', label: 'Other issue' },
];

export function ReportIssueModal({
  isOpen,
  providerName,
  itemLabel,
  onClose,
  onSubmitReport,
}: ReportIssueModalProps) {
  const [reason, setReason] = useState<ProviderReport['reason']>('broken_link');
  const [details, setDetails] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setReason('broken_link');
    setDetails('');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitReport({ reason, details: details.trim() });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-issue-title"
    >
      <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              id="report-issue-title"
              className="font-headline text-[18px] leading-[24px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Report Incorrect Result
            </h2>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {itemLabel} · {providerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="rounded px-3 py-2 bg-light-surface-container-low dark:bg-dark-surface-container font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Reports are saved on this device in your Bookings &amp; Tracker view so you can keep track
          of discrepancies (no external reporting server is connected yet).
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              What looked wrong?
            </span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ProviderReport['reason'])}
              className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            >
              {REASON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Details (optional)
            </span>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Note what the official provider showed instead..."
              maxLength={400}
              className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container font-label text-[12px] font-semibold"
            >
              Save Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
