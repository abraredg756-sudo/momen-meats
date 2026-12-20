import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  ClipboardList,
  Cloud,
  CloudOff,
  Home,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AddDebtSheet } from './components/AddDebtSheet';
import { IosInstallBanner } from './components/IosInstallBanner';
import { PaymentSheet } from './components/PaymentSheet';
import { PinLockScreen } from './components/PinLockScreen';
import { UpdateModal } from './components/UpdateModal';
import { APP_NAME, APP_VERSION } from './constants/app';
import { db, ensureInitialData } from './db/indexedDb';
import { DebtsPage } from './pages/DebtsPage';
import { HomePage } from './pages/HomePage';
import { InventoryPage } from './pages/InventoryPage';
import { SettingsPage } from './pages/SettingsPage';
import {
  getSyncState,
  initSyncEngine,
  subscribeSyncState,
  syncAllNow,
} from './services/syncEngine';
import { checkForAppUpdate } from './services/updater';
import type {
  ActiveTab,
  Customer,
  CustomerWithBalance,
  SyncState,
  UpdateInfo,
} from './types/models';
import { getTodayISO } from './utils/format';

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [tabFilter, setTabFilter] = useState<string | undefined>(undefined);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  // Global quick sheets
  const [addDebtOpen, setAddDebtOpen] = useState(false);
  const [addDebtCustomerId, setAddDebtCustomerId] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentCustomerId, setPaymentCustomerId] = useState<string | null>(null);

  // PIN unlock session state
  const [pinUnlocked, setPinUnlocked] = useState(false);

  // Sync state
  const [syncState, setSyncState] = useState<SyncState>(getSyncState());

  // Auto-updater state
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMessage, setUpdateCheckMessage] = useState<string | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Initialize local DB + Sync Engine + Silent startup update check
  useEffect(() => {
    let mounted = true;
    void (async () => {
      await ensureInitialData();
      if (!mounted) return;
      setReady(true);
      initSyncEngine();

      // Silent auto-update check on startup
      if (navigator.onLine) {
        try {
          const info = await checkForAppUpdate();
          if (mounted && info.hasUpdate) {
            setUpdateInfo(info);
            setUpdateModalOpen(true);
          }
        } catch {
          // Silent on startup
        }
      }
    })();

    const unsub = subscribeSyncState((s) => {
      if (mounted) setSyncState(s);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  // Android hardware back button handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const subPromise = CapApp.addListener('backButton', () => {
      if (updateModalOpen) {
        setUpdateModalOpen(false);
      } else if (addDebtOpen) {
        setAddDebtOpen(false);
      } else if (paymentOpen) {
        setPaymentOpen(false);
      } else if (selectedCustomerId) {
        setSelectedCustomerId(null);
      } else if (activeTab !== 'home') {
        setActiveTab('home');
      } else {
        void CapApp.exitApp();
      }
    });
    return () => {
      void subPromise.then((h) => h.remove());
    };
  }, [updateModalOpen, addDebtOpen, paymentOpen, selectedCustomerId, activeTab]);

  // Live IndexedDB queries
  const todayISO = getTodayISO();

  const settings = useLiveQuery(() => db.app_settings.get('default'), [], undefined);

  const products = useLiveQuery(
    async () => {
      const all = await db.products.toArray();
      return all
        .filter((p) => !p.deleted_at && p.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'ar'));
    },
    [],
    []
  );

  const todayInventory = useLiveQuery(
    () =>
      db.daily_inventory
        .where('inventory_date')
        .equals(todayISO)
        .filter((r) => !r.deleted_at)
        .toArray(),
    [todayISO],
    []
  );

  const rawCustomers = useLiveQuery(
    async () => {
      const all = await db.customers.toArray();
      return all.filter((c) => !c.deleted_at);
    },
    [],
    []
  );

  const transactions = useLiveQuery(
    async () => {
      const all = await db.debt_transactions.toArray();
      return all.filter((t) => !t.deleted_at);
    },
    [],
    []
  );

  const allCustomersMap = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const c of rawCustomers) map.set(c.id, c);
    return map;
  }, [rawCustomers]);

  const customersWithBalance = useMemo<CustomerWithBalance[]>(() => {
    const grouped = new Map<
      string,
      { debt: number; paid: number; lastAt: string; count: number }
    >();

    for (const tx of transactions) {
      const cur = grouped.get(tx.customer_id) || {
        debt: 0,
        paid: 0,
        lastAt: '',
        count: 0,
      };
      if (tx.type === 'debt') cur.debt += tx.amount;
      else cur.paid += tx.amount;
      cur.count += 1;
      if (!cur.lastAt || tx.transaction_date > cur.lastAt) {
        cur.lastAt = tx.transaction_date;
      }
      grouped.set(tx.customer_id, cur);
    }

    return rawCustomers.map((c) => {
      const g = grouped.get(c.id);
      const totalDebt = Math.round((g?.debt ?? 0) * 100) / 100;
      const totalPaid = Math.round((g?.paid ?? 0) * 100) / 100;
      const balance = Math.max(0, Math.round((totalDebt - totalPaid) * 100) / 100);
      return {
        ...c,
        totalDebt,
        totalPaid,
        balance,
        lastActivityAt: g?.lastAt || c.updated_at || c.created_at,
        transactionCount: g?.count ?? 0,
      };
    });
  }, [rawCustomers, transactions]);

  const handleManualCheckUpdates = async (): Promise<UpdateInfo | null> => {
    setCheckingUpdate(true);
    setUpdateCheckMessage(null);
    try {
      const info = await checkForAppUpdate();
      setUpdateInfo(info);
      if (info.hasUpdate) {
        setUpdateModalOpen(true);
      } else {
        setUpdateCheckMessage(`أنت تستخدم أحدث إصدار حالياً (v${APP_VERSION}) ✓`);
      }
      return info;
    } catch {
      showToast('تعذر الاتصال للتحقق من التحديثات');
      return null;
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleNavigateTab = (tab: ActiveTab, filter?: string) => {
    setTabFilter(filter);
    if (tab !== 'debts') {
      setSelectedCustomerId(null);
    }
    setActiveTab(tab);
  };

  const handleSelectCustomerFromHome = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setActiveTab('debts');
  };

  const openAddDebt = (customerId: string | null = null) => {
    setAddDebtCustomerId(customerId);
    setAddDebtOpen(true);
  };

  const openPayment = (customerId: string | null = null) => {
    setPaymentCustomerId(customerId);
    setPaymentOpen(true);
  };

  const showPinLock = Boolean(ready && settings?.pin_enabled && settings?.pin_hash && !pinUnlocked);

  const navItems: { id: ActiveTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'الرئيسية', icon: Home },
    { id: 'inventory', label: 'الأصناف والجرد', icon: ClipboardList },
    { id: 'debts', label: 'الديون', icon: BookOpen },
    { id: 'settings', label: 'الإعدادات', icon: Settings },
  ];

  return (
    <div className="min-h-dvh bg-[#F6F6F7] text-[#1F2429] flex flex-col">
      {showPinLock && settings?.pin_hash && (
        <PinLockScreen expectedHash={settings.pin_hash} onUnlock={() => setPinUnlocked(true)} />
      )}

      {/* Top Burgundy Header */}
      <header className="sticky top-0 z-30 bg-[#8B1E24] text-white shadow-md safe-top">
        <div className="max-w-xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt={APP_NAME}
              className="w-10 h-10 rounded-xl border border-white/25 shadow-sm shrink-0 bg-[#8B1E24]"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black leading-tight truncate">{APP_NAME}</h1>
              <p className="text-[11px] text-white/75 font-semibold truncate">
                الديون والأصناف والجرد اليومي
              </p>
            </div>
          </div>

          {/* Sync Status Pill */}
          <button
            type="button"
            onClick={() => void syncAllNow()}
            aria-label="حالة المزامنة"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/15 active:bg-white/25 text-xs font-extrabold shrink-0 transition-colors"
          >
            {syncState.mode === 'syncing' ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>مزامنة...</span>
              </>
            ) : !syncState.isOnline || syncState.mode === 'offline' ? (
              <>
                <CloudOff className="w-3.5 h-3.5 text-amber-200" />
                <span>بدون نت</span>
              </>
            ) : (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {syncState.pendingCount > 0 ? `متصل (${syncState.pendingCount})` : 'متصل'}
                </span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-4 pb-24">
        {!ready ? (
          <div className="py-24 text-center text-sm font-bold text-[#5C646D]">
            جاري تجهيز البيانات...
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomePage
                products={products}
                todayInventory={todayInventory}
                customers={customersWithBalance}
                allCustomersMap={allCustomersMap}
                transactions={transactions}
                onOpenAddDebt={() => openAddDebt(null)}
                onOpenPayment={() => openPayment(null)}
                onNavigateTab={handleNavigateTab}
                onSelectCustomer={handleSelectCustomerFromHome}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryPage
                products={products}
                initialFilter={tabFilter}
                onToast={showToast}
              />
            )}

            {activeTab === 'debts' && (
              <DebtsPage
                customers={customersWithBalance}
                transactions={transactions}
                initialFilter={tabFilter}
                selectedCustomerId={selectedCustomerId}
                onSelectCustomer={setSelectedCustomerId}
                onOpenAddDebt={(cid) => openAddDebt(cid ?? null)}
                onOpenPayment={(cid) => openPayment(cid ?? null)}
                onToast={showToast}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                settings={settings}
                syncState={syncState}
                checkingUpdate={checkingUpdate}
                updateCheckMessage={updateCheckMessage}
                onCheckUpdates={handleManualCheckUpdates}
                onToast={showToast}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom Tab Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.05)] safe-bottom">
        <div className="max-w-xl mx-auto grid grid-cols-4 h-17 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigateTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 transition-colors relative ${
                  active ? 'text-[#8B1E24]' : 'text-[#5C646D]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 w-10 h-1 rounded-b-full bg-[#8B1E24]" />
                )}
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                <span className={`text-[11px] leading-none ${active ? 'font-black' : 'font-bold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Toast */}
      {toast && (
        <div className="fixed top-20 inset-x-4 z-50 flex justify-center pointer-events-none animate-slide-up">
          <div className="bg-[#1F2429] text-white text-xs sm:text-sm font-extrabold px-4 py-3 rounded-2xl shadow-xl max-w-md text-center">
            {toast}
          </div>
        </div>
      )}

      {/* iPhone PWA Add-to-Home-Screen Banner */}
      <IosInstallBanner />

      {/* Global Quick Modals */}
      <AddDebtSheet
        open={addDebtOpen}
        customers={customersWithBalance}
        products={products}
        preselectedCustomerId={addDebtCustomerId}
        onClose={() => setAddDebtOpen(false)}
        onSaved={showToast}
      />

      <PaymentSheet
        open={paymentOpen}
        customers={customersWithBalance}
        preselectedCustomerId={paymentCustomerId}
        onClose={() => setPaymentOpen(false)}
        onSaved={showToast}
      />

      <UpdateModal
        open={updateModalOpen}
        updateInfo={updateInfo}
        onClose={() => setUpdateModalOpen(false)}
      />
    </div>
  );
}
