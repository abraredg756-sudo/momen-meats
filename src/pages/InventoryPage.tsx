import {
  AlertTriangle,
  Calendar,
  CopyCheck,
  Edit3,
  Minus,
  Package,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { InventoryShareModal } from '../components/InventoryShareModal';
import { ProductFormSheet } from '../components/ProductFormSheet';
import {
  carryOverInventoryFromDate,
  db,
  softDeleteProduct,
  upsertDailyInventory,
} from '../db/indexedDb';
import type { DailyInventory, Product } from '../types/models';
import {
  buildInventorySummaryText,
  formatArabicDate,
  formatCurrency,
  formatQty,
  getTodayISO,
  getYesterdayISO,
  unitLabel,
} from '../utils/format';

interface InventoryPageProps {
  products: Product[];
  initialFilter?: string;
  onToast: (msg: string) => void;
}

type CategoryFilter = 'all' | 'red' | 'white' | 'low';

interface QtyStepperProps {
  label: string;
  value: number;
  unit: 'kg' | 'piece';
  step: number;
  accent?: 'incoming' | 'remaining';
  onChange: (nextVal: number) => void;
}

function QtyStepper({ label, value, unit, step, accent = 'remaining', onChange }: QtyStepperProps) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraft(value === 0 ? '0' : String(value));
    }
  }, [value, editing]);

  const effectiveStep = unit === 'piece' ? 1 : step;

  const commitValue = (raw: string) => {
    const cleaned = raw.replace(/,/g, '.').trim();
    const num = cleaned === '' ? 0 : parseFloat(cleaned);
    const safe = Number.isFinite(num) && num >= 0 ? Math.round(num * 1000) / 1000 : 0;
    onChange(safe);
    setDraft(String(safe));
  };

  const adjust = (delta: number) => {
    const next = Math.max(0, Math.round((value + delta) * 1000) / 1000);
    onChange(next);
  };

  const isRemaining = accent === 'remaining';

  return (
    <div
      className={`rounded-2xl p-2.5 border ${
        isRemaining ? 'bg-[#FDF2F3]/50 border-[#8B1E24]/15' : 'bg-gray-50 border-gray-200'
      }`}
    >
      <p
        className={`text-[11px] font-extrabold mb-1.5 text-center ${
          isRemaining ? 'text-[#8B1E24]' : 'text-[#5C646D]'
        }`}
      >
        {label} ({unitLabel(unit)})
      </p>
      <div className="flex items-center gap-1.5" dir="ltr">
        <button
          type="button"
          onClick={() => adjust(-effectiveStep)}
          aria-label={`نقص ${label}`}
          className="w-10 h-10 rounded-xl bg-white border border-gray-200 active:bg-gray-100 flex items-center justify-center text-[#1F2429] shrink-0 shadow-2xs"
        >
          <Minus className="w-4 h-4" />
        </button>
        <input
          type="text"
          inputMode="decimal"
          value={draft}
          onFocus={(e) => {
            setEditing(true);
            e.target.select();
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            setEditing(false);
            commitValue(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
          className="w-full min-w-0 h-10 rounded-xl bg-white border border-gray-200 focus:border-[#8B1E24] focus:outline-none text-center text-base font-black text-[#1F2429] tabular-nums"
        />
        <button
          type="button"
          onClick={() => adjust(effectiveStep)}
          aria-label={`زيادة ${label}`}
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
            isRemaining
              ? 'bg-[#8B1E24] active:bg-[#6E151A] text-white'
              : 'bg-[#1F2429] active:bg-black text-white'
          }`}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function InventoryPage({ products, initialFilter, onToast }: InventoryPageProps) {
  const todayISO = getTodayISO();
  const yesterdayISO = getYesterdayISO();

  const [subTab, setSubTab] = useState<'daily' | 'products'>('daily');
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(
    initialFilter === 'low' ? 'low' : 'all'
  );
  const [kgStep, setKgStep] = useState<number>(0.5);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (initialFilter === 'low') {
      setSubTab('daily');
      setCategoryFilter('low');
    }
  }, [initialFilter]);

  const dateInventory = useLiveQuery(
    () =>
      db.daily_inventory
        .where('inventory_date')
        .equals(selectedDate)
        .filter((r) => !r.deleted_at)
        .toArray(),
    [selectedDate],
    []
  );

  const yesterdayInventory = useLiveQuery(
    () =>
      db.daily_inventory
        .where('inventory_date')
        .equals(yesterdayISO)
        .filter((r) => !r.deleted_at)
        .toArray(),
    [yesterdayISO],
    []
  );

  const inventoryMap = useMemo(() => {
    const map = new Map<string, DailyInventory>();
    for (const row of dateInventory) {
      map.set(row.product_id, row);
    }
    return map;
  }, [dateInventory]);

  const yesterdayMap = useMemo(() => {
    const map = new Map<string, DailyInventory>();
    for (const row of yesterdayInventory) {
      map.set(row.product_id, row);
    }
    return map;
  }, [yesterdayInventory]);

  const hasYesterdayStock = useMemo(
    () => yesterdayInventory.some((r) => r.remaining_qty > 0),
    [yesterdayInventory]
  );

  const summary = useMemo(() => {
    let incomingKg = 0;
    let remainingKg = 0;
    let remainingPieces = 0;
    let lowCount = 0;

    for (const p of products) {
      const inv = inventoryMap.get(p.id);
      const inc = inv?.incoming_qty ?? 0;
      const rem = inv?.remaining_qty ?? 0;
      if (p.unit === 'kg') {
        incomingKg += inc;
        remainingKg += rem;
      } else {
        remainingPieces += rem;
      }
      if (p.min_stock_alert > 0 && rem <= p.min_stock_alert) {
        lowCount++;
      }
    }

    return { incomingKg, remainingKg, remainingPieces, lowCount };
  }, [products, inventoryMap]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter === 'red') return p.category === 'red';
      if (categoryFilter === 'white') return p.category === 'white';
      if (categoryFilter === 'low') {
        const rem = inventoryMap.get(p.id)?.remaining_qty ?? 0;
        return p.min_stock_alert > 0 && rem <= p.min_stock_alert;
      }
      return true;
    });
  }, [products, categoryFilter, inventoryMap]);

  const shareText = useMemo(
    () => buildInventorySummaryText(selectedDate, products, inventoryMap),
    [selectedDate, products, inventoryMap]
  );

  const handleCarryOverYesterday = async () => {
    const count = await carryOverInventoryFromDate(yesterdayISO, todayISO);
    if (count > 0) {
      onToast(`تم نقل المتبقي من الأمس لـ ${count} أصناف`);
    } else {
      onToast('الأصناف مسجلة بالفعل لليوم');
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!window.confirm(`هل تريد حذف الصنف "${p.name}"؟`)) return;
    await softDeleteProduct(p.id);
    onToast(`تم حذف "${p.name}"`);
  };

  const redProducts = useMemo(() => products.filter((p) => p.category === 'red'), [products]);
  const whiteProducts = useMemo(() => products.filter((p) => p.category === 'white'), [products]);

  const isViewingToday = selectedDate === todayISO;
  const isViewingYesterday = selectedDate === yesterdayISO;

  return (
    <div className="space-y-4 pb-6">
      {/* Sub-navigation Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-white rounded-2xl border border-gray-200 shadow-2xs">
        <button
          type="button"
          onClick={() => setSubTab('daily')}
          className={`h-11 rounded-xl font-extrabold text-sm transition-all ${
            subTab === 'daily'
              ? 'bg-[#8B1E24] text-white shadow-xs'
              : 'text-[#5C646D] active:bg-gray-100'
          }`}
        >
          جرد اليوم والأرشيف
        </button>
        <button
          type="button"
          onClick={() => setSubTab('products')}
          className={`h-11 rounded-xl font-extrabold text-sm transition-all ${
            subTab === 'products'
              ? 'bg-[#8B1E24] text-white shadow-xs'
              : 'text-[#5C646D] active:bg-gray-100'
          }`}
        >
          إدارة الأصناف ({products.length})
        </button>
      </div>

      {subTab === 'daily' ? (
        <div className="space-y-3.5">
          {/* Date Archive Selector */}
          <div className="bg-white rounded-3xl p-4 border border-gray-100 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayISO)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                    isViewingToday
                      ? 'bg-[#8B1E24] text-white'
                      : 'bg-gray-100 text-[#5C646D] active:bg-gray-200'
                  }`}
                >
                  اليوم
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(yesterdayISO)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                    isViewingYesterday
                      ? 'bg-[#8B1E24] text-white'
                      : 'bg-gray-100 text-[#5C646D] active:bg-gray-200'
                  }`}
                >
                  أمس
                </button>
              </div>

              <label className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 text-[#1F2429] text-xs font-extrabold cursor-pointer">
                <Calendar className="w-4 h-4 text-[#8B1E24]" />
                <input
                  type="date"
                  value={selectedDate}
                  max={todayISO}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="bg-transparent text-xs font-extrabold focus:outline-none tabular-nums"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-100">
              <div>
                <p className="text-xs font-bold text-[#5C646D]">
                  {isViewingToday ? 'جرد اليوم' : 'أرشيف جرد يوم'}
                </p>
                <p className="text-sm font-extrabold text-[#1F2429]">{formatArabicDate(selectedDate)}</p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="h-10 px-3.5 rounded-xl bg-[#15803D] active:bg-[#166534] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-2xs shrink-0"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة الجرد</span>
              </button>
            </div>

            {/* Totals strip */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="p-2.5 rounded-2xl bg-gray-50 text-center">
                <p className="text-[11px] font-semibold text-[#5C646D]">الوارد (كجم)</p>
                <p className="text-base font-black text-[#1F2429] tabular-nums">
                  {formatQty(summary.incomingKg)}
                </p>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#FDF2F3] text-center">
                <p className="text-[11px] font-semibold text-[#8B1E24]">المتبقي (كجم)</p>
                <p className="text-base font-black text-[#8B1E24] tabular-nums">
                  {formatQty(summary.remainingKg)}
                </p>
              </div>
              <div className="p-2.5 rounded-2xl bg-amber-50 text-center">
                <p className="text-[11px] font-semibold text-amber-800">قريبة من النفاد</p>
                <p className="text-base font-black text-amber-700 tabular-nums">{summary.lowCount}</p>
              </div>
            </div>

            {isViewingToday && hasYesterdayStock && (
              <button
                type="button"
                onClick={() => void handleCarryOverYesterday()}
                className="w-full py-2.5 px-3 rounded-xl bg-gray-50 active:bg-gray-100 border border-dashed border-gray-300 text-xs font-extrabold text-[#5C646D] flex items-center justify-center gap-1.5"
              >
                <CopyCheck className="w-4 h-4 text-[#8B1E24]" />
                <span>نقل الكميات المتبقية من الأمس كافتتاحي لليوم</span>
              </button>
            )}
          </div>

          {/* Filter pills + Step control */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { key: 'all', label: 'الكل' },
                { key: 'red', label: 'لحوم حمراء' },
                { key: 'white', label: 'لحوم بيضاء' },
                { key: 'low', label: `نقص (${summary.lowCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCategoryFilter(tab.key as CategoryFilter)}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap border transition-colors ${
                    categoryFilter === tab.key
                      ? 'bg-[#1F2429] text-white border-[#1F2429]'
                      : 'bg-white text-[#5C646D] border-gray-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl p-1">
              <span className="text-[10px] font-bold text-[#5C646D] px-1">خطوة:</span>
              {[0.25, 0.5, 1].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setKgStep(s)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-extrabold tabular-nums ${
                    kgStep === s ? 'bg-[#8B1E24] text-white' : 'text-[#5C646D]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Product Inventory List */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-gray-100 text-center text-sm text-[#5C646D]">
              لا توجد أصناف مطابقة لهذا التصنيف
            </div>
          ) : (
            <div className="space-y-3">
              {filteredProducts.map((p) => {
                const inv = inventoryMap.get(p.id);
                const inc = inv?.incoming_qty ?? 0;
                const rem = inv?.remaining_qty ?? 0;
                const prevRem = yesterdayMap.get(p.id)?.remaining_qty ?? 0;
                const isLow = p.min_stock_alert > 0 && rem <= p.min_stock_alert;

                return (
                  <div
                    key={p.id}
                    className={`bg-white rounded-3xl p-4 border shadow-2xs space-y-3 ${
                      isLow ? 'border-amber-300' : 'border-gray-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              p.category === 'red' ? 'bg-[#8B1E24]' : 'bg-amber-500'
                            }`}
                          />
                          <h3 className="text-base font-extrabold text-[#1F2429]">{p.name}</h3>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-gray-100 text-[#5C646D]">
                            {p.category === 'red' ? 'لحوم حمراء' : 'لحوم بيضاء'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 mt-1 text-[11px] font-semibold text-[#5C646D]">
                          {p.price_per_unit !== null && (
                            <span className="tabular-nums">
                              السعر: {formatCurrency(p.price_per_unit)} / {unitLabel(p.unit)}
                            </span>
                          )}
                          {isViewingToday && prevRem > 0 && (
                            <span className="tabular-nums text-[#8B1E24]/80">
                              متبقي الأمس: {formatQty(prevRem)} {unitLabel(p.unit)}
                            </span>
                          )}
                        </div>
                      </div>

                      {isLow && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-extrabold shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          <span>قريب من النفاد</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <QtyStepper
                        label="الوارد اليوم"
                        value={inc}
                        unit={p.unit}
                        step={kgStep}
                        accent="incoming"
                        onChange={(val) =>
                          void upsertDailyInventory(selectedDate, p.id, { incoming_qty: val })
                        }
                      />
                      <QtyStepper
                        label="المتبقي"
                        value={rem}
                        unit={p.unit}
                        step={kgStep}
                        accent="remaining"
                        onChange={(val) =>
                          void upsertDailyInventory(selectedDate, p.id, { remaining_qty: val })
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Manage Products Sub-Tab */
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setProductModalOpen(true);
            }}
            className="w-full h-13 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-sm"
          >
            <Plus className="w-5 h-5" />
            <span>إضافة صنف جديد</span>
          </button>

          {[
            { title: 'اللحوم الحمراء', items: redProducts, dot: 'bg-[#8B1E24]' },
            { title: 'اللحوم البيضاء', items: whiteProducts, dot: 'bg-amber-500' },
          ].map((group) => (
            <div key={group.title} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${group.dot}`} />
                  <h3 className="text-sm font-extrabold text-[#1F2429]">
                    {group.title} ({group.items.length})
                  </h3>
                </div>
              </div>

              {group.items.length === 0 ? (
                <div className="bg-white rounded-2xl p-5 border border-gray-100 text-center text-xs text-[#5C646D]">
                  لا توجد أصناف في هذا القسم
                </div>
              ) : (
                <div className="bg-white rounded-3xl border border-gray-100 divide-y divide-gray-100 overflow-hidden shadow-2xs">
                  {group.items.map((p) => (
                    <div key={p.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-[#8B1E24] shrink-0">
                          <Package className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#1F2429] truncate">{p.name}</p>
                          <p className="text-[11px] font-semibold text-[#5C646D] mt-0.5 tabular-nums">
                            الوحدة: {unitLabel(p.unit)}
                            {p.price_per_unit !== null ? ` • السعر: ${formatCurrency(p.price_per_unit)}` : ''}
                            {p.min_stock_alert > 0 ? ` • تنبيه عند: ${formatQty(p.min_stock_alert)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(p);
                            setProductModalOpen(true);
                          }}
                          aria-label="تعديل الصنف"
                          className="w-9 h-9 rounded-xl bg-gray-100 active:bg-gray-200 flex items-center justify-center text-[#1F2429]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(p)}
                          aria-label="حذف الصنف"
                          className="w-9 h-9 rounded-xl bg-red-50 active:bg-red-100 flex items-center justify-center text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ProductFormSheet
        open={productModalOpen}
        editingProduct={editingProduct}
        onClose={() => setProductModalOpen(false)}
        onSaved={onToast}
      />

      <InventoryShareModal
        open={shareOpen}
        summaryText={shareText}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
