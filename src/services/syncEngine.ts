import type { Table } from 'dexie';
import { countPendingUnsynced, db, onLocalMutation } from '../db/indexedDb';
import type {
  AppSettings,
  Customer,
  DailyInventory,
  DebtTransaction,
  Product,
  SyncMeta,
  SyncState,
} from '../types/models';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

const LAST_SYNC_STORAGE_KEY = 'momen_meats_last_sync_at';

type SyncListener = (state: SyncState) => void;

const listeners = new Set<SyncListener>();

let currentState: SyncState = {
  mode: isSupabaseConfigured ? (navigator.onLine ? 'idle' : 'offline') : 'unconfigured',
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  pendingCount: 0,
  lastSyncedAt: typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_SYNC_STORAGE_KEY) : null,
  errorMessage: null,
};

let isSyncRunning = false;
let pendingResync = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;

function emitState(patch: Partial<SyncState>) {
  currentState = { ...currentState, ...patch };
  listeners.forEach((fn) => fn(currentState));
}

export function getSyncState(): SyncState {
  return currentState;
}

export function subscribeSyncState(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => listeners.delete(listener);
}

function stripSyncMeta<T extends SyncMeta>(row: T): Omit<T, '_synced'> {
  const { _synced: _ignored, ...clean } = row;
  return clean;
}

async function pushTable<T extends SyncMeta & { id: string }>(
  tableName: string,
  dexieTable: Table<T, string>,
  onConflict = 'id'
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const unsynced = await dexieTable.where('_synced').equals(0).toArray();
  if (unsynced.length === 0) return;

  const payload = unsynced.map((row) => stripSyncMeta(row)) as Record<string, unknown>[];
  const { error } = await supabase.from(tableName).upsert(payload, { onConflict });
  if (error) {
    throw new Error(`${tableName}: ${error.message}`);
  }

  await db.transaction('rw', dexieTable, async () => {
    for (const row of unsynced) {
      const latestLocal = await dexieTable.get(row.id);
      // Only mark synced if no newer local edit arrived while request was in flight
      if (latestLocal && (latestLocal as { updated_at?: string }).updated_at === (row as { updated_at?: string }).updated_at) {
        await dexieTable.put({ ...latestLocal, _synced: 1 });
      }
    }
  });
}

