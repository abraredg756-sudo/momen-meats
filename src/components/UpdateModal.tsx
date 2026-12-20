import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Download, Sparkles } from 'lucide-react';
import type { UpdateInfo } from '../types/models';
import { ModalSheet } from './ui/ModalSheet';

interface UpdateModalProps {
  open: boolean;
  updateInfo: UpdateInfo | null;
  onClose: () => void;
}

export function UpdateModal({ open, updateInfo, onClose }: UpdateModalProps) {
  if (!updateInfo) return null;

  const handleDownload = async () => {
    const url = updateInfo.downloadUrl || updateInfo.releaseUrl;
    if (!url) return;
    try {
      if (Capacitor.isNativePlatform()) {
        await Browser.open({ url });
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      window.location.href = url;
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="تحديث جديد متوفر للتطبيق"
      subtitle={`الإصدار الجديد v${updateInfo.latestVersion} (الحالي v${updateInfo.currentVersion})`}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#FDF2F3] border border-[#8B1E24]/15">
          <div className="w-11 h-11 rounded-xl bg-[#8B1E24] text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#8B1E24]">
              الإصدار v{updateInfo.latestVersion} جاهز للتحميل
            </p>
            <p className="text-xs text-[#5C646D] mt-0.5">
              سيتم تثبيت التحديث فوق النسخة الحالية بدون حذف بياناتك.
            </p>
          </div>
        </div>

        <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
          <p className="text-xs font-bold text-[#5C646D] mb-1.5">ملاحظات التحديث:</p>
          <p className="text-sm text-[#1F2429] whitespace-pre-line leading-relaxed">
            {updateInfo.releaseNotes}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="w-full h-13 rounded-2xl bg-[#8B1E24] active:bg-[#6E151A] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-md"
          >
            <Download className="w-5 h-5" />
            <span>تحميل وتثبيت التحديث (APK)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-2xl bg-gray-100 active:bg-gray-200 text-[#5C646D] font-bold text-sm"
          >
            لاحقاً
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
