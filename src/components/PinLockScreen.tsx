import { Delete, Lock } from 'lucide-react';
import { useState } from 'react';
import { APP_NAME } from '../constants/app';
import { sha256Hex } from '../utils/format';

interface PinLockScreenProps {
  expectedHash: string;
  onUnlock: () => void;
}

export function PinLockScreen({ expectedHash, onUnlock }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleDigit = async (digit: string) => {
    if (checking || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError('');

    if (next.length === 4) {
      setChecking(true);
      const hashed = await sha256Hex(next);
      if (hashed === expectedHash) {
        onUnlock();
      } else {
        setError('رمز القفل غير صحيح، حاول مرة أخرى');
        setTimeout(() => {
          setPin('');
          setChecking(false);
        }, 450);
      }
    }
  };

  const handleBackspace = () => {
    if (checking) return;
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="fixed inset-0 z-[100] bg-gradient-to-b from-[#8B1E24] via-[#75181D] to-[#581014] text-white flex flex-col items-center justify-between px-6 py-10 safe-top safe-bottom">
      <div className="flex flex-col items-center text-center mt-4">
        <div className="w-20 h-20 rounded-2xl overflow-hidden shadow-xl border-2 border-white/25 mb-4 bg-[#8B1E24]">
          <img src="/icons/icon-192.png" alt={APP_NAME} className="w-full h-full object-cover" />
        </div>
        <h1 className="text-xl font-extrabold">{APP_NAME}</h1>
        <div className="flex items-center gap-1.5 text-white/80 text-sm mt-1">
          <Lock className="w-4 h-4" />
          <span>أدخل رمز القفل للمتابعة</span>
        </div>

        {/* 4 PIN dots */}
        <div className="flex items-center gap-4 mt-7" dir="ltr">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full transition-all duration-150 ${
                idx < pin.length ? 'bg-white scale-110 shadow' : 'bg-white/25 border border-white/40'
              }`}
            />
          ))}
        </div>

        <div className="h-6 mt-3">
          {error && <p className="text-xs font-bold text-amber-200">{error}</p>}
        </div>
      </div>

      {/* Numeric keypad */}
      <div className="w-full max-w-xs grid grid-cols-3 gap-3.5 mb-2" dir="ltr">
        {digits.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => void handleDigit(d)}
            className="h-16 rounded-2xl bg-white/12 active:bg-white/25 text-2xl font-extrabold tabular-nums transition-colors"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          onClick={() => void handleDigit('0')}
          className="h-16 rounded-2xl bg-white/12 active:bg-white/25 text-2xl font-extrabold tabular-nums transition-colors"
        >
          0
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          aria-label="مسح"
          className="h-16 rounded-2xl bg-white/8 active:bg-white/20 flex items-center justify-center transition-colors"
        >
          <Delete className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
