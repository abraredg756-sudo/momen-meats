import { Share, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { APP_SHORT_NAME } from '../constants/app';

const DISMISS_KEY = 'momen_ios_install_dismissed_v1';

export function IosInstallBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    const isCapacitor = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
    const dismissed = localStorage.getItem(DISMISS_KEY) === '1';

    if (isIos && !isStandalone && !isCapacitor && !dismissed) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  };

  return (
    <div className="fixed bottom-20 inset-x-3 z-40 sm:max-w-md sm:mx-auto animate-slide-up">
      <div className="bg-white border-2 border-[#8B1E24]/25 rounded-2xl shadow-xl p-4">
        <div className="flex items-start gap-3">
          <img
            src="/apple-touch-icon.png"
            alt={APP_SHORT_NAME}
            className="w-12 h-12 rounded-xl shadow shrink-0 border border-gray-100"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#1F2429]">
                تثبيت {APP_SHORT_NAME} على الآيفون
              </h3>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="إغلاق"
                className="p-1 rounded-lg text-gray-400 active:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5C646D] leading-relaxed mt-1">
              للتشغيل السريع بملء الشاشة وبدون إنترنت: اضغط زر المشاركة{' '}
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#FDF2F3] text-[#8B1E24] rounded font-bold mx-0.5">
                <Share className="w-3 h-3" /> ⬆️
              </span>{' '}
              ثم اختر: <strong className="text-[#1F2429]">إضافة إلى الشاشة الرئيسية</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