async function pullTable<T extends SyncMeta & { id: string; updated_at: string }>(
  tableName: string,
  dexieTable: Table<T, string>,
  normalize?: (row: Record<string, unknown>) => T
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { data, error } = await supabase.from(tableName).select('*');
  if (error) {
    throw new Error(`pull ${tableName}: ${error.message}`);
  }
  if (!data || data.length === 0) return;

  await db.transaction('rw', dexieTable, async () => {
    for (const raw of data as Record<string, unknown>[]) {
      const remote = normalize ? normalize(raw) : ({ ...raw, _synced: 1 } as T);
      const local = await dexieTable.get(remote.id);

      if (!local) {
        await dexieTable.put({ ...remote, _synced: 1 });
        continue;
      }

      const remoteTime = new Date(remote.updated_at).getTime();
      const localTime = new Date(local.updated_at).getTime();

      // Last-write-wins: accept remote if newer or equal (and local isn't newer unsynced)
      if (local._synced !== 0 || remoteTime >= localTime) {
        if (remoteTime >= localTime) {
          await dexieTable.put({ ...remote, _synced: 1 });
        }
      }
    }
  });
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function syncAllNow(): Promise<boolean> {
  const pendingBefore = await countPendingUnsynced();

  if (!isSupabaseConfigured) {
    emitState({
      mode: 'unconfigured',
      isOnline: navigator.onLine,
      pendingCount: pendingBefore,
      errorMessage: null,
    });
    return false;
  }

  if (!navigator.onLine) {
    emitState({
      mode: 'offline',
      isOnline: false,
      pendingCount: pendingBefore,
      errorMessage: null,
    });
    return false;
  }

  if (isSyncRunning) {
    pendingResync = true;
    return false;
  }

  isSyncRunning = true;
  emitState({
    mode: 'syncing',
    isOnline: true,
    pendingCount: pendingBefore,
    errorMessage: null,
  });

  try {
    // 1. Push local changes in FK dependency order
    await pushTable<AppSettings>('app_settings', db.app_settings, 'id');
    await pushTable<Product>('products', db.products, 'id');
    await pushTable<Customer>('customers', db.customers, 'id');
    await pushTable<DailyInventory>('daily_inventory', db.daily_inventory, 'inventory_date,product_id');
    await pushTable<DebtTransaction>('debt_transactions', db.debt_transactions, 'id');

    // 2. Pull remote changes and merge LWW
    await pullTable<AppSettings>('app_settings', db.app_settings, (r) => ({
      id: 'default',
      shop_name: String(r.shop_name || 'مؤمن للحوم الحمراء والبيضاء'),
      currency: String(r.currency || 'د.ل'),
      pin_enabled: Boolean(r.pin_enabled),
      pin_hash: r.pin_hash ? String(r.pin_hash) : null,
      seeded_initial_products: Boolean(r.seeded_initial_products),
      updated_at: String(r.updated_at),
      _synced: 1,
    }));

    await pullTable<Product>('products', db.products, (r) => ({
      id: String(r.id),
      name: String(r.name),
      category: r.category === 'white' ? 'white' : 'red',
      unit: r.unit === 'piece' ? 'piece' : 'kg',
      price_per_unit: toNullableNum(r.price_per_unit),
      min_stock_alert: toNum(r.min_stock_alert, 0),
      sort_order: toNum(r.sort_order, 0),
      is_active: Boolean(r.is_active),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
      deleted_at: r.deleted_at ? String(r.deleted_at) : null,
      _synced: 1,
    }));

    await pullTable<Customer>('customers', db.customers, (r) => ({
      id: String(r.id),
      name: String(r.name),
      phone: r.phone ? String(r.phone) : null,
      note: r.note ? String(r.note) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
      deleted_at: r.deleted_at ? String(r.deleted_at) : null,
      _synced: 1,
    }));

    await pullTable<DailyInventory>('daily_inventory', db.daily_inventory, (r) => ({
      id: String(r.id),
      inventory_date: String(r.inventory_date).slice(0, 10),
      product_id: String(r.product_id),
      incoming_qty: toNum(r.incoming_qty, 0),
      remaining_qty: toNum(r.remaining_qty, 0),
      notes: r.notes ? String(r.notes) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
      deleted_at: r.deleted_at ? String(r.deleted_at) : null,
      _synced: 1,
    }));

    await pullTable<DebtTransaction>('debt_transactions', db.debt_transactions, (r) => ({
      id: String(r.id),
      customer_id: String(r.customer_id),
      type: r.type === 'payment' ? 'payment' : 'debt',
      amount: toNum(r.amount, 0),
      description: r.description ? String(r.description) : null,
      product_id: r.product_id ? String(r.product_id) : null,
      deducted_qty: toNullableNum(r.deducted_qty),
      deducted_from_inventory: Boolean(r.deducted_from_inventory),
      transaction_date: String(r.transaction_date),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
      deleted_at: r.deleted_at ? String(r.deleted_at) : null,
      _synced: 1,
    }));

    const nowIso = new Date().toISOString();
    localStorage.setItem(LAST_SYNC_STORAGE_KEY, nowIso);
    const pendingAfter = await countPendingUnsynced();

    emitState({
      mode: 'synced',
      isOnline: true,
      pendingCount: pendingAfter,
      lastSyncedAt: nowIso,
      errorMessage: null,
    });
    return true;
  } catch (err) {
    const pendingAfter = await countPendingUnsynced();
    const message = err instanceof Error ? err.message : 'تعذرت المزامنة مع السحابة';
    emitState({
      mode: navigator.onLine ? 'error' : 'offline',
      isOnline: navigator.onLine,
      pendingCount: pendingAfter,
      errorMessage: message,
    });
    return false;
  } finally {
    isSyncRunning = false;
    if (pendingResync && navigator.onLine) {
      pendingResync = false;
      scheduleDebouncedSync(600);
    }
  }
}

export function scheduleDebouncedSync(delayMs = 1100): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    void syncAllNow();
  }, delayMs);
}

