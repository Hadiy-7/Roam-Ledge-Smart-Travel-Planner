/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookingCheckoutModal } from './components/BookingCheckoutModal';
import { BookingsView } from './components/BookingsView';
import { BottomNav } from './components/BottomNav';
import { EmptyPlanCard } from './components/EmptyPlanCard';
import { FoodView } from './components/FoodView';
import { Header } from './components/Header';
import { RidesView } from './components/RidesView';
import { StaysView } from './components/StaysView';
import { TransportView } from './components/TransportView';
import { TripPlanView } from './components/TripPlanView';
import { computeEstimate, DEFAULT_PLANS, getCatalogForPlan } from './data/tripData';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useSyncTimer } from './hooks/useSyncTimer';
import type { AppView, BookingRecord, BookingTarget, DirectCallLodge, TripPlan } from './types/travel';

const PRE_EXISTING_PLAN_IDS = new Set(['plan-pondy', 'plan-mysuru']);
const DEFAULTS_REMOVED_FLAG = 'roamledger_defaults_removed_v1';

export default function App() {
  const [theme, setTheme] = useLocalStorage<'light' | 'dark'>('roamledger_theme', 'light');
  const [plans, setPlans] = useLocalStorage<TripPlan[]>('roamledger_plans', DEFAULT_PLANS);
  const [activePlanId, setActivePlanId] = useLocalStorage<string>('roamledger_active_plan', '');
  const [bookingRecords, setBookingRecords] = useLocalStorage<BookingRecord[]>('roamledger_booking_records', []);
  const [savedFoodIds, setSavedFoodIds] = useLocalStorage<string[]>('roamledger_saved_food_ids', []);
  const [activeView, setActiveView] = useState<AppView>('plan');
  const [toast, setToast] = useState<string | null>(null);

  // Checkout / Ticket modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTarget, setModalTarget] = useState<BookingTarget | null>(null);
  const [modalExistingRecord, setModalExistingRecord] = useState<BookingRecord | null>(null);

  const budgetInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const sync = useSyncTimer('All prices & availability sync every 30m');

  const isDark = theme === 'dark';

  // One-time cleanup of the two pre-existing seeded plans from localStorage
  useEffect(() => {
    try {
      if (window.localStorage.getItem(DEFAULTS_REMOVED_FLAG)) return;
      window.localStorage.setItem(DEFAULTS_REMOVED_FLAG, 'true');

      setPlans((prev) => {
        const cleaned = prev.filter((p) => !PRE_EXISTING_PLAN_IDS.has(p.id));
        if (PRE_EXISTING_PLAN_IDS.has(activePlanId)) {
          setActivePlanId(cleaned[0]?.id || '');
        }
        return cleaned;
      });
      setBookingRecords((prev) => prev.filter((r) => !PRE_EXISTING_PLAN_IDS.has(r.planId)));
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    }, 2600);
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

  const catalog = useMemo(
    () => (activePlan ? getCatalogForPlan(activePlan) : null),
    [activePlan]
  );

  const estimate = useMemo(
    () => (activePlan && catalog ? computeEstimate(activePlan, catalog) : null),
    [activePlan, catalog]
  );

  const activePlanRecords = useMemo(
    () => (activePlan ? bookingRecords.filter((r) => r.planId === activePlan.id) : []),
    [bookingRecords, activePlan]
  );

  const bookedItemIds = useMemo(
    () => activePlanRecords.map((r) => r.itemId),
    [activePlanRecords]
  );

  const currentCommittedTotal = useMemo(() => {
    if (!activePlan || !catalog) return 0;
    const recordsSum = activePlanRecords.reduce((sum, r) => sum + r.totalAmount, 0);
    const savedFoodSum = catalog.foodSpots
      .filter((f) => savedFoodIds.includes(f.id))
      .reduce((sum, f) => sum + f.pricePerMeal * activePlan.travellers, 0);
    return recordsSum + savedFoodSum;
  }, [activePlanRecords, catalog, savedFoodIds, activePlan]);

  const activeBookedCount = useMemo(() => {
    if (!catalog) return 0;
    const foodCount = catalog.foodSpots.filter((f) => savedFoodIds.includes(f.id)).length;
    return activePlanRecords.length + foodCount;
  }, [activePlanRecords.length, catalog, savedFoodIds]);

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

  const handleOpenBooking = useCallback(
    (target: BookingTarget) => {
      if (!activePlan) return;
      const existing = bookingRecords.find(
        (r) => r.planId === activePlan.id && r.itemId === target.item.id
      );
      setModalTarget(target);
      setModalExistingRecord(existing || null);
      setModalOpen(true);
    },
    [bookingRecords, activePlan]
  );

  const handleViewTicket = useCallback((record: BookingRecord) => {
    setModalTarget(null);
    setModalExistingRecord(record);
    setModalOpen(true);
  }, []);

  const handleConfirmBooking = useCallback(
    (record: BookingRecord) => {
      setBookingRecords((prev) => [
        record,
        ...prev.filter((r) => !(r.planId === record.planId && r.itemId === record.itemId)),
      ]);
      showToast(`Confirmed ${record.referenceCode}`);
    },
    [setBookingRecords, showToast]
  );

  const handleCancelBooking = useCallback(
    (recordId: string, title: string) => {
      setBookingRecords((prev) => prev.filter((r) => r.id !== recordId));
      showToast(`Cancelled ${title}`);
    },
    [setBookingRecords, showToast]
  );

  const handleToggleSaveFood = useCallback(
    (id: string, label: string) => {
      setSavedFoodIds((prev) => {
        if (prev.includes(id)) {
          showToast(`Removed ${label} from plan`);
          return prev.filter((item) => item !== id);
        }
        showToast(`Added ${label} to plan`);
        return [...prev, id];
      });
    },
    [setSavedFoodIds, showToast]
  );

  const handleCallLodge = useCallback(
    (lodge: DirectCallLodge) => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(lodge.phoneDisplay).catch(() => {});
      }
      showToast(`Dialing ${lodge.name} (${lodge.phoneDisplay})`);
    },
    [showToast]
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
    setPlans((prev) => {
      const idx = prev.findIndex((p) => p.id === activePlan.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...activePlan };
        return copy;
      }
      return [...prev, activePlan];
    });
    showToast(`Saved ${activePlan.name}`);
  }, [activePlan, setPlans, showToast]);

  const handleCreatePlan = useCallback(
    (data: Omit<TripPlan, 'id' | 'name'>) => {
      const newPlan: TripPlan = {
        ...data,
        id: `plan-${Date.now()}`,
        name: `${data.dest} Trip`,
      };
      setPlans((prev) => [...prev, newPlan]);
      setActivePlanId(newPlan.id);
      setActiveView('plan');
      showToast(`Created ${newPlan.name}`);
    },
    [setPlans, setActivePlanId, showToast]
  );

  const handleUpdatePlan = useCallback(
    (id: string, patch: Partial<TripPlan>) => {
      setPlans((prev) =>
        prev.map((plan) => (plan.id === id ? { ...plan, ...patch } : plan))
      );
    },
    [setPlans]
  );

  const handleDeletePlan = useCallback(
    (id: string) => {
      setPlans((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (activePlanId === id) {
          setActivePlanId(next[0]?.id || '');
        }
        return next;
      });
      setBookingRecords((prev) => prev.filter((r) => r.planId !== id));
      showToast('Deleted trip plan');
    },
    [activePlanId, setActivePlanId, setBookingRecords, setPlans, showToast]
  );

  const handleUpdateRoute = useCallback(
    (origin: string, dest: string) => {
      if (!activePlan) return;
      handleUpdatePlan(activePlan.id, { origin, dest });
      showToast(`Updated route to ${origin} → ${dest}`);
    },
    [activePlan, handleUpdatePlan, showToast]
  );

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body transition-colors duration-150">
      <Header
        isDark={isDark}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        activeView={activeView}
        onNavigate={handleNavigate}
        bookedCount={activeBookedCount}
      />

      <main className="flex-1 w-full max-w-md lg:max-w-6xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-24 lg:pb-12">
        {!activePlan || !catalog || !estimate ? (
          <EmptyPlanCard onCreatePlan={handleCreatePlan} />
        ) : (
          <>
            {activeView === 'plan' ? (
              <TripPlanView
                plans={plans}
                activePlan={activePlan}
                catalog={catalog}
                estimate={estimate}
                sync={sync}
                bookedIds={bookedItemIds}
                savedFoodIds={savedFoodIds}
                onOpenBooking={handleOpenBooking}
                onToggleSaveFood={handleToggleSaveFood}
                onCallLodge={handleCallLodge}
                onNavigate={handleNavigate}
                onSelectPlan={handleSelectPlan}
                onSavePlan={handleSavePlan}
                onCreatePlan={handleCreatePlan}
                onUpdatePlan={handleUpdatePlan}
                onDeletePlan={handleDeletePlan}
                budgetInputRef={budgetInputRef}
              />
            ) : null}

            {activeView === 'transport' ? (
              <TransportView
                activePlan={activePlan}
                catalog={catalog}
                estimate={estimate}
                sync={sync}
                bookedIds={bookedItemIds}
                onOpenBooking={handleOpenBooking}
                onUpdateRoute={handleUpdateRoute}
                onBack={() => handleNavigate('plan')}
              />
            ) : null}

            {activeView === 'stays' ? (
              <StaysView
                catalog={catalog}
                estimate={estimate}
                sync={sync}
                bookedIds={bookedItemIds}
                onOpenBooking={handleOpenBooking}
                onCallLodge={handleCallLodge}
                onBack={() => handleNavigate('plan')}
              />
            ) : null}

            {activeView === 'rides' ? (
              <RidesView
                catalog={catalog}
                estimate={estimate}
                placesSummary={activePlan.places}
                sync={sync}
                bookedIds={bookedItemIds}
                onOpenBooking={handleOpenBooking}
                onBack={() => handleNavigate('plan')}
              />
            ) : null}

            {activeView === 'food' ? (
              <FoodView
                catalog={catalog}
                estimate={estimate}
                sync={sync}
                savedFoodIds={savedFoodIds}
                onToggleSaveFood={handleToggleSaveFood}
                onBack={() => handleNavigate('plan')}
              />
            ) : null}

            {activeView === 'bookings' ? (
              <BookingsView
                activePlan={activePlan}
                catalog={catalog}
                bookingRecords={bookingRecords}
                savedFoodIds={savedFoodIds}
                onViewTicket={handleViewTicket}
                onCancelBooking={handleCancelBooking}
                onToggleSaveFood={handleToggleSaveFood}
                onNavigate={handleNavigate}
              />
            ) : null}
          </>
        )}
      </main>

      {activePlan ? (
        <BookingCheckoutModal
          isOpen={modalOpen}
          target={modalTarget}
          existingRecord={modalExistingRecord}
          activePlan={activePlan}
          currentCommittedTotal={currentCommittedTotal}
          onClose={() => setModalOpen(false)}
          onConfirmBooking={handleConfirmBooking}
          onCancelBooking={handleCancelBooking}
          onViewAllBookings={() => handleNavigate('bookings')}
        />
      ) : null}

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
        bookedCount={activeBookedCount}
        onSelectTripPlan={() => handleNavigate('plan')}
        onSelectBookings={() => handleNavigate('bookings')}
        onSelectBudget={handleSelectBudget}
      />
    </div>
  );
}
