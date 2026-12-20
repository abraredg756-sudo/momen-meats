import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ModalSheet } from '../components/ui/ModalSheet';
import { APP_ID, APP_NAME, APP_VERSION } from '../constants/app';
import { updateAppSettings } from '../db/indexedDb';
import {
  exportJsonBackup,
  importJsonBackup,
  syncAllNow,
  type BackupSnapshot,
} from '../services/syncEngine';
import type { AppSettings, SyncState, UpdateInfo } from '../types/models';
import { formatDateTime, getTodayISO, sha256Hex } from '../utils/format';

interface SettingsPageProps {
  settings: AppSettings | undefined;
  syncState: SyncState;
  checkingUpdate: boolean;
  updateCheckMessage: string | null;
  onCheckUpdates: () => Promise<UpdateInfo | null>;
  onToast: (msg: string) => void;
}

export function SettingsPage({
  settings,
  syncState,
  checkingUpdate,
  updateCheckMessage,
  onCheckUpdates,
  onToast,
}: SettingsPageProps) {
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinModalMode, setPinModalMode] = useState<'enable' | 'disable' | 'change'>('enable');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSaving, setPinSaving] = useState(false);

  const [syncingManual, setSyncingManual] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pinEnabled = Boolean(settings?.pin_enabled && settings?.pin_hash);

  const openPinFlow = (mode: 'enable' | 'disable' | 'change') => {
    setPinModalMode(mode);
    setPinInput('');
    setPinConfirm('');
    setPinError('');
    setPinModalOpen(true);
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');

    if (!/^\d{4}$/.test(pinInput)) {
      setPinError('يرجى إدخال رمز قفل مكوّن من 4 أرقام بالضبط');
      return;
    }

    setPinSaving(true);
    try {
      if (pinModalMode === 'disable') {
        const currentHash = await sha256Hex(pinInput);
        if (currentHash !== settings?.pin_hash) {
          setPinError('الرمز الحالي غير صحيح');
          setPinSaving(false);
          return;
        }
        await updateAppSettings({ pin_enabled: false, pin_hash: null });
        onToast('تم إلغاء رمز القفل بنجاح');
        setPinModalOpen(false);
      } else {
        if (pinInput !== pinConfirm) {
          setPinError('الرمزان غير متطابقين');
          setPinSaving(false);
          return;
        }
        const hashed = await sha256Hex(pinInput);
        await updateAppSettings({ pin_enabled: true, pin_hash: hashed });
        onToast(pinModalMode === 'change' ? 'تم تغيير رمز القفل بنجاح' : 'تم تفعيل رمز القفل بنجاح');
        setPinModalOpen(false);
      }
    } finally {
      setPinSaving(false);
    }
  };

  const handleManualSync = async () => {
    setSyncingManual(true);
    const ok = await syncAllNow();
    setSyncingManual(false);
    if (ok) {
      onToast('تمت المزامنة السحابية بنجاح ✓');
    } else if (!navigator.onLine) {
      onToast('لا يوجد اتصال بالإنترنت — بياناتك محفوظة محلياً');
    } else {
      onToast('تعذرت المزامنة حالياً — بياناتك محفوظة محلياً بأمان');
    }
  };

  const handleExportJson = async () => {
    try {
      const snapshot = await exportJsonBackup();
      const json = JSON.stringify(snapshot, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `momen-meats-backup-${getTodayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast('تم تصدير النسخة الاحتياطية (JSON) بنجاح');
    } catch {
      onToast('تعذر تصدير النسخة الاحتياطية');
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupSnapshot;
      await importJsonBackup(parsed);
      onToast('تم استيراد النسخة الاحتياطية بنجاح ✓');
    } catch {
      onToast('ملف النسخة الاحتياطية غير صالح');
    }
  };

  const syncStatusBadge = () => {
    if (syncState.mode === 'syncing') {
      return { label: 'جاري المزامنة...', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    if (!syncState.isOnline || syncState.mode === 'offline') {
      return { label: 'يعمل بدون إنترنت', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    if (syncState.mode === 'synced') {
      return { label: 'متصل ومُزامن ✓', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    }
    if (syncState.mode === 'unconfigured') {
      return { label: 'وضع محلي فقط', cls: 'bg-gray-100 text-[#5C646D] border-gray-200' };
    }
    if (syncState.mode === 'error') {
      return { label: 'بانتظار المزامنة', cls: 'bg-red-50 text-red-700 border-red-200' };
    }
    return { label: 'متصل', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  };

  const badge = syncStatusBadge();

  return (
    <div className="space-y-4 pb-6">
      {/* Cloud Sync Card */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                syncState.isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {syncState.isOnline ? <Cloud className="w-6 h-6" /> : <CloudOff className="w-6 h-6" />}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#1F2429]">المزامنة السحابية</h3>
              <p className="text-xs text-[#5C646D]">
                مزامنة تلقائية بين الأندرويد والآيفون عبر السحابة
              </p>
            </div>
          </div>
          <span className={`text-xs font-extrabold px-2.5 py-1 rounded-xl border shrink-0 ${badge.cls}`}>
            {badge.label}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
            <p className="text-[#5C646D]">آخر مزامنة</p>
            <p className="font-extrabold text-[#1F2429] mt-0.5 tabular-nums">
              {syncState.lastSyncedAt ? formatDateTime(syncState.lastSyncedAt) : 'لم تتم بعد'}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
            <p className="text-[#5C646D]">حركات بانتظار الرفع</p>
            <p className="font-extrabold text-[#1F2429] mt-0.5 tabular-nums">
              {syncState.pendingCount} حركة
            </p>
          </div>
        </div>

        {syncState.errorMessage && (
          <p className="text-xs font-semibold text-red-600 bg-red-50 px-3 py-2 rounded-xl">
            تنبيه: {syncState.errorMessage}
          </p>
        )}

        <button
          type="button"
          onClick={() => void handleManualSync()}
          disabled={syncingManual || syncState.mode === 'syncing'}
          className="w-full h-12 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-2xs"
        >
          <RefreshCw
            className={`w-4 h-4 ${syncingManual || syncState.mode === 'syncing' ? 'animate-spin' : ''}`}
          />
          <span>مزامنة يدوية الآن</span>
        </button>
      </div>

      {/* PIN Lock Card */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FDF2F3] text-[#8B1E24] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#1F2429]">رمز قفل التطبيق (PIN)</h3>
              <p className="text-xs text-[#5C646D]">
                {pinEnabled ? 'مفعّل — يُطلب الرمز عند فتح التطبيق' : 'غير مفعّل — يفتح التطبيق مباشرة'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={pinEnabled}
            onClick={() => openPinFlow(pinEnabled ? 'disable' : 'enable')}
            className={`relative w-13 h-7 rounded-full transition-colors shrink-0 ${
              pinEnabled ? 'bg-[#8B1E24]' : 'bg-gray-300'
            }`}
          >
            <span
              className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${
                pinEnabled ? 'left-1' : 'right-1'
              }`}
            />
          </button>
        </div>

        {pinEnabled && (
          <button
            type="button"
            onClick={() => openPinFlow('change')}
            className="w-full h-11 rounded-xl bg-gray-100 active:bg-gray-200 text-[#1F2429] font-extrabold text-xs"
          >
            تغيير رمز القفل (PIN)
          </button>
        )}
      </div>

      {/* JSON Backup Card */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-xs space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gray-100 text-[#1F2429] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#1F2429]">النسخ الاحتياطي للبيانات</h3>
            <p className="text-xs text-[#5C646D]">حفظ أو استعادة جميع الأصناف والجرد ودفتر الديون</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="h-12 rounded-2xl bg-[#1F2429] active:bg-black text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>تصدير JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-12 rounded-2xl bg-gray-100 active:bg-gray-200 text-[#1F2429] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            <span>استيراد JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportJson(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* App Updates & Info Card */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FDF2F3] text-[#8B1E24] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#1F2429]">{APP_NAME}</h3>
              <p className="text-xs text-[#5C646D] tabular-nums">
                الإصدار الحالي: v{APP_VERSION} • {APP_ID}
              </p>
            </div>
          </div>
        </div>

        {updateCheckMessage && (
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2.5 rounded-xl">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{updateCheckMessage}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => void onCheckUpdates()}
          disabled={checkingUpdate}
          className="w-full h-12 rounded-2xl bg-[#FDF2F3] active:bg-[#FCE4E6] border border-[#8B1E24]/20 text-[#8B1E24] font-extrabold text-sm flex items-center justify-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
          <span>{checkingUpdate ? 'جاري التحقق من التحديثات...' : 'التحقق من التحديثات'}</span>
        </button>
      </div>

      {/* PIN Setup / Disable Modal */}
      <ModalSheet
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title={
          pinModalMode === 'disable'
            ? 'إلغاء رمز القفل'
            : pinModalMode === 'change'
              ? 'تغيير رمز القفل'
              : 'تفعيل رمز قفل PIN'
        }
        subtitle={
          pinModalMode === 'disable'
            ? 'أدخل رمز القفل الحالي لإلغائه'
            : 'اختر رمزاً من 4 أرقام لحماية التطبيق'
        }
      >
        <form onSubmit={(e) => void handleSavePin(e)} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
              {pinModalMode === 'disable' ? 'رمز القفل الحالي (4 أرقام)' : 'رمز القفل الجديد (4 أرقام)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full h-14 px-4 rounded-2xl border-2 border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-2xl font-black text-center tracking-[0.6em] tabular-nums"
              dir="ltr"
              autoFocus
            />
          </div>

          {pinModalMode !== 'disable' && (
            <div>
              <label className="block text-sm font-bold text-[#1F2429] mb-1.5">
                تأكيد رمز القفل (4 أرقام)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinConfirm}
                onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full h-14 px-4 rounded-2xl border-2 border-gray-200 bg-gray-50 focus:bg-white focus:border-[#8B1E24] focus:outline-none text-2xl font-black text-center tracking-[0.6em] tabular-nums"
                dir="ltr"
              />
            </div>
          )}

          {pinError && <p className="text-xs font-bold text-red-600">{pinError}</p>}

          <button
            type="submit"
            disabled={pinSaving}
            className="w-full h-13 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] text-white font-extrabold text-base"
          >
            {pinSaving ? 'جاري الحفظ...' : pinModalMode === 'disable' ? 'إلغاء القفل' : 'حفظ الرمز'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
