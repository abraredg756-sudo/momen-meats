import { Check, Copy, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { buildWhatsAppUrl } from '../utils/format';
import { ModalSheet } from './ui/ModalSheet';

interface InventoryShareModalProps {
  open: boolean;
  summaryText: string;
  onClose: () => void;
}

export function InventoryShareModal({ open, summaryText, onClose }: InventoryShareModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = summaryText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleWhatsApp = () => {
    const url = buildWhatsAppUrl(null, summaryText);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="مشاركة ملخص الجرد"
      subtitle="أرسله مباشرة عبر واتساب أو انسخ النص المرتب"
    >
      <div className="space-y-4">
        <pre className="w-full max-h-72 overflow-y-auto p-4 rounded-2xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-[#1F2429] whitespace-pre-wrap font-sans leading-relaxed">
          {summaryText}
        </pre>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleWhatsApp}
            className="h-13 rounded-2xl bg-[#15803D] active:bg-[#166534] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
          >
            <MessageCircle className="w-5 h-5" />
            <span>إرسال واتساب</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="h-13 rounded-2xl bg-[#1F2429] active:bg-black text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
          >
            {copied ? <Check className="w-5 h-5 text-emerald-400" /> : <Copy className="w-5 h-5" />}
            <span>{copied ? 'تم النسخ ✓' : 'نسخ النص'}</span>
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
