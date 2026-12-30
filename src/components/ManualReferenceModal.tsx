import { useEffect, useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import type { ManualBookingNote, ProviderCategory } from '../types/travel';

interface ManualReferenceModalProps {
  isOpen: boolean;
  providerName: string;
  itemLabel: string;
  category: ProviderCategory;
  existingNote?: ManualBookingNote | null;
  onClose: () => void;
  onSave: (data: {
    referenceCode: string;
    quotedAmount: number | null;
    notes: string;
  }) => void;
  onClear?: (noteId: string) => void;
}

export function ManualReferenceModal({
  isOpen,
  providerName,
  itemLabel,
  existingNote,
  onClose,
  onSave,
  onClear,
}: ManualReferenceModalProps) {
  const [referenceCode, setReferenceCode] = useState('');
  const [amountDraft, setAmountDraft] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setReferenceCode(existingNote?.referenceCode || '');
    setAmountDraft(
      typeof existingNote?.quotedAmount === 'number' ? String(existingNote.quotedAmount) : ''
    );
    setNotes(existingNote?.notes || '');
    setErrorMsg(null);
  }, [isOpen, existingNote]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedRef = referenceCode.trim();
    if (!cleanedRef) {
      setErrorMsg('Enter the booking reference or PNR provided by the official site.');
      return;
    }
    const parsedAmount = amountDraft.trim() ? Number(amountDraft) : null;
    if (parsedAmount !== null && (!Number.isFinite(parsedAmount) || parsedAmount < 0)) {
      setErrorMsg('Enter a valid non-negative amount or leave blank.');
      return;
    }
    onSave({
      referenceCode: cleanedRef,
      quotedAmount: parsedAmount,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-ref-title"
    >
      <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              id="manual-ref-title"
              className="font-headline text-[18px] leading-[24px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Record Booking Reference
            </h2>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {itemLabel} · {providerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="rounded px-3 py-2 bg-light-surface-container-low dark:bg-dark-surface-container font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Only record a reference after you complete payment on the official provider site. It will
          be labelled &ldquo;Reference added by you&rdquo; and saved on this device—it is not
          provider-verified by {providerName} or RoamLedger.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Booking Reference / PNR
            </span>
            <input
              type="text"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="e.g. reference from your confirmation email"
              maxLength={64}
              autoFocus
              className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Amount Paid on Provider (₹, optional)
            </span>
            <input
              type="number"
              min={0}
              step="any"
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value)}
              placeholder="Optional total paid"
              className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px] tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Notes (optional)
            </span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Seat, coach, room type, or check-in reminder"
              maxLength={240}
              className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </label>

          {errorMsg ? (
            <p
              role="alert"
              className="rounded px-3 py-2 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
            >
              {errorMsg}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-2 pt-1">
            {existingNote && onClear ? (
              <button
                type="button"
                onClick={() => {
                  onClear(existingNote.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mark Not Booked</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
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
                Save Reference
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
