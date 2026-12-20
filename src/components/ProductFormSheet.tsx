import { useEffect, useState } from 'react';
import { APP_CURRENCY } from '../constants/app';
import { createProduct, updateProduct } from '../db/indexedDb';
import type { Product, ProductCategory, ProductUnit } from '../types/models';
import { ModalSheet } from './ui/ModalSheet';

interface ProductFormSheetProps {
  open: boolean;
  editingProduct: Product | null;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

export function ProductFormSheet({ open, editingProduct, onClose, onSaved }: ProductFormSheetProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('red');
  const [unit, setUnit] = useState<ProductUnit>('kg');
  const [price, setPrice] = useState('');
  const [minAlert, setMinAlert] = useState('3');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setUnit(editingProduct.unit);
      setPrice(editingProduct.price_per_unit !== null ? String(editingProduct.price_per_unit) : '');
      setMinAlert(String(editingProduct.min_stock_alert ?? 0));
    } else {
      setName('');
      setCategory('red');
      setUnit('kg');
      setPrice('');
      setMinAlert('3');
    }
    setError('');
  }, [open, editingProduct]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('يرجى إدخال اسم الصنف');
      return;
    }

    setSaving(true);
    try {
      const parsedPrice = price.trim() === '' ? null : Math.max(0, parseFloat(price) || 0);
      const parsedMin = Math.max(0, parseFloat(minAlert) || 0);

      if (editingProduct) {
        await updateProduct(editingProduct.id, {
          name: name.trim(),
          category,
          unit,
          price_per_unit: parsedPrice,
          min_stock_alert: parsedMin,
        });
        onSaved?.('تم تحديث الصنف بنجاح');
      } else {
        await createProduct({
          name: name.trim(),
          category,
          unit,
          price_per_unit: parsedPrice,
          min_stock_alert: parsedMin,
        });
        onSaved?.('تم إضافة الصنف بنجاح');
      }
      onClose();
    } catch {
      setError('حدث خطأ أثناء الحفظ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editingProduct ? 'تعديل الصنف' : 'إضافة صنف جديد'}
      subtitle="حدد القسم ووحدة القياس وحد التنبيه لنقص الكمية"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">اسم الصنف *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: لحم خروف، صدور دجاج..."
            className="w-full h-12 px-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-base font-semibold"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">القسم *</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setCategory('red')}
              className={`h-12 rounded-xl font-bold text-sm border-2 transition-all ${
                category === 'red'
                  ? 'bg-[#FDF2F3] border-[#8B1E24] text-[#8B1E24]'
                  : 'bg-white border-gray-200 text-[#5C646D]'
              }`}
            >
              🔴 لحوم حمراء
            </button>
            <button
              type="button"
              onClick={() => setCategory('white')}
              className={`h-12 rounded-xl font-bold text-sm border-2 transition-all ${
                category === 'white'
                  ? 'bg-amber-50 border-amber-600 text-amber-800'
                  : 'bg-white border-gray-200 text-[#5C646D]'
              }`}
            >
              ⚪ لحوم بيضاء
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">وحدة القياس *</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setUnit('kg')}
              className={`h-12 rounded-xl font-bold text-sm border-2 transition-all ${
                unit === 'kg'
                  ? 'bg-[#8B1E24] border-[#8B1E24] text-white'
                  : 'bg-white border-gray-200 text-[#5C646D]'
              }`}
            >
              كيلوغرام (كجم)
            </button>
            <button
              type="button"
              onClick={() => setUnit('piece')}
              className={`h-12 rounded-xl font-bold text-sm border-2 transition-all ${
                unit === 'piece'
                  ? 'bg-[#8B1E24] border-[#8B1E24] text-white'
                  : 'bg-white border-gray-200 text-[#5C646D]'
              }`}
            >
              قطعة / عدد
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
              السعر ({APP_CURRENCY}) <span className="text-xs font-normal text-gray-400">(اختياري)</span>
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="مثال: 65"
              className="w-full h-12 px-3.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-base font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
              حد التنبيه ({unit === 'kg' ? 'كجم' : 'قطعة'})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={minAlert}
              onChange={(e) => setMinAlert(e.target.value)}
              placeholder="مثال: 3"
              className="w-full h-12 px-3.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-base font-bold tabular-nums"
            />
          </div>
        </div>

        {error && <p className="text-xs font-bold text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-13 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] disabled:opacity-60 text-white font-extrabold text-base shadow-md"
        >
          {saving ? 'جاري الحفظ...' : editingProduct ? 'حفظ التعديلات' : 'إضافة الصنف'}
        </button>
      </form>
    </ModalSheet>
  );
}
