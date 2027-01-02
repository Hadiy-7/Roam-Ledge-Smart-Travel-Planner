import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatINR } from '../data/tripData';
import type { BudgetAssumptions, BudgetSummary } from '../types/travel';

interface BudgetBreakdownCardProps {
  summary: BudgetSummary;
  assumptions: BudgetAssumptions;
  budgetInputRef?: React.RefObject<HTMLInputElement | null>;
  onUpdateBudgetTarget: (value: number | null) => void;
  onUpdateAssumptions: (patch: Partial<BudgetAssumptions>) => void;
}

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

export function BudgetBreakdownCard({
  summary,
  assumptions,
  budgetInputRef,
  onUpdateBudgetTarget,
  onUpdateAssumptions,
}: BudgetBreakdownCardProps) {
  const [showEditor, setShowEditor] = useState(false);

  const inputClass =
    'w-full rounded px-2 py-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[12px] tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary';

  const hasBudgetTarget = summary.budgetTarget !== null && summary.budgetTarget > 0;

  return (
    <section
      id="budget-section"
      aria-labelledby="budget-heading"
      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="budget-heading"
            className="font-headline text-[16px] leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            Budget &amp; Estimates
          </h2>
          <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Est. {formatINR(summary.plannedTotal)}
          </span>
        </div>
        <label className="flex items-center gap-1.5">
          <span className="font-mono text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
            ₹
          </span>
          <input
            ref={budgetInputRef}
            id="budget-input"
            type="number"
            min={0}
            step={100}
            value={summary.budgetTarget ?? ''}
            placeholder="Enter total budget (optional)"
            onChange={(e) => {
              const parsed = parseNullableNumber(e.target.value);
              onUpdateBudgetTarget(parsed !== null && parsed > 0 ? parsed : null);
            }}
            aria-label="Your total budget target in rupees (optional)"
            className="w-full rounded px-2.5 py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[12px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
          />
        </label>
        <p className="font-body text-[12px] leading-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {summary.travelDays === 1 && summary.nights === 0
            ? 'Day trip · 0 nights.'
            : `${summary.travelDays} travel day${summary.travelDays === 1 ? '' : 's'} · ${summary.nights} night${summary.nights === 1 ? '' : 's'}.`}{' '}
          {summary.hasOnlyPartialData
            ? 'Not a confirmed provider total—includes estimates or missing prices.'
            : 'Based on fresh authorized provider quotes.'}
        </p>
      </div>

      {/* Separate Live Quotes vs User Estimates */}
      <div className="grid grid-cols-2 gap-2">
        <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          <span className="block font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Live Provider Quotes
          </span>
          <span className="block font-mono text-[15px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
            {formatINR(summary.liveQuotesTotal)}
          </span>
        </div>
        <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          <span className="block font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            User Estimates
          </span>
          <span className="block font-mono text-[15px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
            {formatINR(summary.userEstimatesTotal)}
          </span>
        </div>
      </div>

      {hasBudgetTarget && summary.difference !== null && summary.percentUsed !== null ? (
        <div
          className={`flex flex-col gap-1.5 px-2.5 py-2 rounded ${
            summary.isOverBudget
              ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
              : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="font-label font-semibold tabular-nums">
              {summary.isOverBudget
                ? `${formatINR(Math.abs(summary.difference))} over budget`
                : `${formatINR(summary.difference)} under budget`}
            </span>
            <span className="font-mono font-semibold tabular-nums shrink-0">
              {summary.percentUsed}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                summary.isOverBudget
                  ? 'bg-light-error dark:bg-dark-error'
                  : 'bg-light-primary dark:bg-dark-primary'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, summary.percentUsed))}%` }}
            />
          </div>
        </div>
      ) : null}

      <ul className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 text-[12px]">
        {summary.lines.map((line) => (
          <li key={line.key} className="py-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-label font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {line.label}
                </span>
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {line.source === 'live_quote'
                    ? '· Live quote'
                    : line.key === 'stay' && line.amount === 0 && line.source === 'user_estimate'
                      ? '· No stay'
                      : line.source === 'user_estimate'
                        ? '· Estimate'
                        : '· Needs price'}
                </span>
              </div>
              <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {line.detail}
              </span>
            </div>
            <span className="font-mono text-[12px] font-semibold tabular-nums shrink-0 text-light-on-surface dark:text-dark-on-surface">
              {line.amount !== null ? formatINR(line.amount) : '—'}
            </span>
          </li>
        ))}
      </ul>

      {summary.missingCategories.length > 0 ? (
        <p className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Missing prices: {summary.missingCategories.join(', ')}.
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => setShowEditor((prev) => !prev)}
        className="flex items-center justify-between w-full px-3 py-2 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-semibold"
      >
        <span>{showEditor ? 'Hide your planning estimates' : 'Enter your own planning estimates'}</span>
        {showEditor ? (
          <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
      </button>

      {showEditor ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Outbound travel total (₹)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.outboundEstimate ?? ''}
              onChange={(e) => onUpdateAssumptions({ outboundEstimate: parseNullableNumber(e.target.value) })}
              placeholder="Not set"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Return travel total (₹)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.returnEstimate ?? ''}
              onChange={(e) => onUpdateAssumptions({ returnEstimate: parseNullableNumber(e.target.value) })}
              placeholder="Not set"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Room price per room/night (₹)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.roomNightEstimate ?? ''}
              onChange={(e) => onUpdateAssumptions({ roomNightEstimate: parseNullableNumber(e.target.value) })}
              placeholder="Not set"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Local rides total (₹)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.localRidesEstimate ?? ''}
              onChange={(e) => onUpdateAssumptions({ localRidesEstimate: parseNullableNumber(e.target.value) })}
              placeholder="Not set"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Meals per person/day (₹)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.mealsPerPersonDayEstimate ?? ''}
              onChange={(e) =>
                onUpdateAssumptions({ mealsPerPersonDayEstimate: parseNullableNumber(e.target.value) })
              }
              placeholder="Not set"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Attraction fees total (₹)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.attractionFeesEstimate ?? ''}
              onChange={(e) =>
                onUpdateAssumptions({ attractionFeesEstimate: parseNullableNumber(e.target.value) })
              }
              placeholder="Not set"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Estimated taxes &amp; fees (₹)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.taxesAndFeesEstimate ?? ''}
              onChange={(e) =>
                onUpdateAssumptions({ taxesAndFeesEstimate: parseNullableNumber(e.target.value) })
              }
              placeholder="Not set"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Contingency buffer (₹, optional)
            </span>
            <input
              type="number"
              min={0}
              value={assumptions.contingencyEstimate ?? ''}
              onChange={(e) =>
                onUpdateAssumptions({ contingencyEstimate: parseNullableNumber(e.target.value) })
              }
              placeholder="Optional"
              className={inputClass}
            />
          </label>
        </div>
      ) : null}
    </section>
  );
}
