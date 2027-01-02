import type {
  BudgetCategoryKey,
  BudgetLineItem,
  BudgetSummary,
  SelectedLiveQuote,
  TripPlan,
} from '../types/travel';
import { filterValidLiveQuotes } from './freshness.ts';
import { isSameDayTrip } from './tripDates.ts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseIsoDayMs(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  if (new Date(ms).toISOString().slice(0, 10) !== isoDate) return null;
  return ms;
}

export function computeStayNights(checkIn: string, checkOut: string): number {
  const start = parseIsoDayMs(checkIn);
  const end = parseIsoDayMs(checkOut);
  if (start === null || end === null || end <= start) return 0;
  return Math.round((end - start) / MS_PER_DAY);
}

export function computeTravelDays(departureDate: string, returnDate: string): number {
  const start = parseIsoDayMs(departureDate);
  const end = parseIsoDayMs(returnDate);
  if (start === null || end === null || end < start) return 1;
  return Math.max(1, Math.round((end - start) / MS_PER_DAY) + 1);
}

function positiveOrNull(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return value;
}

/**
 * Computes a transparent trip budget strictly separating fresh provider quotes from
 * user-entered estimates and unpriced (missing) categories.
 */
export function computeBudgetSummary(
  plan: TripPlan,
  selectedQuotes: SelectedLiveQuote[],
  currentFingerprint: string,
  nowMs: number = Date.now()
): BudgetSummary {
  const sameDay = isSameDayTrip(plan.departureDate, plan.returnDate);
  const nights = sameDay ? 0 : computeStayNights(plan.checkIn, plan.checkOut);
  const travelDays = computeTravelDays(plan.departureDate, plan.returnDate);
  const rooms = sameDay
    ? 0
    : Math.max(0, Math.min(10, Number.isFinite(plan.rooms) ? Math.floor(plan.rooms) : 0));
  const travellers = Math.max(1, plan.travellers);
  const noStayNeeded = sameDay || nights === 0 || rooms === 0;

  const rawValidQuotes = filterValidLiveQuotes(selectedQuotes, plan.id, currentFingerprint, nowMs);
  const validQuotes = noStayNeeded
    ? rawValidQuotes.filter((q) => q.category !== 'stay')
    : rawValidQuotes;
  const quoteByCategory = new Map<BudgetCategoryKey, SelectedLiveQuote>();
  for (const quote of validQuotes) {
    quoteByCategory.set(quote.category, quote);
  }

  const a = plan.budgetAssumptions;

  const lines: BudgetLineItem[] = [];

  // Outbound travel
  const outboundQuote = quoteByCategory.get('outbound');
  if (outboundQuote) {
    lines.push({
      key: 'outbound',
      label: 'Outbound travel',
      amount: outboundQuote.amount,
      source: 'live_quote',
      detail: `${outboundQuote.providerName} · ${outboundQuote.itemLabel}`,
    });
  } else {
    const est = positiveOrNull(a.outboundEstimate);
    lines.push({
      key: 'outbound',
      label: 'Outbound travel',
      amount: est,
      source: est !== null ? 'user_estimate' : 'missing',
      detail: est !== null ? 'User estimate for all travellers' : 'No live quote or estimate entered',
    });
  }

  // Return travel
  const returnQuote = quoteByCategory.get('return');
  if (returnQuote) {
    lines.push({
      key: 'return',
      label: 'Return travel',
      amount: returnQuote.amount,
      source: 'live_quote',
      detail: `${returnQuote.providerName} · ${returnQuote.itemLabel}`,
    });
  } else {
    const est = positiveOrNull(a.returnEstimate);
    lines.push({
      key: 'return',
      label: 'Return travel',
      amount: est,
      source: est !== null ? 'user_estimate' : 'missing',
      detail: est !== null ? 'User estimate for all travellers' : 'No live quote or estimate entered',
    });
  }

  // Stay: ₹0 and ignored quotes when same-day, 0 nights, or 0 rooms; otherwise per-room-night × rooms × nights
  if (noStayNeeded) {
    lines.push({
      key: 'stay',
      label: 'Stay',
      amount: 0,
      source: 'user_estimate',
      detail: sameDay
        ? 'Same-day trip — no stay needed (0 nights)'
        : nights === 0
          ? 'No overnight stay (0 nights)'
          : 'No rooms selected (0 rooms)',
    });
  } else {
    const stayQuote = quoteByCategory.get('stay');
    if (stayQuote) {
      lines.push({
        key: 'stay',
        label: 'Stay',
        amount: stayQuote.amount,
        source: 'live_quote',
        detail: `${stayQuote.providerName} · ${rooms} room${rooms === 1 ? '' : 's'} × ${nights} night${nights === 1 ? '' : 's'}`,
      });
    } else {
      const perRoomNight = positiveOrNull(a.roomNightEstimate);
      const totalStayEst = perRoomNight !== null ? perRoomNight * rooms * nights : null;
      lines.push({
        key: 'stay',
        label: 'Stay',
        amount: totalStayEst,
        source: totalStayEst !== null ? 'user_estimate' : 'missing',
        detail:
          totalStayEst !== null
            ? `User estimate: ₹${Math.round(perRoomNight!).toLocaleString('en-IN')}/room/night × ${rooms} room${rooms === 1 ? '' : 's'} × ${nights} night${nights === 1 ? '' : 's'}`
            : `${rooms} room${rooms === 1 ? '' : 's'} × ${nights} night${nights === 1 ? '' : 's'} (unpriced)`,
      });
    }
  }

  // Local rides
  const ridesQuote = quoteByCategory.get('rides');
  if (ridesQuote) {
    lines.push({
      key: 'rides',
      label: 'Local rides',
      amount: ridesQuote.amount,
      source: 'live_quote',
      detail: `${ridesQuote.providerName} · ${ridesQuote.itemLabel}`,
    });
  } else {
    const est = positiveOrNull(a.localRidesEstimate);
    lines.push({
      key: 'rides',
      label: 'Local rides',
      amount: est,
      source: est !== null ? 'user_estimate' : 'missing',
      detail: est !== null ? 'User estimate for all local hops' : 'No live fare or estimate entered',
    });
  }

  // Meals: per person per day × travellers × travel days
  const mealsQuote = quoteByCategory.get('meals');
  if (mealsQuote) {
    lines.push({
      key: 'meals',
      label: 'Meals',
      amount: mealsQuote.amount,
      source: 'live_quote',
      detail: `${mealsQuote.providerName} · ${mealsQuote.itemLabel}`,
    });
  } else {
    const perPersonDay = positiveOrNull(a.mealsPerPersonDayEstimate);
    const totalMealsEst = perPersonDay !== null ? perPersonDay * travellers * travelDays : null;
    lines.push({
      key: 'meals',
      label: 'Meals',
      amount: totalMealsEst,
      source: totalMealsEst !== null ? 'user_estimate' : 'missing',
      detail:
        totalMealsEst !== null
          ? `User estimate: ₹${Math.round(perPersonDay!).toLocaleString('en-IN')}/person/day × ${travellers} × ${travelDays} day${travelDays === 1 ? '' : 's'}`
          : `${travellers} traveller${travellers === 1 ? '' : 's'} × ${travelDays} day${travelDays === 1 ? '' : 's'} (unpriced)`,
    });
  }

  // Attraction fees
  const attractionsEst = positiveOrNull(a.attractionFeesEstimate);
  lines.push({
    key: 'attractions',
    label: 'Attraction fees',
    amount: attractionsEst,
    source: attractionsEst !== null ? 'user_estimate' : 'missing',
    detail: attractionsEst !== null ? 'User estimate for entry tickets/passes' : 'Not yet estimated',
  });

  // Taxes & fees (sum quoted taxes from live quotes OR manual taxes estimate)
  const quotedTaxesSum = validQuotes.reduce((sum, q) => sum + (q.taxesAndFees ?? 0), 0);
  const hasQuotedTaxes = validQuotes.some((q) => typeof q.taxesAndFees === 'number');
  if (hasQuotedTaxes) {
    const extraEst = positiveOrNull(a.taxesAndFeesEstimate) ?? 0;
    lines.push({
      key: 'taxes',
      label: 'Taxes & fees',
      amount: quotedTaxesSum + extraEst,
      source: extraEst > 0 ? 'user_estimate' : 'live_quote',
      detail:
        extraEst > 0
          ? `₹${Math.round(quotedTaxesSum).toLocaleString('en-IN')} quoted + ₹${Math.round(extraEst).toLocaleString('en-IN')} user estimate`
          : 'Supplied by authorized provider quotes',
    });
  } else {
    const estTaxes = positiveOrNull(a.taxesAndFeesEstimate);
    lines.push({
      key: 'taxes',
      label: 'Taxes & fees',
      amount: estTaxes,
      source: estTaxes !== null ? 'user_estimate' : 'missing',
      detail: estTaxes !== null ? 'User estimate for booking/platform taxes' : 'Not quoted yet',
    });
  }

  // Optional contingency buffer
  const contingencyEst = positiveOrNull(a.contingencyEstimate);
  lines.push({
    key: 'contingency',
    label: 'Contingency (optional)',
    amount: contingencyEst,
    source: contingencyEst !== null ? 'user_estimate' : 'missing',
    detail:
      contingencyEst !== null
        ? 'Optional buffer added by you for unexpected costs'
        : 'Optional buffer (none added)',
  });

  const liveQuotesTotal = lines
    .filter((l) => l.source === 'live_quote' && l.amount !== null)
    .reduce((sum, l) => sum + (l.amount ?? 0), 0);

  const userEstimatesTotal = lines
    .filter((l) => l.source === 'user_estimate' && l.amount !== null)
    .reduce((sum, l) => sum + (l.amount ?? 0), 0);

  const plannedTotal = liveQuotesTotal + userEstimatesTotal;
  const missingCategories = lines
    .filter((l) => l.source === 'missing' && l.key !== 'contingency')
    .map((l) => l.label);
  const hasOnlyPartialData = missingCategories.length > 0 || userEstimatesTotal > 0;

  const rawBudget =
    typeof plan.budget === 'number' && Number.isFinite(plan.budget) && plan.budget > 0
      ? plan.budget
      : null;
  const difference = rawBudget !== null ? rawBudget - plannedTotal : null;
  const percentUsed = rawBudget !== null ? Math.round((plannedTotal / rawBudget) * 100) : null;
  const isOverBudget = rawBudget !== null && difference !== null && difference < 0;
  const isUnderBudget = rawBudget !== null && difference !== null && difference >= 0;

  return {
    nights,
    travelDays,
    lines,
    liveQuotesTotal,
    userEstimatesTotal,
    plannedTotal,
    missingCategories,
    hasOnlyPartialData,
    budgetTarget: rawBudget,
    difference,
    percentUsed,
    isOverBudget,
    isUnderBudget,
  };
}