export function initSyncEngine(): void {
  if (initialized) return;
  initialized = true;

  // Refresh pending count immediately
  void countPendingUnsynced().then((pendingCount) => emitState({ pendingCount }));

  // Trigger sync on any local write
  onLocalMutation(() => {
    void countPendingUnsynced().then((pendingCount) => emitState({ pendingCount }));
    if (navigator.onLine && isSupabaseConfigured) {
      scheduleDebouncedSync(900);
    }
  });

  // React to connectivity transitions
  window.addEventListener('online', () => {
    emitState({ isOnline: true });
    void syncAllNow();
  });

  window.addEventListener('offline', () => {
    void countPendingUnsynced().then((pendingCount) => {
      emitState({ mode: 'offline', isOnline: false, pendingCount });
    });
  });

  // Sync when app returns to foreground
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void syncAllNow();
    }
  });

  // Initial sync & periodic background pull (every 45s while visible & online)
  if (navigator.onLine && isSupabaseConfigured) {
    void syncAllNow();
  }

  window.setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine && isSupabaseConfigured) {
      void syncAllNow();
    }
  }, 45_000);
}

// ============================================================================
// JSON Backup Export & Import
// ============================================================================

export interface BackupSnapshot {
  app: string;
  version: string;
  exported_at: string;
  data: {
    products: Omit<Product, '_synced'>[];
    daily_inventory: Omit<DailyInventory, '_synced'>[];
    customers: Omit<Customer, '_synced'>[];
    debt_transactions: Omit<DebtTransaction, '_synced'>[];
    app_settings: Omit<AppSettings, '_synced'>[];
  };
}

export async function exportJsonBackup(): Promise<BackupSnapshot> {
  const [products, daily_inventory, customers, debt_transactions, app_settings] = await Promise.all([
    db.products.toArray(),
    db.daily_inventory.toArray(),
    db.customers.toArray(),
    db.debt_transactions.toArray(),
    db.app_settings.toArray(),
  ]);

  return {
    app: 'مؤمن للحوم الحمراء والبيضاء',
    version: '1.0.0',
    exported_at: new Date().toISOString(),
    data: {
      products: products.map(stripSyncMeta),
      daily_inventory: daily_inventory.map(stripSyncMeta),
      customers: customers.map(stripSyncMeta),
      debt_transactions: debt_transactions.map(stripSyncMeta),
      app_settings: app_settings.map(stripSyncMeta),
    },
  };
}

export async function importJsonBackup(snapshot: BackupSnapshot): Promise<void> {
  if (!snapshot?.data || !Array.isArray(snapshot.data.products) || !Array.isArray(snapshot.data.customers)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح');
  }

  await db.transaction(
    'rw',
    [db.products, db.daily_inventory, db.customers, db.debt_transactions, db.app_settings],
    async () => {
      if (snapshot.data.products.length > 0) {
        await db.products.bulkPut(snapshot.data.products.map((r) => ({ ...r, _synced: 0 })));
      }
      if (Array.isArray(snapshot.data.daily_inventory) && snapshot.data.daily_inventory.length > 0) {
        await db.daily_inventory.bulkPut(snapshot.data.daily_inventory.map((r) => ({ ...r, _synced: 0 })));
      }
      if (snapshot.data.customers.length > 0) {
        await db.customers.bulkPut(snapshot.data.customers.map((r) => ({ ...r, _synced: 0 })));
      }
      if (Array.isArray(snapshot.data.debt_transactions) && snapshot.data.debt_transactions.length > 0) {
        await db.debt_transactions.bulkPut(snapshot.data.debt_transactions.map((r) => ({ ...r, _synced: 0 })));
      }
      if (Array.isArray(snapshot.data.app_settings) && snapshot.data.app_settings.length > 0) {
        await db.app_settings.bulkPut(snapshot.data.app_settings.map((r) => ({ ...r, _synced: 0 })));
      }
    }
  );

  if (navigator.onLine && isSupabaseConfigured) {
    scheduleDebouncedSync(400);
  }
}
