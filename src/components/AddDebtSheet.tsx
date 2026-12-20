import { Check, PackageMinus, Search, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { APP_CURRENCY } from '../constants/app';
import { addDebtTransaction, createCustomer } from '../db/indexedDb';
import type { CustomerWithBalance, Product } from '../types/models';
import { formatCurrency, unitLabel } from '../utils/format';
import { ModalSheet } from './ui/ModalSheet';

interface AddDebtSheetProps {
  open: boolean;
  customers: CustomerWithBalance[];
  products: Product[];
  preselectedCustomerId?: string | null;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

const NOTE_SUGGESTIONS = ['زبون', 'مطعم', 'جملة', 'جيران'];

export function AddDebtSheet({
  open,
  customers,
  products,
  preselectedCustomerId = null,
  onClose,
  onSaved,
}: AddDebtSheetProps) {
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');

  // Inline new customer fields
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNote, setNewNote] = useState('');

  // Debt fields
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [deductFromInventory, setDeductFromInventory] = useState(false); // OFF by default
  const [deductQty, setDeductQty] = useState('1');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setAmount('');
    setDescription('');
    setSelectedProductId('');
    setDeductFromInventory(false);
    setDeductQty('1');
    setCustomerSearch('');
    setNewName('');
    setNewPhone('');
    setNewNote('');

    if (preselectedCustomerId) {
      setIsNewCustomer(false);
      setSelectedCustomerId(preselectedCustomerId);
    } else if (customers.length === 0) {
      setIsNewCustomer(true);
      setSelectedCustomerId('');
    } else {
      setIsNewCustomer(false);
      setSelectedCustomerId('');
    }
  }, [open, preselectedCustomerId, customers.length]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.includes(q)) ||
        (c.note && c.note.toLowerCase().includes(q))
    );
  }, [customers, customerSearch]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const selectedCustomerObj = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const handleQuickPickProduct = (p: Product) => {
    setSelectedProductId(p.id);
    if (!description.trim()) {
      setDescription(p.name);
    } else if (!description.includes(p.name)) {
      setDescription(`${description.trim()} + ${p.name}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('يرجى إدخال مبلغ الدين بشكل صحيح');
      return;
    }

    if (isNewCustomer) {
      if (!newName.trim()) {
        setError('يرجى إدخال اسم الزبون الجديد');
        return;
      }
    } else if (!selectedCustomerId) {
      setError('يرجى اختيار زبون أو إضافة زبون جديد');
      return;
    }

    let finalDeductQty: number | null = null;
    if (deductFromInventory) {
      if (!selectedProductId) {
        setError('يرجى اختيار الصنف المراد خصمه من الجرد');
        return;
      }
      const q = parseFloat(deductQty);
      if (!Number.isFinite(q) || q <= 0) {
        setError('يرجى إدخال الكمية المراد خصمها من الجرد');
        return;
      }
      finalDeductQty = q;
    }

    setSaving(true);
    try {
      let targetCustomerId = selectedCustomerId;
      let targetCustomerName = selectedCustomerObj?.name || '';

      if (isNewCustomer) {
        const created = await createCustomer({
          name: newName.trim(),
          phone: newPhone.trim() || null,
          note: newNote.trim() || null,
        });
        targetCustomerId = created.id;
        targetCustomerName = created.name;
      }

      await addDebtTransaction({
        customer_id: targetCustomerId,
        type: 'debt',
        amount: parsedAmount,
        description: description.trim() || null,
        product_id: selectedProductId || null,
        deducted_qty: finalDeductQty,
        deducted_from_inventory: deductFromInventory,
      });

      onSaved?.(`تم تسجيل دين ${formatCurrency(parsedAmount)} على ${targetCustomerName}`);
      onClose();
    } catch {
      setError('حدث خطأ أثناء حفظ الدين');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="تسجيل دين جديد"
      subtitle="اختر الزبون وأدخل المبلغ والتفاصيل بسرعة"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Customer Picker or New Customer Toggle */}
        {preselectedCustomerId && selectedCustomerObj ? (
          <div className="p-3.5 rounded-2xl bg-[#FDF2F3] border border-[#8B1E24]/20 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#5C646D]">الزبون</p>
              <p className="text-base font-extrabold text-[#1F2429]">{selectedCustomerObj.name}</p>
            </div>
            <div className="text-left">
              <p className="text-xs text-[#5C646D]">الدين الحالي</p>
              <p className="text-sm font-extrabold text-[#8B1E24] tabular-nums">
                {formatCurrency(selectedCustomerObj.balance)}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-[#1F2429]">الزبون *</label>
              <button
                type="button"
                onClick={() => {
                  setIsNewCustomer((prev) => !prev);
                  setError('');
                }}
                className={`text-xs font-extrabold px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors ${
                  isNewCustomer
                    ? 'bg-gray-100 text-[#1F2429]'
                    : 'bg-[#FDF2F3] text-[#8B1E24] border border-[#8B1E24]/20'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isNewCustomer ? 'اختيار زبون موجود' : '+ زبون جديد'}</span>
              </button>
            </div>

            {isNewCustomer ? (
              <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="اسم الزبون *"
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white focus:border-[#8B1E24] focus:outline-none text-sm font-bold"
                />
                <input
                  type="tel"
                  inputMode="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="رقم الهاتف (اختياري - مثال: 091xxxxxxx)"
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white focus:border-[#8B1E24] focus:outline-none text-sm font-semibold tabular-nums"
                  dir="ltr"
                />
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="ملاحظة (مثل: مطعم، زبون...)"
                    className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white focus:border-[#8B1E24] focus:outline-none text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {NOTE_SUGGESTIONS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setNewNote(tag)}
                        className={`text-xs px-2.5 py-1 rounded-lg font-bold border ${
                          newNote === tag
                            ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                            : 'bg-white text-[#5C646D] border-gray-200'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="ابحث عن زبون بالاسم أو الهاتف..."
                    className="w-full h-11 pr-10 pl-3 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-sm font-semibold"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-white">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[#5C646D]">
                      لا يوجد زبون مطابق — اضغط <strong>+ زبون جديد</strong> بالأعلى
                    </div>
                  ) : (
                    filteredCustomers.map((c) => {
                      const active = c.id === selectedCustomerId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCustomerId(c.id)}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between text-right transition-colors ${
                            active ? 'bg-[#FDF2F3]' : 'active:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                active ? 'bg-[#8B1E24] text-white' : 'border border-gray-300'
                              }`}
                            >
                              {active && <Check className="w-3.5 h-3.5" />}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#1F2429] truncate">{c.name}</p>
                              {(c.note || c.phone) && (
                                <p className="text-[11px] text-[#5C646D] truncate">
                                  {[c.note, c.phone].filter(Boolean).join(' • ')}
                                </p>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-extrabold tabular-nums shrink-0 ${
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
          </div>
        )}

        {/* Amount */}
        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
            مبلغ الدين ({APP_CURRENCY}) *
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full h-14 px-4 rounded-2xl border-2 border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-2xl font-black text-[#8B1E24] text-center tabular-nums"
          />
        </div>

        {/* Description + Quick Product Chips */}
        <div className="space-y-2">
          <label className="block text-sm font-bold text-[#1F2429]">
            البيان / التفاصيل <span className="text-xs font-normal text-gray-400">(مثال: 2 كيلو خروف)</span>
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="اكتب التفاصيل أو اختر صنفاً سريعاً..."
            className="w-full h-12 px-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-sm font-semibold"
          />
          {products.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {products.slice(0, 12).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleQuickPickProduct(p)}
                  className={`text-xs px-2.5 py-1.5 rounded-lg font-bold border transition-colors ${
                    selectedProductId === p.id
                      ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                      : 'bg-gray-50 text-[#1F2429] border-gray-200 active:bg-gray-100'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Optional toggle (OFF by default): Deduct from Today's Inventory? */}
        <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-[#8B1E24]">
                <PackageMinus className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#1F2429]">خصم الكمية من الجرد؟</p>
                <p className="text-[11px] text-[#5C646D]">اختياري — مطفأ افتراضياً لسرعة التسجيل</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={deductFromInventory}
              onClick={() => setDeductFromInventory((v) => !v)}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                deductFromInventory ? 'bg-[#8B1E24]' : 'bg-gray-300'
              }`}
            >
              <span
                className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${
                  deductFromInventory ? 'left-1' : 'right-1'
                }`}
              />
            </button>
          </label>

          {deductFromInventory && (
            <div className="grid grid-cols-5 gap-2.5 pt-1 border-t border-gray-200">
              <div className="col-span-3">
                <label className="block text-xs font-bold text-[#5C646D] mb-1">الصنف</label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full h-11 px-2.5 rounded-xl border border-gray-200 bg-white text-sm font-bold focus:border-[#8B1E24] focus:outline-none"
                >
                  <option value="">اختر الصنف...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({unitLabel(p.unit)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-bold text-[#5C646D] mb-1">
                  الكمية ({selectedProduct ? unitLabel(selectedProduct.unit) : 'كجم'})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.05"
                  value={deductQty}
                  onChange={(e) => setDeductQty(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-gray-200 bg-white text-sm font-extrabold text-center tabular-nums focus:border-[#8B1E24] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {error && <p className="text-xs font-bold text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-14 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] disabled:opacity-60 text-white font-extrabold text-base shadow-md"
        >
          {saving ? 'جاري التسجيل...' : 'حفظ الدين'}
        </button>
      </form>
    </ModalSheet>
  );
}
