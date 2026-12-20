import { ArrowUpDown, ChevronLeft, Plus, Search, UserPlus, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CustomerFormSheet } from '../components/CustomerFormSheet';
import { CustomerStatementView } from '../components/CustomerStatementView';
import type { Customer, CustomerWithBalance, DebtTransaction } from '../types/models';
import { formatCurrency, formatShortDate } from '../utils/format';

interface DebtsPageProps {
  customers: CustomerWithBalance[];
  transactions: DebtTransaction[];
  initialFilter?: string;
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string | null) => void;
  onOpenAddDebt: (customerId?: string | null) => void;
  onOpenPayment: (customerId?: string | null) => void;
  onToast: (msg: string) => void;
}

type DebtFilter = 'all' | 'indebted' | 'settled';
type SortBy = 'highest' | 'recent';

export function DebtsPage({
  customers,
  transactions,
  initialFilter,
  selectedCustomerId,
  onSelectCustomer,
  onOpenAddDebt,
  onOpenPayment,
  onToast,
}: DebtsPageProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<DebtFilter>(
    initialFilter === 'indebted' ? 'indebted' : 'all'
  );
  const [sortBy, setSortBy] = useState<SortBy>('highest');
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    if (initialFilter === 'indebted') {
      setFilter('indebted');
    }
  }, [initialFilter]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const selectedCustomerTxs = useMemo(
    () =>
      selectedCustomerId
        ? transactions.filter((t) => t.customer_id === selectedCustomerId)
        : [],
    [transactions, selectedCustomerId]
  );

  const totals = useMemo(() => {
    const indebted = customers.filter((c) => c.balance > 0);
    const settled = customers.filter((c) => c.balance <= 0);
    const totalAmount = indebted.reduce((sum, c) => sum + c.balance, 0);
    return {
      totalAmount,
      allCount: customers.length,
      indebtedCount: indebted.length,
      settledCount: settled.length,
    };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (filter === 'indebted' && c.balance <= 0) return false;
        if (filter === 'settled' && c.balance > 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.phone && c.phone.includes(q)) ||
          (c.note && c.note.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'highest') {
          if (b.balance !== a.balance) return b.balance - a.balance;
          return new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
        }
        return new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
      });
  }, [customers, search, filter, sortBy]);

  if (selectedCustomer) {
    return (
      <>
        <CustomerStatementView
          customer={selectedCustomer}
          transactions={selectedCustomerTxs}
          onBack={() => onSelectCustomer(null)}
          onAddDebt={(cid) => onOpenAddDebt(cid)}
          onAddPayment={(cid) => onOpenPayment(cid)}
          onEditCustomer={(c) => {
            setEditingCustomer(c);
            setCustomerModalOpen(true);
          }}
          onToast={onToast}
        />
        <CustomerFormSheet
          open={customerModalOpen}
          editingCustomer={editingCustomer}
          onClose={() => setCustomerModalOpen(false)}
          onSaved={onToast}
        />
      </>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Top Ledger Header Card */}
      <div className="bg-white rounded-3xl p-4 border border-gray-100 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#5C646D]">إجمالي دفتر الديون</p>
            <p className="text-2xl font-black text-[#8B1E24] tabular-nums">
              {formatCurrency(totals.totalAmount)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingCustomer(null);
                setCustomerModalOpen(true);
              }}
              aria-label="إضافة زبون جديد"
              className="h-11 px-3 rounded-xl bg-gray-100 active:bg-gray-200 text-[#1F2429] font-extrabold text-xs flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              <span>زبون</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddDebt(null)}
              className="h-11 px-3.5 rounded-xl bg-[#8B1E24] active:bg-[#6E151A] text-white font-extrabold text-xs flex items-center gap-1.5 shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              <span>دين جديد</span>
            </button>
          </div>
        </div>

        {/* Instant Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث فوري بالاسم أو رقم الهاتف..."
            className="w-full h-12 pr-10 pl-4 rounded-2xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-sm font-semibold"
          />
        </div>

        {/* Filters & Sort */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            {[
              { key: 'all', label: `الكل (${totals.allCount})` },
              { key: 'indebted', label: `عليهم دين (${totals.indebtedCount})` },
              { key: 'settled', label: `مسددين (${totals.settledCount})` },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key as DebtFilter)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors ${
                  filter === item.key
                    ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                    : 'bg-gray-50 text-[#5C646D] border-gray-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'highest' ? 'recent' : 'highest'))}
            className="px-3 py-1.5 rounded-xl bg-gray-100 active:bg-gray-200 text-[#1F2429] text-xs font-extrabold flex items-center gap-1"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#8B1E24]" />
            <span>{sortBy === 'highest' ? 'الأعلى ديناً' : 'الأحدث'}</span>
          </button>
        </div>
      </div>

      {/* Customer Cards List */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border border-gray-100 text-center space-y-2">
          <p className="text-sm font-extrabold text-[#1F2429]">
            {customers.length === 0 ? 'دفتر الديون فارغ حالياً' : 'لا يوجد زبون مطابق للبحث'}
          </p>
          <p className="text-xs text-[#5C646D]">
            {customers.length === 0
              ? 'اضغط "دين جديد" لإضافة أول زبون وتسجيل دينه بسرعة'
              : 'جرّب تغيير البحث أو الفلتر بالأعلى'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCustomers.map((c) => {
            const hasDebt = c.balance > 0;
            return (
              <div
                key={c.id}
                className="bg-white rounded-3xl p-4 border border-gray-100 shadow-2xs space-y-3"
              >
                <button
                  type="button"
                  onClick={() => onSelectCustomer(c.id)}
                  className="w-full flex items-center justify-between gap-3 text-right"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-extrabold text-[#1F2429] truncate">{c.name}</h3>
                      {c.note && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-gray-100 text-[#5C646D]">
                          {c.note}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5C646D] mt-0.5 tabular-nums">
                      {c.phone ? `${c.phone} • ` : ''}
                      آخر حركة: {formatShortDate(c.lastActivityAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-left">
                      <p
                        className={`text-lg font-black tabular-nums ${
                          hasDebt ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {hasDebt ? formatCurrency(c.balance) : 'مسدد ✓'}
                      </p>
                      <p className="text-[11px] text-[#5C646D]">كشف الحساب</p>
                    </div>
                    <ChevronLeft className="w-5 h-5 text-gray-400" />
                  </div>
                </button>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => onOpenPayment(c.id)}
                    disabled={!hasDebt}
                    className={`h-11 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                      hasDebt
                        ? 'bg-emerald-50 active:bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-gray-50 text-gray-400 border border-gray-100 cursor-not-allowed'
                    }`}
                  >
                    <Wallet className="w-4 h-4" />
                    <span>تسديد دفعة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAddDebt(c.id)}
                    className="h-11 rounded-xl bg-[#FDF2F3] active:bg-[#FCE4E6] text-[#8B1E24] border border-[#8B1E24]/15 font-extrabold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة دين</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CustomerFormSheet
        open={customerModalOpen}
        editingCustomer={editingCustomer}
        onClose={() => setCustomerModalOpen(false)}
        onSaved={onToast}
      />
    </div>
  );
}
