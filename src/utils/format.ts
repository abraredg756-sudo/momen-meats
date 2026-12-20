import { APP_CURRENCY, APP_NAME } from '../constants/app';
import type { Customer, DailyInventory, DebtTransaction, Product } from '../types/models';

export function getLocalDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return getLocalDateISO(new Date());
}

export function getYesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateISO(d);
}

export function isSameLocalDay(isoTimestamp: string, targetDateISO: string): boolean {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return false;
  return getLocalDateISO(d) === targetDateISO;
}

export function formatArabicDate(dateStr: string): string {
  const date = dateStr.length === 10 ? new Date(`${dateStr}T12:00:00`) : new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('ar-LY', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatShortDate(dateStr: string): string {
  const date = dateStr.length === 10 ? new Date(`${dateStr}T12:00:00`) : new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('ar-LY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatTime(isoStr: string): string {
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar-LY', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateTime(isoStr: string): string {
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar-LY', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatCurrency(amount: number, includeSymbol = true): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rounded);
  return includeSymbol ? `${formatted} ${APP_CURRENCY}` : formatted;
}

export function formatQty(qty: number): string {
  const rounded = Math.round((Number(qty) || 0) * 1000) / 1000;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(rounded);
}

export function unitLabel(unit: 'kg' | 'piece'): string {
  return unit === 'kg' ? 'كجم' : 'قطعة';
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizeLibyanPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^\d]/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('09') && digits.length === 10) {
    digits = `218${digits.slice(1)}`;
  } else if (digits.startsWith('9') && digits.length === 9) {
    digits = `218${digits}`;
  }
  return digits.length >= 9 ? digits : null;
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string {
  const encoded = encodeURIComponent(message);
  const normalized = normalizeLibyanPhone(phone);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function buildCustomerStatementMessage(
  customer: Customer,
  transactions: DebtTransaction[],
  balance: number,
  totalDebt: number,
  totalPaid: number
): string {
  const today = formatShortDate(getTodayISO());
  const recent = [...transactions]
    .sort((a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime())
    .slice(0, 10);

  const lines: string[] = [
    'السلام عليكم ورحمة الله وبركاته 🌹',
    `تحية طيبة من *${APP_NAME}*`,
    '',
    `📄 *كشف حساب الزبون:* ${customer.name}`,
    `📅 *التاريخ:* ${today}`,
    '━━━━━━━━━━━━━━━━━━━━',
  ];

  if (recent.length > 0) {
    lines.push('*آخر الحركات:*');
    for (const tx of recent) {
      const dateTxt = formatShortDate(tx.transaction_date);
      const kind = tx.type === 'debt' ? '🔴 دين' : '🟢 سداد';
      const desc = tx.description ? ` (${tx.description})` : '';
      lines.push(`• ${dateTxt} | ${kind}: ${formatCurrency(tx.amount)}${desc}`);
    }
    lines.push('━━━━━━━━━━━━━━━━━━━━');
  }

  lines.push(`إجمالي الديون: ${formatCurrency(totalDebt)}`);
  lines.push(`إجمالي المسدد: ${formatCurrency(totalPaid)}`);
  lines.push(`💰 *الرصيد المتبقي الحالي: ${formatCurrency(balance)}*`);
  lines.push('');
  lines.push('شكراً لتعاملكم معنا، نتشرف بخدمتكم دائماً.');

  return lines.join('\n');
}

export function buildInventorySummaryText(
  dateISO: string,
  products: Product[],
  inventoryMap: Map<string, DailyInventory>
): string {
  const red = products.filter((p) => p.category === 'red');
  const white = products.filter((p) => p.category === 'white');

  let totalKgRemaining = 0;
  let totalKgIncoming = 0;
  let totalPieceRemaining = 0;
  const lowStockNames: string[] = [];

  for (const p of products) {
    const inv = inventoryMap.get(p.id);
    const inc = inv?.incoming_qty ?? 0;
    const rem = inv?.remaining_qty ?? 0;
    if (p.unit === 'kg') {
      totalKgIncoming += inc;
      totalKgRemaining += rem;
    } else {
      totalPieceRemaining += rem;
    }
    if (p.min_stock_alert > 0 && rem <= p.min_stock_alert) {
      lowStockNames.push(`${p.name} (${formatQty(rem)} ${unitLabel(p.unit)})`);
    }
  }

  const formatGroup = (title: string, items: Product[]) => {
    const out = [`*${title}:*`];
    for (const p of items) {
      const inv = inventoryMap.get(p.id);
      const inc = inv?.incoming_qty ?? 0;
      const rem = inv?.remaining_qty ?? 0;
      const u = unitLabel(p.unit);
      const warn = p.min_stock_alert > 0 && rem <= p.min_stock_alert ? ' ⚠️' : '';
      out.push(`• ${p.name}: وارد ${formatQty(inc)} ${u} | متبقي *${formatQty(rem)} ${u}*${warn}`);
    }
    return out;
  };

  const lines: string[] = [
    `🥩 *${APP_NAME}*`,
    `📋 *ملخص الجرد اليومي* — ${formatArabicDate(dateISO)}`,
    '━━━━━━━━━━━━━━━━━━━━',
    ...formatGroup('🔴 اللحوم الحمراء', red),
    '',
    ...formatGroup('⚪ اللحوم البيضاء', white),
    '━━━━━━━━━━━━━━━━━━━━',
    `📦 إجمالي الوارد (كجم): *${formatQty(totalKgIncoming)} كجم*`,
    `⚖️ إجمالي المتبقي (كجم): *${formatQty(totalKgRemaining)} كجم*`,
  ];

  if (totalPieceRemaining > 0) {
    lines.push(`🔢 إجمالي القطع المتبقية: *${formatQty(totalPieceRemaining)} قطعة*`);
  }

  if (lowStockNames.length > 0) {
    lines.push('');
    lines.push(`⚠️ *أصناف قريبة من النفاد (${lowStockNames.length}):*`);
    lines.push(lowStockNames.join('، '));
  }

  return lines.join('\n');
}

export async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`momen-meats:${text}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Lightweight deterministic fallback for non-secure HTTP dev contexts
  let hash = 5381;
  const input = `momen-meats:${text}`;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return `fb-${(hash >>> 0).toString(16)}`;
}
