/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookingsView } from './components/BookingsView';
import { BottomNav } from './components/BottomNav';
import { EmptyPlanCard } from './components/EmptyPlanCard';
import { FoodView } from './components/FoodView';
import { Header } from './components/Header';
import { ManualReferenceModal } from './components/ManualReferenceModal';
import { MapsProvider } from './components/MapsProvider';
import { ReportIssueModal } from './components/ReportIssueModal';
import { RidesView } from './components/RidesView';
import { StaysView } from './components/StaysView';
import { TransportView } from './components/TransportView';
import { TripPlanView } from './components/TripPlanView';
import { DEFAULT_PLANS, migrateLegacyBudget, normalizeTripPlan } from './data/tripData';
import { useLocalStorage } from './hooks/useLocalStorage';
import { checkAuthorizedProviders, getInitialProviderStatuses } from './services/providerClient';
import type {
  AppView,
  AvailabilityStatus,
  LiveOffer,
  ManualBookingNote,
  ProviderAdapterStatus,
  ProviderCategory,
  ProviderHandoff,
  ProviderReport,
  SelectedLiveQuote,
  TripPlan,
} from './types/travel';
import { computeBudgetSummary } from './utils/budget';
import { buildSearchFingerprint } from './utils/freshness';

const PRE_EXISTING_PLAN_IDS = new Set(['plan-pondy', 'plan-mysuru']);
const DEFAULTS_REMOVED_FLAG = 'roamledger_defaults_removed_v1';
const LEGACY_CLEANUP_FLAG = 'roamledger_mock_booking_removed_v1';
const BUDGET_MIGRATION_FLAG = 'roamledger_budget_default_cleared_v1';

