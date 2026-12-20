export type ProductCategory = 'red' | 'white';
export type ProductUnit = 'kg' | 'piece';
export type DebtTransactionType = 'debt' | 'payment';
export type ActiveTab = 'home' | 'inventory' | 'debts' | 'settings';

export interface SyncMeta {
  _synced?: 0 | 1; // 0 = pending push, 1 = synced with Supabase
}

export interface Product extends SyncMeta {
  id: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  price_per_unit: number | null;
  min_stock_alert: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface DailyInventory extends SyncMeta {
  id: string;
  inventory_date: string; // YYYY-MM-DD
  product_id: string;
  incoming_qty: number;
  remaining_qty: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Customer extends SyncMeta {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface DebtTransaction extends SyncMeta {
  id: string;
  customer_id: string;
  type: DebtTransactionType;
  amount: number;
  description: string | null;
  product_id: string | null;
  deducted_qty: number | null;
  deducted_from_inventory: boolean;
  transaction_date: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface AppSettings extends SyncMeta {
  id: 'default';
  shop_name: string;
  currency: string;
  pin_enabled: boolean;
  pin_hash: string | null;
  seeded_initial_products: boolean;
  updated_at: string;
}

export type SyncStatusMode = 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'unconfigured';

export interface SyncState {
  mode: SyncStatusMode;
  isOnline: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  errorMessage: string | null;
}

export interface UpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseNotes: string;
  downloadUrl: string;
  releaseUrl: string;
  publishedAt: string | null;
}

export interface CustomerWithBalance extends Customer {
  totalDebt: number;
  totalPaid: number;
  balance: number;
  lastActivityAt: string;
  transactionCount: number;
}
