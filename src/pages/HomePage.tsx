import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardCheck,
  Package,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';
import { useMemo } from 'react';
import type {
  ActiveTab,
  Customer,
  CustomerWithBalance,
  DailyInventory,
  DebtTransaction,
  Product,
} from '../types/models';
import {
  formatArabicDate,
  formatCurrency,
  formatQty,
  formatTime,
  getTodayISO,
  isSameLocalDay,
  unitLabel,
} from '../utils/format';

interface HomePageProps {
  products: Product[];
  todayInventory: DailyInventory[];
  customers: CustomerWithBalance[];
  allCustomersMap: Map<string, Customer>;
  transactions: DebtTransaction[];
  onOpenAddDebt: () => void;
  onOpenPayment: () => void;
  onNavigateTab: (tab: ActiveTab, filter?: string) => void;
  onSelectCustomer: (customerId: string) => void;
}

interface ActivityItem {
  id: string;
  kind: 'debt' | 'payment' | 'inventory';
  timestamp: string;
  title: string;
  subtitle: string;
  badge: string;
  customerId?: string;
}

export function HomePage({
  products,
  todayInventory,
  customers,
  allCustomersMap,
  transactions,
  onOpenAddDebt,
  onOpenPayment,
  onNavigateTab,
  onSelectCustomer,
}: HomePageProps) {
  const todayISO = getTodayISO();

  const stats = useMemo(() => {
    const indebtedCustomers = customers.filter((c) => c.balance > 0);
    const totalDebts = indebtedCustomers.reduce((sum, c) => sum + c.balance, 0);

    const todayPayments = transactions.filter(
      (tx) => tx.type === 'payment' && isSameLocalDay(tx.transaction_date, todayISO)
    );
    const collectedToday = todayPayments.reduce((sum, tx) => sum + tx.amount, 0);

    const invMap = new Map(todayInventory.map((r) => [r.product_id, r]));
    let totalKg = 0;
    let totalPieces = 0;
    let lowStockCount = 0;
    let availableItemsCount = 0;

    for (const p of products) {
      const rem = invMap.get(p.id)?.remaining_qty ?? 0;
      if (rem > 0) availableItemsCount++;
      if (p.unit === 'kg') totalKg += rem;
      else totalPieces += rem;
      if (p.min_stock_alert > 0 && rem <= p.min_stock_alert) {
        lowStockCount++;
      }
    }

    return {
      totalDebts,
      indebtedCount: indebtedCustomers.length,
      collectedToday,
      todayPaymentsCount: todayPayments.length,
      totalKg,
      totalPieces,
      totalProductsCount: products.length,
      availableItemsCount,
      lowStockCount,
    };
  }, [customers, transactions, todayInventory, products, todayISO]);

  const todayFeed = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];
    const productsMap = new Map(products.map((p) => [p.id, p]));

    for (const tx of transactions) {
      if (!isSameLocalDay(tx.transaction_date, todayISO)) continue;
      const cust = allCustomersMap.get(tx.customer_id);
      items.push({
        id: `tx-${tx.id}`,
        kind: tx.type,
        timestamp: tx.transaction_date,
        title: cust?.name || 'زبون',
        subtitle: tx.description || (tx.type === 'debt' ? 'دين جديد' : 'دفعة سداد'),
        badge: `${tx.type === 'debt' ? '+' : '-'} ${formatCurrency(tx.amount)}`,
        customerId: tx.customer_id,
      });
    }

    for (const inv of todayInventory) {
      if (!isSameLocalDay(inv.updated_at, todayISO)) continue;
      const prod = productsMap.get(inv.product_id);
      if (!prod) continue;
      const u = unitLabel(prod.unit);
      items.push({
        id: `inv-${inv.id}`,
        kind: 'inventory',
        timestamp: inv.updated_at,
        title: `جرد: ${prod.name}`,
        subtitle: `الوارد: ${formatQty(inv.incoming_qty)} ${u} • المتبقي: ${formatQty(inv.remaining_qty)} ${u}`,
        badge: `${formatQty(inv.remaining_qty)} ${u}`,
      });
    }

    return items
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 15);
  }, [transactions, todayInventory, products, allCustomersMap, todayISO]);

  return (
    <div className="space-y-4 pb-6">
      {/* Today Banner */}
      <div className="flex items-center justify-between px-1">
        <div>
          <p className="text-xs font-bold text-[#5C646D]">ملخص اليوم</p>
          <h2 className="text-base font-extrabold text-[#1F2429]">{formatArabicDate(todayISO)}</h2>
        </div>
        <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-[#FDF2F3] text-[#8B1E24] border border-[#8B1E24]/15">
          {stats.totalProductsCount} صنف
        </span>
      </div>

      {/* Stat Cards */}
      <div className="space-y-3">
        {/* Card 1: Total Debts */}
        <button
          type="button"
          onClick={() => onNavigateTab('debts', 'indebted')}
          className="w-full text-right bg-gradient-to-l from-[#8B1E24] to-[#6E151A] text-white rounded-3xl p-5 shadow-md active:scale-[0.99] transition-transform"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white/80">إجمالي الديون عند الناس</p>
              <p className="text-3xl font-black mt-1 tabular-nums tracking-tight">
                {formatCurrency(stats.totalDebts)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Users className="w-6 h-6 text-white" />
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between text-xs font-bold text-white/90">
            <span>عدد الزبائن المدينين: {stats.indebtedCount} زبون</span>
            <span className="underline underline-offset-4">عرض الدفتر ←</span>
          </div>
        </button>

        {/* Cards 2 & 3 side by side */}
        <div className="grid grid-cols-2 gap-3">
          {/* Card 2: Collected Today */}
          <div className="bg-white rounded-3xl p-4 border border-emerald-100 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#5C646D]">المحصّل اليوم</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-xl font-black text-emerald-700 tabular-nums">
                {formatCurrency(stats.collectedToday)}
              </p>
              <p className="text-[11px] font-semibold text-[#5C646D] mt-1">
                {stats.todayPaymentsCount === 0
                  ? 'لا تسديدات اليوم بعد'
                  : `${stats.todayPaymentsCount} دفعة مسددة اليوم`}
              </p>
            </div>
          </div>

          {/* Card 3: Available Stock Today */}
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="text-right bg-white rounded-3xl p-4 border border-gray-100 shadow-xs active:bg-gray-50 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#5C646D]">المتوفر اليوم</span>
              <div className="w-9 h-9 rounded-xl bg-[#FDF2F3] text-[#8B1E24] flex items-center justify-center">
                <Package className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-xl font-black text-[#1F2429] tabular-nums">
                {formatQty(stats.totalKg)} <span className="text-sm font-bold text-[#5C646D]">كجم</span>
              </p>
              <p className="text-[11px] font-semibold text-[#5C646D] mt-1">
                {stats.availableItemsCount} من {stats.totalProductsCount} صنف
                {stats.totalPieces > 0 ? ` • ${formatQty(stats.totalPieces)} قطعة` : ''}
              </p>
            </div>
          </button>
        </div>

        {/* Low stock alert strip if any */}
        {stats.lowStockCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('inventory', 'low')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 active:bg-amber-100 text-right"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-amber-900 truncate">
                تنبيه: {stats.lowStockCount} أصناف قريبة من النفاد أو صفر في جرد اليوم
              </span>
            </div>
            <span className="text-xs font-extrabold text-amber-800 shrink-0">عرض ←</span>
          </button>
        )}
      </div>

      {/* 3 Quick Shortcut Buttons */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-extrabold text-[#1F2429] px-1">إجراءات سريعة</h3>
        <div className="grid grid-cols-1 gap-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenAddDebt}
              className="h-14 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm"
            >
              <Plus className="w-5 h-5" />
              <span>تسجيل دين جديد</span>
            </button>
            <button
              type="button"
              onClick={onOpenPayment}
              className="h-14 rounded-2xl bg-[#15803D] active:bg-[#166534] text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm"
            >
              <Wallet className="w-5 h-5" />
              <span>تسديد دفعة</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="h-13 rounded-2xl bg-white active:bg-gray-50 border-2 border-[#8B1E24]/25 text-[#8B1E24] font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-2xs"
          >
            <ClipboardCheck className="w-5 h-5" />
            <span>تحديث جرد اليوم</span>
          </button>
        </div>
      </div>

      {/* Latest Activity Today */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-[#1F2429]">آخر الحركات المسجلة اليوم</h3>
          <span className="text-xs font-bold text-[#5C646D]">{todayFeed.length} حركة</span>
        </div>

        {todayFeed.length === 0 ? (
          <div className="bg-white rounded-3xl p-7 border border-gray-100 text-center space-y-1">
            <p className="text-sm font-extrabold text-[#1F2429]">لا توجد حركات مسجلة اليوم بعد</p>
            <p className="text-xs text-[#5C646D]">
              استخدم الأزرار السريعة بالأعلى لتسجيل دين أو دفعة أو تحديث جرد اليوم
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-gray-100 divide-y divide-gray-100 overflow-hidden shadow-2xs">
            {todayFeed.map((item) => {
              const isDebt = item.kind === 'debt';
              const isPay = item.kind === 'payment';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.customerId) {
                      onSelectCustomer(item.customerId);
                    } else {
                      onNavigateTab('inventory');
                    }
                  }}
                  className="w-full p-3.5 flex items-center justify-between gap-3 text-right active:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isDebt
                          ? 'bg-red-50 text-red-600'
                          : isPay
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#FDF2F3] text-[#8B1E24]'
                      }`}
                    >
                      {isDebt ? (
                        <ArrowUpRight className="w-5 h-5" />
                      ) : isPay ? (
                        <ArrowDownLeft className="w-5 h-5" />
                      ) : (
                        <Package className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#1F2429] truncate">{item.title}</p>
                      <p className="text-xs text-[#5C646D] truncate mt-0.5">{item.subtitle}</p>
                    </div>
                  </div>

                  <div className="text-left shrink-0">
                    <p
                      className={`text-sm font-black tabular-nums ${
                        isDebt ? 'text-red-600' : isPay ? 'text-emerald-700' : 'text-[#8B1E24]'
                      }`}
                    >
                      {item.badge}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
                      {formatTime(item.timestamp)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
