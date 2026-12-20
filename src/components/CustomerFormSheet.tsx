import { useEffect, useState } from 'react';
import { createCustomer, updateCustomer } from '../db/indexedDb';
import type { Customer } from '../types/models';
import { ModalSheet } from './ui/ModalSheet';

interface CustomerFormSheetProps {
  open: boolean;
  editingCustomer: Customer | null;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

const NOTE_TAGS = ['زبون', 'مطعم', 'جملة', 'عائلة'];

export function CustomerFormSheet({ open, editingCustomer, onClose, onSaved }: CustomerFormSheetProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingCustomer) {
      setName(editingCustomer.name);
      setPhone(editingCustomer.phone || '');
      setNote(editingCustomer.note || '');
    } else {
      setName('');
      setPhone('');
      setNote('');
    }
    setError('');
  }, [open, editingCustomer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('يرجى إدخال اسم الزبون');
      return;
    }

    setSaving(true);
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, {
          name: name.trim(),
          phone: phone.trim() || null,
          note: note.trim() || null,
        });
        onSaved?.('تم تحديث بيانات الزبون');
      } else {
        await createCustomer({
          name: name.trim(),
          phone: phone.trim() || null,
          note: note.trim() || null,
        });
        onSaved?.('تم إضافة الزبون بنجاح');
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
      title={editingCustomer ? 'تعديل بيانات الزبون' : 'إضافة زبون جديد'}
      subtitle="الاسم مطلوب، ورقم الهاتف والملاحظة اختياريان"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">اسم الزبون *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: أحمد علي / مطعم النخيل"
            className="w-full h-12 px-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-base font-bold"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
            رقم الهاتف <span className="text-xs font-normal text-gray-400">(اختياري - لإرسال كشف واتساب)</span>
          </label>
          <input
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="091xxxxxxx"
            className="w-full h-12 px-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-base font-semibold tabular-nums"
            dir="ltr"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-bold text-[#1F2429]">
            ملاحظة <span className="text-xs font-normal text-gray-400">(اختياري)</span>
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثال: مطعم، زبون دائم..."
            className="w-full h-12 px-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-sm font-semibold"
          />
          <div className="flex flex-wrap gap-1.5">
            {NOTE_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setNote(tag)}
                className={`text-xs px-3 py-1.5 rounded-lg font-bold border ${
                  note === tag
                    ? 'bg-[#8B1E24] text-white border-[#8B1E24]'
                    : 'bg-gray-50 text-[#5C646D] border-gray-200'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-xs font-bold text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-13 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] disabled:opacity-60 text-white font-extrabold text-base shadow-md"
        >
          {saving ? 'جاري الحفظ...' : editingCustomer ? 'حفظ التعديلات' : 'إضافة الزبون'}
        </button>
      </form>
    </ModalSheet>
  );
}
