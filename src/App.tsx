/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { EmptyPlanCard } from './components/EmptyPlanCard';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { MapsProvider } from './components/MapsProvider';
import { Modal } from './components/Modal';
import { TripPlanView } from './components/TripPlanView';
import { DEFAULT_PLANS, migrateLegacyBudget, normalizeTripPlan } from './data/tripData';
import { useLocalStorage } from './hooks/useLocalStorage';
import { checkAuthorizedProviders, getInitialProviderStatuses } from './services/providerClient';
import type {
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
import { buildDeviceDataExport, clearRoamLedgerLocalStorage } from './utils/deviceData';
import { buildSearchFingerprint } from './utils/freshness';
import {
  getRoutePath,
  isTrustPageId,
  matchRoute,
  normalizePathname,
  type CanonicalRouteId,
} from './utils/routing';

const LazyTransportView = lazy(() =>
  import('./components/TransportView').then((m) => ({ default: m.TransportView }))
);
const LazyStaysView = lazy(() =>
  import('./components/StaysView').then((m) => ({ default: m.StaysView }))
);
const LazyRidesView = lazy(() =>
  import('./components/RidesView').then((m) => ({ default: m.RidesView }))
);
const LazyFoodView = lazy(() =>
  import('./components/FoodView').then((m) => ({ default: m.FoodView }))
);
const LazyBookingsView = lazy(() =>
  import('./components/BookingsView').then((m) => ({ default: m.BookingsView }))
);
const LazyTrustPage = lazy(() =>
  import('./components/TrustPage').then((m) => ({ default: m.TrustPage }))
);
const LazyNotFoundPage = lazy(() =>
  import('./components/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const LazyManualReferenceModal = lazy(() =>
  import('./components/ManualReferenceModal').then((m) => ({ default: m.ManualReferenceModal }))
);
const LazyReportIssueModal = lazy(() =>
  import('./components/ReportIssueModal').then((m) => ({ default: m.ReportIssueModal }))
);

const PRE_EXISTING_PLAN_IDS = new Set(['plan-pondy', 'plan-mysuru']);
const DEFAULTS_REMOVED_FLAG = 'roamledger_defaults_removed_v1';
const LEGACY_CLEANUP_FLAG = 'roamledger_mock_booking_removed_v1';
const BUDGET_MIGRATION_FLAG = 'roamledger_budget_default_cleared_v1';

function createEntityId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function upsertMetaTag(
  selector: string,
  attrs: Record<string, string>,
  content: string
): void {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMetaTag(selector: string): void {
  const el = document.head.querySelector(selector);
  if (el) el.remove();
}

function upsertCanonicalLink(href: string): void {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function readCurrentPathname(): string {
  if (typeof window === 'undefined') return '/';
  return normalizePathname(window.location.pathname);
}

export default function App() {
  const showToastRef = useRef<(message: string) => void>(() => {});
  const handleStorageError = useCallback(() => {
    showToastRef.current('Could not save on this device (storage full or blocked)');
  }, []);
  const storageOptions = useMemo(() => ({ onError: handleStorageError }), [handleStorageError]);

  const [theme, setTheme] = useLocalStorage<'light' | 'dark'>('roamledger_theme', 'light', storageOptions);
  const [rawPlans, setRawPlans] = useLocalStorage<TripPlan[]>('roamledger_plans', DEFAULT_PLANS, storageOptions);
  const [activePlanId, setActivePlanId] = useLocalStorage<string>('roamledger_active_plan', '', storageOptions);
  const [manualNotes, setManualNotes] = useLocalStorage<ManualBookingNote[]>('roamledger_manual_refs', [], storageOptions);
  const [reports, setReports] = useLocalStorage<ProviderReport[]>('roamledger_provider_reports', [], storageOptions);
  const [selectedQuotes, setSelectedQuotes] = useState<SelectedLiveQuote[]>([]);

  // URL pathname is the single source of truth for page navigation
  const [currentPath, setCurrentPath] = useState<string>(readCurrentPathname);
  const routeMatch = useMemo(() => matchRoute(currentPath), [currentPath]);

  const [toast, setToast] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsBannerDismissed, setMapsBannerDismissed] = useState(false);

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

  // Clear local data modal state
  const [isClearDataModalOpen, setIsClearDataModalOpen] = useState(false);

  const mainRef = useRef<HTMLElement | null>(null);
  const budgetInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const hasNavigatedRef = useRef(false);
  const pendingBudgetScrollRef = useRef(false);

  const isDark = theme === 'dark';

  // Normalize saved plans in memory so pre-update trips work seamlessly without destructively
  // rewriting raw localStorage on load.
  const plans = useMemo(
    () => rawPlans.map((p) => normalizeTripPlan(p)),
    [rawPlans]
  );

  // Sync browser Back / Forward (popstate)
  useEffect(() => {
    const onPopState = () => {
      hasNavigatedRef.current = true;
      setCurrentPath(readCurrentPathname());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync per-route document metadata and robots noindex for Not found
  useEffect(() => {
    const { meta } = routeMatch;
    document.title = meta.title;
    upsertMetaTag('meta[name="description"]', { name: 'description' }, meta.description);
    upsertCanonicalLink(meta.canonicalUrl);
    upsertMetaTag('meta[property="og:url"]', { property: 'og:url' }, meta.canonicalUrl);
    upsertMetaTag('meta[property="og:title"]', { property: 'og:title' }, meta.title);
    upsertMetaTag('meta[property="og:description"]', { property: 'og:description' }, meta.description);
    upsertMetaTag('meta[name="twitter:title"]', { name: 'twitter:title' }, meta.title);
    upsertMetaTag('meta[name="twitter:description"]', { name: 'twitter:description' }, meta.description);

    if (meta.noindex) {
      upsertMetaTag('meta[name="robots"]', { name: 'robots' }, 'noindex');
    } else {
      removeMetaTag('meta[name="robots"]');
    }
  }, [routeMatch]);

  // Move focus & scroll to top only on client-side route changes (never steal focus on initial load)
  useEffect(() => {
    if (!hasNavigatedRef.current) return;
    if (pendingBudgetScrollRef.current) {
      pendingBudgetScrollRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    const timer = window.setTimeout(() => {
      mainRef.current?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [currentPath]);

  // Handle initial direct load with #budget-section hash on "/"
  useEffect(() => {
    if (window.location.hash === '#budget-section' && routeMatch.id === 'plan') {
      const timer = window.setTimeout(() => {
        const el = document.getElementById('budget-section');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
      return () => window.clearTimeout(timer);
    }
  }, [routeMatch.id]);

  // One-time cleanup of pre-existing seeded plans and legacy mock booking/payment records
  useEffect(() => {
    try {
      if (!window.localStorage.getItem(DEFAULTS_REMOVED_FLAG)) {
        window.localStorage.setItem(DEFAULTS_REMOVED_FLAG, 'true');
        const cleaned = rawPlans.filter((p) => !PRE_EXISTING_PLAN_IDS.has(p.id));
        if (cleaned.length !== rawPlans.length) {
          setRawPlans(cleaned);
        }
        if (PRE_EXISTING_PLAN_IDS.has(activePlanId)) {
          setActivePlanId(cleaned[0]?.id || '');
        }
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
    showToastRef.current = showToast;
  }, [showToast]);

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
      showToast(result.summaryMessage);
    } catch {
      showToast('Provider check unavailable right now');
    } finally {
      setIsChecking(false);
    }
  }, [activePlan, currentFingerprint, showToast]);

  const navigateToPath = useCallback(
    (targetPath: string, options?: { replace?: boolean; hash?: string; skipAutoFocus?: boolean }) => {
      const normalized = normalizePathname(targetPath);
      const nextUrl = options?.hash ? `${normalized}${options.hash}` : normalized;
      const isDifferentPath = readCurrentPathname() !== normalized;
      hasNavigatedRef.current = true;
      if (options?.skipAutoFocus) {
        pendingBudgetScrollRef.current = true;
      }
      if (typeof window !== 'undefined') {
        if (options?.replace) {
          window.history.replaceState(null, '', nextUrl);
        } else if (isDifferentPath || (options?.hash && window.location.hash !== options.hash)) {
          window.history.pushState(null, '', nextUrl);
        }
      }
      if (isDifferentPath) {
        setCurrentPath(normalized);
      } else if (!options?.skipAutoFocus) {
        window.scrollTo({ top: 0, behavior: 'auto' });
        window.setTimeout(() => {
          mainRef.current?.focus({ preventScroll: true });
        }, 0);
      }
    },
    []
  );

  const handleNavigate = useCallback(
    (routeId: CanonicalRouteId) => {
      navigateToPath(getRoutePath(routeId));
    },
    [navigateToPath]
  );

  const handleSelectBudget = useCallback(() => {
    navigateToPath('/', { hash: '#budget-section', skipAutoFocus: true });
    window.setTimeout(() => {
      const el = document.getElementById('budget-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (budgetInputRef.current) {
        budgetInputRef.current.focus();
      } else {
        mainRef.current?.focus({ preventScroll: true });
      }
    }, 80);
  }, [navigateToPath]);

  const handleExportData = useCallback(() => {
    try {
      const payload = buildDeviceDataExport({
        theme,
        activePlanId,
        plans,
        manualReferences: manualNotes,
        providerReports: reports,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const link = document.createElement('a');
      link.href = url;
      link.download = `roamledger-backup-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('Exported your device data as JSON');
    } catch {
      showToast('Could not export device data right now');
    }
  }, [theme, activePlanId, plans, manualNotes, reports, showToast]);

  const handleConfirmClearData = useCallback(() => {
    try {
      clearRoamLedgerLocalStorage(window.localStorage);
    } catch {
      // ignore storage errors while clearing in-memory state
    }
    setRawPlans([]);
    setActivePlanId('');
    setManualNotes([]);
    setReports([]);
    setTheme('light');
    setSelectedQuotes([]);
    setLiveOffers([]);
    setLastCheckedAt(null);
    setLastCheckedFingerprint('');
    setAdapterStatuses(getInitialProviderStatuses());
    navigateToPath('/');
    setIsClearDataModalOpen(false);
    showToast('Cleared all RoamLedger data from this device');
  }, [
    setRawPlans,
    setActivePlanId,
    setManualNotes,
    setReports,
    setTheme,
    navigateToPath,
    showToast,
  ]);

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
        id: refModalTarget.existingNote?.id || createEntityId('ref'),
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
        id: createEntityId('rpt'),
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
        id: createEntityId('plan'),
        name: `${data.dest} Trip`,
      });
      setRawPlans((prev) => [...prev, newPlan]);
      setActivePlanId(newPlan.id);
      navigateToPath('/');
      showToast(`Created ${newPlan.name} (saved on this device)`);
    },
    [setRawPlans, setActivePlanId, navigateToPath, showToast]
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
      const nextPlans = rawPlans.filter((p) => p.id !== id);
      setRawPlans(nextPlans);
      if (activePlanId === id) {
        setActivePlanId(nextPlans[0]?.id || '');
      }
      setManualNotes((prev) => prev.filter((n) => n.planId !== id));
      setReports((prev) => prev.filter((r) => r.planId !== id));
      showToast('Deleted trip plan');
    },
    [activePlanId, rawPlans, setActivePlanId, setManualNotes, setReports, setRawPlans, showToast]
  );

  const loadingFallback = (
    <div
      role="status"
      className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-6 text-center font-label text-[13px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant"
    >
      Loading page…
    </div>
  );

  return (
    <MapsProvider>
      <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body transition-colors duration-150">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-light-primary focus:text-light-on-primary focus:font-label focus:text-[13px] focus:font-semibold focus:shadow-md"
        >
          Skip to main content
        </a>

        {mapsQuotaExceeded && !mapsBannerDismissed ? (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3">
            <span className="text-center">
              Map view is unavailable right now — manual text search still works.
            </span>
            <button
              type="button"
              onClick={() => setMapsBannerDismissed(true)}
              className="shrink-0 underline font-semibold text-amber-950 hover:text-amber-800 min-h-[44px] px-2"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <Header
          isDark={isDark}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          activeRouteId={routeMatch.id}
          onNavigate={handleNavigate}
          bookedCount={recordedCount}
        />

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 w-full max-w-md lg:max-w-6xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-8 lg:pb-12 focus:outline-none"
        >
          {isTrustPageId(routeMatch.id) ? (
            <Suspense fallback={loadingFallback}>
              <LazyTrustPage page={routeMatch.id} onNavigate={handleNavigate} />
            </Suspense>
          ) : routeMatch.id === 'not_found' ? (
            <Suspense fallback={loadingFallback}>
              <LazyNotFoundPage pathname={routeMatch.canonicalPath} onNavigate={handleNavigate} />
            </Suspense>
          ) : !activePlan || !budgetSummary ? (
            <EmptyPlanCard
              mapsQuotaExceeded={mapsQuotaExceeded}
              onCreatePlan={handleCreatePlan}
            />
          ) : routeMatch.id === 'plan' ? (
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
          ) : (
            <Suspense fallback={loadingFallback}>
              {routeMatch.id === 'transport' ? (
                <LazyTransportView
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

              {routeMatch.id === 'stays' ? (
                <LazyStaysView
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

              {routeMatch.id === 'rides' ? (
                <LazyRidesView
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

              {routeMatch.id === 'food' ? (
                <LazyFoodView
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

              {routeMatch.id === 'bookings' ? (
                <LazyBookingsView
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
            </Suspense>
          )}
        </main>

        <Footer
          activeRouteId={routeMatch.id}
          onNavigate={handleNavigate}
          onExportData={handleExportData}
          onRequestClearData={() => setIsClearDataModalOpen(true)}
        />

        {refModalTarget ? (
          <Suspense fallback={null}>
            <LazyManualReferenceModal
              isOpen={Boolean(refModalTarget)}
              providerName={refModalTarget.providerName}
              itemLabel={refModalTarget.itemLabel}
              category={refModalTarget.category}
              existingNote={refModalTarget.existingNote}
              onClose={() => setRefModalTarget(null)}
              onSave={handleSaveManualNote}
              onClear={handleDeleteManualNote}
            />
          </Suspense>
        ) : null}

        {reportTarget ? (
          <Suspense fallback={null}>
            <LazyReportIssueModal
              isOpen={Boolean(reportTarget)}
              providerName={reportTarget.providerName}
              itemLabel={reportTarget.itemLabel}
              onClose={() => setReportTarget(null)}
              onSubmitReport={handleSubmitReport}
            />
          </Suspense>
        ) : null}

        <Modal
          isOpen={isClearDataModalOpen}
          title="Clear device data?"
          subtitle="Local browser storage only"
          closeLabel="Cancel clearing device data"
          maxWidthClass="max-w-md"
          onClose={() => setIsClearDataModalOpen(false)}
        >
          <div className="flex flex-col gap-3 font-body text-[13px] leading-[19px] text-light-on-surface dark:text-dark-on-surface">
            <p>
              This permanently deletes all saved trip plans, self-recorded booking references, issue
              reports, and your theme preference from this browser&apos;s storage.
            </p>
            <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant text-[12px]">
              RoamLedger does not store these records on a server, so cleared data cannot be
              recovered unless you exported a JSON backup first.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleExportData}
                className="px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container font-label text-[12px] font-semibold min-h-[44px]"
              >
                Export first
              </button>
              <button
                type="button"
                onClick={() => setIsClearDataModalOpen(false)}
                className="px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-label text-[12px] font-semibold min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearData}
                className="px-4 py-2 rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold min-h-[44px]"
              >
                Clear all data
              </button>
            </div>
          </div>
        </Modal>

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
          activeRouteId={routeMatch.id}
          bookedCount={recordedCount}
          onSelectTripPlan={() => handleNavigate('plan')}
          onSelectBookings={() => handleNavigate('bookings')}
          onSelectBudget={handleSelectBudget}
        />
      </div>
    </MapsProvider>
  );
}
