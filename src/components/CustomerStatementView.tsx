import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Edit3,
  MessageCircle,
  PackageMinus,
  Phone,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { softDeleteCustomer, softDeleteDebtTransaction } from '../db/indexedDb';
import type { CustomerWithBalance, DebtTransaction } from '../types/models';
import {
  buildCustomerStatementMessage,
  buildWhatsAppUrl,
  formatCurrency,
  formatDateTime,
  formatQty,
} from '../utils/format';

interface CustomerStatementViewProps {
  customer: CustomerWithBalance;
  transactions: DebtTransaction[];
  onBack: () => void;
  onAddDebt: (customerId: string) => void;
  onAddPayment: (customerId: string) => void;
  onEditCustomer: (customer: CustomerWithBalance) => void;
  onToast: (msg: string) => void;
}

export function CustomerStatementView({
  customer,
  transactions,
  onBack,
  onAddDebt,
  onAddPayment,
  onEditCustomer,
  onToast,
}: CustomerStatementViewProps) {
  const [confirmDeleteCustomer, setConfirmDeleteCustomer] = useState(false);

  // Compute running balance chronologically then reverse for newest-first display
  const statementRows = useMemo(() => {
    const asc = [...transactions].sort(
      (a, b) => new Date(a.transaction_date).getTime() - new Date(b.transaction_date).getTime()
    );
    let running = 0;
    const withRunning = asc.map((tx) => {
      running = Math.round((running + (tx.type === 'debt' ? tx.amount : -tx.amount)) * 100) / 100;
      return { ...tx, runningBalance: Math.max(0, running) };
    });
    return withRunning.reverse();
  }, [transactions]);

  const handleWhatsApp = () => {
    const msg = buildCustomerStatementMessage(
      customer,
      transactions,
      customer.balance,
      customer.totalDebt,
      customer.totalPaid
    );
    const url = buildWhatsAppUrl(customer.phone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDeleteTx = async (tx: DebtTransaction) => {
    const label = tx.type === 'debt' ? 'الدين' : 'الدفعة';
    if (!window.confirm(`هل تريد حذف ${label} بقيمة ${formatCurrency(tx.amount)}؟`)) return;
    await softDeleteDebtTransaction(tx.id);
    onToast('تم حذف الحركة من كشف الحساب');
  };

  const handleDeleteCustomer = async () => {
    await softDeleteCustomer(customer.id);
    onToast(`تم حذف الزبون ${customer.name}`);
    onBack();
  };

  return (
    <div className="space-y-4 pb-6 animate-fade-in">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="h-11 px-3.5 rounded-xl bg-white border border-gray-200 active:bg-gray-100 text-[#1F2429] font-extrabold text-sm flex items-center gap-1.5 shadow-xs"
        >
          <ArrowRight className="w-4 h-4" />
          <span>دفتر الديون</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEditCustomer(customer)}
            aria-label="تعديل بيانات الزبون"
            className="w-11 h-11 rounded-xl bg-white border border-gray-200 active:bg-gray-100 flex items-center justify-center text-[#5C646D]"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteCustomer(true)}
            aria-label="حذف الزبون"
            className="w-11 h-11 rounded-xl bg-red-50 border border-red-200 active:bg-red-100 flex items-center justify-center text-red-600"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {confirmDeleteCustomer && (
        <div className="p-4 rounded-2xl bg-red-50 border-2 border-red-200 space-y-3">
          <p className="text-sm font-extrabold text-red-800">
            حذف الزبون &ldquo;{customer.name}&rdquo; وجميع حركاته؟
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleDeleteCustomer()}
              className="flex-1 h-11 rounded-xl bg-red-600 text-white font-extrabold text-sm"
            >
              نعم، احذف
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteCustomer(false)}
              className="flex-1 h-11 rounded-xl bg-white border border-gray-200 text-[#1F2429] font-bold text-sm"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Customer Summary Card */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-[#1F2429]">{customer.name}</h2>
              {customer.note && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-[#5C646D]">
                  {customer.note}
                </span>
              )}
            </div>
            {customer.phone && (
              <a
                href={`tel:${customer.phone}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C646D] mt-1.5 tabular-nums"
                dir="ltr"
              >
                <Phone className="w-3.5 h-3.5 text-[#8B1E24]" />
                <span>{customer.phone}</span>
              </a>
            )}
          </div>

          <div
            className={`px-3.5 py-2 rounded-2xl text-left shrink-0 ${
              customer.balance > 0 ? 'bg-red-50 border border-red-200' : 'bg-emerald-50 border border-emerald-200'
            }`}
          >
            <p className="text-[11px] font-bold text-[#5C646D]">الرصيد المتبقي</p>
            <p
              className={`text-xl font-black tabular-nums ${
                customer.balance > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(customer.balance)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
            <p className="text-xs text-[#5C646D] font-semibold">إجمالي الديون</p>
            <p className="text-base font-extrabold text-[#1F2429] mt-0.5 tabular-nums">
              {formatCurrency(customer.totalDebt)}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <p className="text-xs text-emerald-800/80 font-semibold">إجمالي المسدد</p>
            <p className="text-base font-extrabold text-emerald-700 mt-0.5 tabular-nums">
              {formatCurrency(customer.totalPaid)}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onAddDebt(customer.id)}
            className="h-12 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة دين</span>
          </button>
          <button
            type="button"
            onClick={() => onAddPayment(customer.id)}
            className="h-12 rounded-2xl bg-[#15803D] active:bg-[#166534] text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Wallet className="w-4 h-4" />
            <span>تسديد دفعة</span>
          </button>
        </div>

        {/* Direct WhatsApp Button */}
        <button
          type="button"
          onClick={handleWhatsApp}
          className="w-full h-13 rounded-2xl bg-[#25D366] active:bg-[#1DA851] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
        >
          <MessageCircle className="w-5 h-5" />
          <span>إرسال كشف الحساب عبر واتساب</span>
        </button>
      </div>

      {/* Detailed Transaction History */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-[#1F2429]">
            كشف الحساب التفصيلي ({statementRows.length})
          </h3>
          <span className="text-xs text-[#5C646D]">الأحدث أولاً</span>
        </div>

        {statementRows.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-gray-100 text-sm text-[#5C646D]">
            لا توجد حركات مسجلة لهذا الزبون بعد
          </div>
        ) : (
          <div className="space-y-2">
            {statementRows.map((tx) => {
              const isDebt = tx.type === 'debt';
              return (
                <div
                  key={tx.id}
                  className={`bg-white rounded-2xl p-3.5 border shadow-2xs flex items-start justify-between gap-3 ${
                    isDebt ? 'border-red-100' : 'border-emerald-100'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isDebt ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {isDebt ? (
                        <ArrowUpRight className="w-5 h-5" />
                      ) : (
                        <ArrowDownLeft className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-extrabold px-2 py-0.5 rounded-md ${
                            isDebt ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isDebt ? 'دين مضاف' : 'دفعة مسددة'}
                        </span>
                        <span className="text-[11px] text-[#5C646D]">
                          {formatDateTime(tx.transaction_date)}
                        </span>
                      </div>
                      {tx.description && (
                        <p className="text-sm font-bold text-[#1F2429] mt-1 break-words">
                          {tx.description}
                        </p>
                      )}
                      {tx.deducted_from_inventory && tx.deducted_qty && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8B1E24] bg-[#FDF2F3] px-2 py-0.5 rounded-md mt-1">
                          <PackageMinus className="w-3 h-3" />
                          <span>خُصم من الجرد: {formatQty(tx.deducted_qty)}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-left shrink-0 flex flex-col items-end gap-1">
                    <p
                      className={`text-base font-black tabular-nums ${
                        isDebt ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {isDebt ? '+' : '-'} {formatCurrency(tx.amount)}
                    </p>
                    <p className="text-[11px] font-semibold text-[#5C646D] tabular-nums">
                      المتبقي: {formatCurrency(tx.runningBalance)}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTx(tx)}
                      className="text-[11px] text-gray-400 hover:text-red-600 active:text-red-600 mt-0.5 flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