export default function App() {
  const [theme, setTheme] = useLocalStorage<'light' | 'dark'>('roamledger_theme', 'light');
  const [rawPlans, setRawPlans] = useLocalStorage<TripPlan[]>('roamledger_plans', DEFAULT_PLANS);
  const [activePlanId, setActivePlanId] = useLocalStorage<string>('roamledger_active_plan', '');
  const [manualNotes, setManualNotes] = useLocalStorage<ManualBookingNote[]>('roamledger_manual_refs', []);
  const [reports, setReports] = useLocalStorage<ProviderReport[]>('roamledger_provider_reports', []);
  const [selectedQuotes, setSelectedQuotes] = useState<SelectedLiveQuote[]>([]);

  const [activeView, setActiveView] = useState<AppView>('plan');
  const [toast, setToast] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Live provider check state (scoped strictly to current search fingerprint)
  const [adapterStatuses, setAdapterStatuses] = useState<ProviderAdapterStatus[]>(() =>
    getInitialProviderStatuses()
  );
  const [liveOffers, setLiveOffers] = useState<LiveOffer[]>([]);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [lastCheckedFingerprint, setLastCheckedFingerprint] = useState<string>('');
  const [isChecking, setIsChecking] = useState(false);

  // Manual booking reference modal state
  const [refModalTarget, setRefModalTarget] = useState<{
    providerName: string;
    itemLabel: string;
    category: ProviderCategory;
    existingNote: ManualBookingNote | null;
  } | null>(null);

  // Report incorrect result modal state
  const [reportTarget, setReportTarget] = useState<{
    providerName: string;
    itemLabel: string;
  } | null>(null);

  const budgetInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const isDark = theme === 'dark';

  // Normalize saved plans so pre-update trips seamlessly gain new search fields
  const plans = useMemo(
    () => rawPlans.map((p) => normalizeTripPlan(p)),
    [rawPlans]
  );

  // One-time cleanup of pre-existing seeded plans and legacy mock booking/payment records
  useEffect(() => {
    try {
      if (!window.localStorage.getItem(DEFAULTS_REMOVED_FLAG)) {
        window.localStorage.setItem(DEFAULTS_REMOVED_FLAG, 'true');
        setRawPlans((prev) => {
          const cleaned = prev.filter((p) => !PRE_EXISTING_PLAN_IDS.has(p.id));
          if (PRE_EXISTING_PLAN_IDS.has(activePlanId)) {
            setActivePlanId(cleaned[0]?.id || '');
          }
          return cleaned;
        });
      }

      if (!window.localStorage.getItem(LEGACY_CLEANUP_FLAG)) {
        window.localStorage.removeItem('roamledger_booking_records');
        window.localStorage.removeItem('roamledger_saved_food_ids');
        window.localStorage.removeItem('roamledger_booked_ids');
        window.localStorage.setItem(LEGACY_CLEANUP_FLAG, 'true');
      }

      if (!window.localStorage.getItem(BUDGET_MIGRATION_FLAG)) {
        window.localStorage.setItem(BUDGET_MIGRATION_FLAG, 'true');
        setRawPlans((prev) =>
          prev.map((p) => {
            const migrated = migrateLegacyBudget(p);
            return {
              ...p,
              budget: migrated.budget,
              budgetIsUserSet: migrated.budgetIsUserSet,
            };
          })
        );
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const activePlan = useMemo<TripPlan | null>(
    () => (plans.length > 0 ? plans.find((p) => p.id === activePlanId) || plans[0] : null),
    [plans, activePlanId]
  );

  const currentFingerprint = useMemo(
    () => (activePlan ? buildSearchFingerprint(activePlan) : ''),
    [activePlan]
  );

  // Never reuse another trip's or stale inputs' provider results when search parameters change
  useEffect(() => {
    if (!currentFingerprint) {
      setLiveOffers([]);
      setSelectedQuotes([]);
      setLastCheckedAt(null);
      setLastCheckedFingerprint('');
      setAdapterStatuses(getInitialProviderStatuses());
      return;
    }
    if (lastCheckedFingerprint && lastCheckedFingerprint !== currentFingerprint) {
      setLiveOffers([]);
      setSelectedQuotes((prev) => prev.filter((q) => q.fingerprint === currentFingerprint));
      setLastCheckedAt(null);
      setLastCheckedFingerprint('');
      setAdapterStatuses(getInitialProviderStatuses());
    }
  }, [currentFingerprint, lastCheckedFingerprint]);

  const providerStatusesMap = useMemo<Record<string, AvailabilityStatus>>(() => {
    const map: Record<string, AvailabilityStatus> = {};
    for (const s of adapterStatuses) {
      map[s.providerId] = s.status;
    }
    return map;
  }, [adapterStatuses]);

  const budgetSummary = useMemo(
    () =>
      activePlan
        ? computeBudgetSummary(activePlan, selectedQuotes, currentFingerprint)
        : null,
    [activePlan, selectedQuotes, currentFingerprint]
  );

  const recordedCount = useMemo(
    () =>
      activePlan
        ? manualNotes.filter(
            (n) => n.planId === activePlan.id && n.status === 'self_recorded'
          ).length
        : 0,
    [manualNotes, activePlan]
  );

  const handleRefreshCheck = useCallback(async () => {
    if (!activePlan) return;
    setIsChecking(true);
    try {
      const result = await checkAuthorizedProviders(activePlan);
      setAdapterStatuses(result.statuses);
      setLiveOffers(result.offers);
      setLastCheckedAt(result.checkedAt);
      setLastCheckedFingerprint(currentFingerprint);
      showToast('Checked provider connections—no live APIs connected yet');
    } catch {
      showToast('Provider check unavailable right now');
    } finally {
      setIsChecking(false);
    }
  }, [activePlan, currentFingerprint, showToast]);

  const handleNavigate = useCallback((view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectBudget = useCallback(() => {
    setActiveView('plan');
    window.setTimeout(() => {
      const el = document.getElementById('budget-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      budgetInputRef.current?.focus();
    }, 80);
  }, []);

  const handleProviderOpened = useCallback(
    (providerName: string) => {
      showToast(`Opened ${providerName} · Status stays Not booked until you record a ref`);
    },
    [showToast]
  );

  const handleOpenRecordReference = useCallback(
    (handoff: ProviderHandoff) => {
      if (!activePlan) return;
      const existing =
        manualNotes.find(
          (n) =>
            n.planId === activePlan.id &&
            n.providerName === handoff.providerName &&
            n.category === handoff.category
        ) || null;
      setRefModalTarget({
        providerName: handoff.providerName,
        itemLabel: handoff.routeLabel
          ? `${handoff.providerName} · ${handoff.routeLabel}`
          : handoff.providerName,
        category: handoff.category,
        existingNote: existing,
      });
    },
    [activePlan, manualNotes]
  );

  const handleEditManualNote = useCallback((note: ManualBookingNote) => {
    setRefModalTarget({
      providerName: note.providerName,
      itemLabel: note.itemLabel,
      category: note.category,
      existingNote: note,
    });
  }, []);

  const handleSaveManualNote = useCallback(
    (data: { referenceCode: string; quotedAmount: number | null; notes: string }) => {
      if (!activePlan || !refModalTarget) return;
      const nowIso = new Date().toISOString();
      const note: ManualBookingNote = {
        id: refModalTarget.existingNote?.id || `ref-${Date.now()}`,
        planId: activePlan.id,
        category: refModalTarget.category,
        providerName: refModalTarget.providerName,
        itemLabel: refModalTarget.itemLabel,
        status: 'self_recorded',
        referenceCode: data.referenceCode,
        recordedAt: nowIso,
        quotedAmount: data.quotedAmount,
        notes: data.notes,
      };
      setManualNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
      showToast(`Saved reference for ${refModalTarget.providerName} on this device`);
    },
    [activePlan, refModalTarget, setManualNotes, showToast]
  );

  const handleDeleteManualNote = useCallback(
    (noteId: string) => {
      setManualNotes((prev) => prev.filter((n) => n.id !== noteId));
      showToast('Marked as Not booked');
    },
    [setManualNotes, showToast]
  );

  const handleOpenReportIssue = useCallback((providerName: string, itemLabel: string) => {
    setReportTarget({ providerName, itemLabel });
  }, []);

  const handleSubmitReport = useCallback(
    (data: { reason: ProviderReport['reason']; details: string }) => {
      if (!activePlan || !reportTarget) return;
      const nextReport: ProviderReport = {
        id: `rpt-${Date.now()}`,
        planId: activePlan.id,
        providerName: reportTarget.providerName,
        itemLabel: reportTarget.itemLabel,
        reason: data.reason,
        details: data.details,
        createdAt: new Date().toISOString(),
        status: 'saved_locally',
      };
      setReports((prev) => [nextReport, ...prev]);
      showToast('Report saved on this device');
    },
    [activePlan, reportTarget, setReports, showToast]
  );

  const handleDeleteReport = useCallback(
    (reportId: string) => {
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      showToast('Removed report');
    },
    [setReports, showToast]
  );

  const handleSelectPlan = useCallback(
    (id: string) => {
      setActivePlanId(id);
      const plan = plans.find((p) => p.id === id);
      if (plan) {
        showToast(`Loaded ${plan.name}`);
      }
    },
    [plans, setActivePlanId, showToast]
  );

  const handleSavePlan = useCallback(() => {
    if (!activePlan) return;
    setRawPlans((prev) => {
      const idx = prev.findIndex((p) => p.id === activePlan.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...activePlan };
        return copy;
      }
      return [...prev, activePlan];
    });
    showToast(`Saved ${activePlan.name} on this device`);
  }, [activePlan, setRawPlans, showToast]);

  const handleCreatePlan = useCallback(
    (data: Omit<TripPlan, 'id' | 'name'>) => {
      const newPlan: TripPlan = normalizeTripPlan({
        ...data,
        id: `plan-${Date.now()}`,
        name: `${data.dest} Trip`,
      });
      setRawPlans((prev) => [...prev, newPlan]);
      setActivePlanId(newPlan.id);
      setActiveView('plan');
      showToast(`Created ${newPlan.name} (saved on this device)`);
    },
    [setRawPlans, setActivePlanId, showToast]
  );

  const handleUpdatePlan = useCallback(
    (id: string, patch: Partial<TripPlan>) => {
      setRawPlans((prev) =>
        prev.map((plan) => (plan.id === id ? normalizeTripPlan({ ...plan, ...patch }) : plan))
      );
    },
    [setRawPlans]
  );

  const handleDeletePlan = useCallback(
    (id: string) => {
      setRawPlans((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (activePlanId === id) {
          setActivePlanId(next[0]?.id || '');
        }
        return next;
      });
      setManualNotes((prev) => prev.filter((n) => n.planId !== id));
      setReports((prev) => prev.filter((r) => r.planId !== id));
      showToast('Deleted trip plan');
    },
    [activePlanId, setActivePlanId, setManualNotes, setReports, setRawPlans, showToast]
  );

  return (
    <MapsProvider>
      <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body transition-colors duration-150">
        {mapsQuotaExceeded ? (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        ) : null}

        <Header
          isDark={isDark}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          activeView={activeView}
          onNavigate={handleNavigate}
          bookedCount={recordedCount}
        />

        <main className="flex-1 w-full max-w-md lg:max-w-6xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-24 lg:pb-12">
          {!activePlan || !budgetSummary ? (
            <EmptyPlanCard
              mapsQuotaExceeded={mapsQuotaExceeded}
              onCreatePlan={handleCreatePlan}
            />
          ) : (
            <>
              {activeView === 'plan' ? (
                <TripPlanView
                  plans={plans}
                  activePlan={activePlan}
                  currentFingerprint={currentFingerprint}
                  budgetSummary={budgetSummary}
                  liveOffers={liveOffers}
                  providerStatuses={providerStatusesMap}
                  lastCheckedAt={lastCheckedAt}
                  isChecking={isChecking}
                  manualNotes={manualNotes}
                  onRefreshCheck={handleRefreshCheck}
                  onSelectPlan={handleSelectPlan}
                  onSavePlan={handleSavePlan}
                  onCreatePlan={handleCreatePlan}
                  onUpdatePlan={handleUpdatePlan}
                  onDeletePlan={handleDeletePlan}
                  onNavigate={handleNavigate}
                  onRecordReference={handleOpenRecordReference}
                  onReportIssue={handleOpenReportIssue}
                  onProviderOpened={handleProviderOpened}
                  budgetInputRef={budgetInputRef}
                  mapsQuotaExceeded={mapsQuotaExceeded}
                />
              ) : null}

              {activeView === 'transport' ? (
                <TransportView
                  activePlan={activePlan}
                  currentFingerprint={currentFingerprint}
                  liveOffers={liveOffers}
                  providerStatuses={providerStatusesMap}
                  lastCheckedAt={lastCheckedAt}
                  isChecking={isChecking}
                  manualNotes={manualNotes}
                  onRefreshCheck={handleRefreshCheck}
                  onRecordReference={handleOpenRecordReference}
                  onReportIssue={handleOpenReportIssue}
                  onProviderOpened={handleProviderOpened}
                  onBack={() => handleNavigate('plan')}
                  mapsQuotaExceeded={mapsQuotaExceeded}
                />
              ) : null}

            {activeView === 'stays' ? (
              <StaysView
                activePlan={activePlan}
                nights={budgetSummary.nights}
                currentFingerprint={currentFingerprint}
                liveOffers={liveOffers}
                providerStatus={
                  providerStatusesMap.lodging ||
                  (lastCheckedAt ? 'Provider unavailable' : 'Not checked')
                }
                lastCheckedAt={lastCheckedAt}
                isChecking={isChecking}
                manualNotes={manualNotes}
                onRefreshCheck={handleRefreshCheck}
                onRecordReference={handleOpenRecordReference}
                onReportIssue={handleOpenReportIssue}
                onProviderOpened={handleProviderOpened}
                onBack={() => handleNavigate('plan')}
              />
            ) : null}

            {activeView === 'rides' ? (
              <RidesView
                activePlan={activePlan}
                currentFingerprint={currentFingerprint}
                liveOffers={liveOffers}
                providerStatuses={providerStatusesMap}
                lastCheckedAt={lastCheckedAt}
                isChecking={isChecking}
                manualNotes={manualNotes}
                onRefreshCheck={handleRefreshCheck}
                onRecordReference={handleOpenRecordReference}
                onReportIssue={handleOpenReportIssue}
                onProviderOpened={handleProviderOpened}
                onBack={() => handleNavigate('plan')}
              />
            ) : null}

            {activeView === 'food' ? (
              <FoodView
                activePlan={activePlan}
                providerStatus={
                  providerStatusesMap.places ||
                  (lastCheckedAt ? 'Provider unavailable' : 'Not checked')
                }
                lastCheckedAt={lastCheckedAt}
                isChecking={isChecking}
                onRefreshCheck={handleRefreshCheck}
                onRecordReference={handleOpenRecordReference}
                onReportIssue={handleOpenReportIssue}
                onProviderOpened={handleProviderOpened}
                onBack={() => handleNavigate('plan')}
              />
            ) : null}

            {activeView === 'bookings' ? (
              <BookingsView
                activePlan={activePlan}
                manualNotes={manualNotes}
                reports={reports}
                adapterStatuses={adapterStatuses}
                onEditNote={handleEditManualNote}
                onDeleteNote={handleDeleteManualNote}
                onDeleteReport={handleDeleteReport}
                onNavigate={handleNavigate}
              />
            ) : null}
          </>
        )}
      </main>

      <ManualReferenceModal
        isOpen={Boolean(refModalTarget)}
        providerName={refModalTarget?.providerName || ''}
        itemLabel={refModalTarget?.itemLabel || ''}
        category={refModalTarget?.category || 'train'}
        existingNote={refModalTarget?.existingNote}
        onClose={() => setRefModalTarget(null)}
        onSave={handleSaveManualNote}
        onClear={handleDeleteManualNote}
      />

      <ReportIssueModal
        isOpen={Boolean(reportTarget)}
        providerName={reportTarget?.providerName || ''}
        itemLabel={reportTarget?.itemLabel || ''}
        onClose={() => setReportTarget(null)}
        onSubmitReport={handleSubmitReport}
      />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-md bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface font-label text-[12px] font-semibold shadow-md whitespace-nowrap max-w-[90vw] truncate"
        >
          {toast}
        </div>
      ) : null}

      <BottomNav
        activeView={activeView}
        bookedCount={recordedCount}
        onSelectTripPlan={() => handleNavigate('plan')}
        onSelectBookings={() => handleNavigate('bookings')}
        onSelectBudget={handleSelectBudget}
      />
    </div>
    </MapsProvider>
  );
}
