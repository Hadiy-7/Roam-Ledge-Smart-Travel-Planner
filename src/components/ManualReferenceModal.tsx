import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { ManualBookingNote, ProviderCategory } from '../types/travel';
import { Modal } from './Modal';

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
    <Modal
      isOpen={isOpen}
      title="Record Booking Reference"
      subtitle={`${itemLabel} · ${providerName}`}
      closeLabel="Close record reference dialog"
      onClose={onClose}
    >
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
            onChange={(e) => {
              setReferenceCode(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            aria-invalid={Boolean(errorMsg)}
            aria-describedby={errorMsg ? 'manual-ref-error' : undefined}
            placeholder="e.g. reference from your confirmation email"
            maxLength={64}
            className="w-full rounded px-2.5 py-2 min-h-[44px] bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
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
            onChange={(e) => {
              setAmountDraft(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Optional total paid"
            className="w-full rounded px-2.5 py-2 min-h-[44px] bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px] tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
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
            className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          />
        </label>

        {errorMsg ? (
          <p
            id="manual-ref-error"
            role="alert"
            className="rounded px-3 py-2 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold"
          >
            {errorMsg}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {existingNote && onClear ? (
            <button
              type="button"
              onClick={() => {
                onClear(existingNote.id);
                onClose();
              }}
              className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error dark:focus-visible:ring-dark-error"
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
              className="min-h-[44px] px-3.5 py-2 rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container font-label text-[12px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              Save Reference
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
