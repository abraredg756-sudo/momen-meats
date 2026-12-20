import { Check, CheckCircle2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { APP_CURRENCY } from '../constants/app';
import { addDebtTransaction } from '../db/indexedDb';
import type { CustomerWithBalance } from '../types/models';
import { formatCurrency } from '../utils/format';
import { ModalSheet } from './ui/ModalSheet';

interface PaymentSheetProps {
  open: boolean;
  customers: CustomerWithBalance[];
  preselectedCustomerId?: string | null;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

export function PaymentSheet({
  open,
  customers,
  preselectedCustomerId = null,
  onClose,
  onSaved,
}: PaymentSheetProps) {
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [search, setSearch] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setAmount('');
    setNote('');
    setSearch('');
    setSelectedCustomerId(preselectedCustomerId || '');
  }, [open, preselectedCustomerId]);

  const sortedCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...customers]
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q)))
      .sort((a, b) => b.balance - a.balance);
  }, [customers, search]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const handleSettleFull = () => {
    if (!selectedCustomer || selectedCustomer.balance <= 0) return;
    setAmount(String(selectedCustomer.balance));
    if (!note.trim()) setNote('تسديد كامل الدين');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedCustomer) {
      setError('يرجى اختيار الزبون');
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('يرجى إدخال مبلغ السداد بشكل صحيح');
      return;
    }

    setSaving(true);
    try {
      await addDebtTransaction({
        customer_id: selectedCustomer.id,
        type: 'payment',
        amount: parsedAmount,
        description: note.trim() || 'دفعة سداد',
      });
      onSaved?.(`تم تسجيل سداد ${formatCurrency(parsedAmount)} من ${selectedCustomer.name}`);
      onClose();
    } catch {
      setError('حدث خطأ أثناء تسجيل السداد');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="تسديد دفعة"
      subtitle="سجّل دفعة جزئية أو صفّر الدين بضغطة زر"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {preselectedCustomerId && selectedCustomer ? (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
            <div>
              <p className="text-xs text-emerald-800/80 font-semibold">الزبون</p>
              <p className="text-base font-extrabold text-[#1F2429]">{selectedCustomer.name}</p>
            </div>
            <div className="text-left">
              <p className="text-xs text-emerald-800/80 font-semibold">الدين المتبقي</p>
              <p className="text-lg font-black text-red-600 tabular-nums">
                {formatCurrency(selectedCustomer.balance)}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-sm font-bold text-[#1F2429]">اختر الزبون *</label>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث بالاسم أو الهاتف..."
                className="w-full h-11 pr-10 pl-3 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-700 focus:outline-none text-sm font-semibold"
              />
            </div>
            <div className="max-h-40 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-white">
              {sortedCustomers.length === 0 ? (
                <div className="p-3 text-center text-xs text-[#5C646D]">لا يوجد زبائن مسجلون بعد</div>
              ) : (
                sortedCustomers.map((c) => {
                  const active = c.id === selectedCustomerId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCustomerId(c.id)}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between text-right ${
                        active ? 'bg-emerald-50' : 'active:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            active ? 'bg-emerald-700 text-white' : 'border border-gray-300'
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <span className="text-sm font-bold text-[#1F2429] truncate">{c.name}</span>
                      </div>
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          c.balance > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {c.balance > 0 ? formatCurrency(c.balance) : 'مسدد'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Quick full-settlement button */}
        {selectedCustomer && selectedCustomer.balance > 0 && (
          <button
            type="button"
            onClick={handleSettleFull}
            className="w-full py-3 px-4 rounded-2xl bg-emerald-50 active:bg-emerald-100 border-2 border-emerald-200 text-emerald-800 font-extrabold text-sm flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            <span>تصفير الدين بالكامل ({formatCurrency(selectedCustomer.balance)})</span>
          </button>
        )}

        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
            المبلغ المسدد ({APP_CURRENCY}) *
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full h-14 px-4 rounded-2xl border-2 border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-700 focus:outline-none text-2xl font-black text-emerald-700 text-center tabular-nums"
          />
        </div>

        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
            ملاحظة <span className="text-xs font-normal text-gray-400">(اختياري)</span>
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثال: نقدي، تحويل مصرفي..."
            className="w-full h-12 px-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-700 focus:outline-none text-sm font-semibold"
          />
        </div>

        {error && <p className="text-xs font-bold text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-14 rounded-2xl bg-[#15803D] active:bg-[#166534] disabled:opacity-60 text-white font-extrabold text-base shadow-md"
        >
          {saving ? 'جاري التسجيل...' : 'تأكيد السداد'}
        </button>
      </form>
    </ModalSheet>
  );
}
