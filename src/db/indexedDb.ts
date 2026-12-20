import Dexie, { type Table } from 'dexie';
import { APP_CURRENCY, APP_NAME, INITIAL_LIBYAN_PRODUCTS } from '../constants/app';
import type {
  AppSettings,
  Customer,
  DailyInventory,
  DebtTransaction,
  Product,
  ProductCategory,
  ProductUnit,
} from '../types/models';
import { generateUUID, getTodayISO } from '../utils/format';

export class MomenMeatsDB extends Dexie {
  products!: Table<Product, string>;
  daily_inventory!: Table<DailyInventory, string>;
  customers!: Table<Customer, string>;
  debt_transactions!: Table<DebtTransaction, string>;
  app_settings!: Table<AppSettings, string>;

  constructor() {
    super('MomenMeatsDB');
    this.version(1).stores({
      products: 'id, category, sort_order, updated_at, _synced',
      daily_inventory: 'id, inventory_date, product_id, [inventory_date+product_id], updated_at, _synced',
      customers: 'id, name, phone, updated_at, _synced',
      debt_transactions: 'id, customer_id, type, transaction_date, updated_at, _synced',
      app_settings: 'id, updated_at, _synced',
    });
  }
}

export const db = new MomenMeatsDB();

// Listener for triggering debounced background sync after any local mutation
type MutationListener = () => void;
const mutationListeners = new Set<MutationListener>();

export function onLocalMutation(listener: MutationListener): () => void {
  mutationListeners.add(listener);
  return () => mutationListeners.delete(listener);
}

function notifyMutation() {
  mutationListeners.forEach((fn) => fn());
}

/**
 * Deterministic RFC-4122-shaped UUID for (inventory_date, product_id)
 * so offline edits from Android & iPhone for the same day+product merge cleanly with zero unique-key conflicts.
 */
export function deterministicInventoryId(inventoryDate: string, productId: string): string {
  const input = `inv:${inventoryDate}:${productId}`;
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const parts: string[] = [];

  for (let s = 0; s < 4; s++) {
    let h = seeds[s] >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + s * 31;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    parts.push((h >>> 0).toString(16).padStart(8, '0'));
  }

  const hex = parts.join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

let seedPromise: Promise<void> | null = null;

export async function ensureInitialData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    await db.transaction('rw', db.app_settings, db.products, async () => {
      let settings = await db.app_settings.get('default');
      const existingProductsCount = await db.products.count();

      if (!settings) {
        settings = {
          id: 'default',
          shop_name: APP_NAME,
          currency: APP_CURRENCY,
          pin_enabled: false,
          pin_hash: null,
          seeded_initial_products: true,
          updated_at: '2026-01-01T00:00:00.000Z',
          _synced: 0,
        };
        await db.app_settings.put(settings);
      }

      if (existingProductsCount === 0) {
        const seededRows: Product[] = INITIAL_LIBYAN_PRODUCTS.map((p) => ({
          ...p,
          _synced: 0,
        }));
        await db.products.bulkPut(seededRows);
      }
    });
  })();
  return seedPromise;
}

// ============================================================================
// Products CRUD
// ============================================================================

export async function createProduct(input: {
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  price_per_unit: number | null;
  min_stock_alert: number;
}): Promise<Product> {
  const now = new Date().toISOString();
  const count = await db.products.count();
  const product: Product = {
    id: generateUUID(),
    name: input.name.trim(),
    category: input.category,
    unit: input.unit,
    price_per_unit: input.price_per_unit !== null && Number.isFinite(input.price_per_unit) ? Math.max(0, input.price_per_unit) : null,
    min_stock_alert: Math.max(0, Number(input.min_stock_alert) || 0),
    sort_order: count + 1,
    is_active: true,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    _synced: 0,
  };
  await db.products.put(product);
  notifyMutation();
  return product;
}

export async function updateProduct(
  id: string,
  patch: Partial<Pick<Product, 'name' | 'category' | 'unit' | 'price_per_unit' | 'min_stock_alert' | 'is_active' | 'sort_order'>>
): Promise<void> {
  const existing = await db.products.get(id);
  if (!existing) return;
  const updated: Product = {
    ...existing,
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    updated_at: new Date().toISOString(),
    _synced: 0,
  };
  await db.products.put(updated);
  notifyMutation();
}

export async function softDeleteProduct(id: string): Promise<void> {
  const existing = await db.products.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.products.put({
    ...existing,
    is_active: false,
    deleted_at: now,
    updated_at: now,
    _synced: 0,
  });
  notifyMutation();
}

// ============================================================================
// Daily Inventory CRUD
// ============================================================================

export async function upsertDailyInventory(
  inventoryDate: string,
  productId: string,
  patch: { incoming_qty?: number; remaining_qty?: number; notes?: string | null }
): Promise<DailyInventory> {
  const now = new Date().toISOString();
  const existing =
    (await db.daily_inventory
      .where('[inventory_date+product_id]')
      .equals([inventoryDate, productId])
      .first()) ?? null;

  const id = existing?.id ?? deterministicInventoryId(inventoryDate, productId);
  const nextIncoming =
    patch.incoming_qty !== undefined
      ? Math.max(0, Math.round(patch.incoming_qty * 1000) / 1000)
      : existing?.incoming_qty ?? 0;
  const nextRemaining =
    patch.remaining_qty !== undefined
      ? Math.max(0, Math.round(patch.remaining_qty * 1000) / 1000)
      : existing?.remaining_qty ?? 0;

  const record: DailyInventory = {
    id,
    inventory_date: inventoryDate,
    product_id: productId,
    incoming_qty: nextIncoming,
    remaining_qty: nextRemaining,
    notes: patch.notes !== undefined ? patch.notes : existing?.notes ?? null,
    created_at: existing?.created_at ?? now,
    updated_at: now,
    deleted_at: null,
    _synced: 0,
  };

  await db.daily_inventory.put(record);
  notifyMutation();
  return record;
}

export async function carryOverInventoryFromDate(fromDateISO: string, toDateISO: string): Promise<number> {
  const sourceRows = await db.daily_inventory.where('inventory_date').equals(fromDateISO).toArray();
  const activeSource = sourceRows.filter((r) => !r.deleted_at && r.remaining_qty > 0);
  if (activeSource.length === 0) return 0;

  const now = new Date().toISOString();
  let carried = 0;

  await db.transaction('rw', db.daily_inventory, async () => {
    for (const src of activeSource) {
      const existing = await db.daily_inventory
        .where('[inventory_date+product_id]')
        .equals([toDateISO, src.product_id])
        .first();
      if (!existing || (existing.remaining_qty === 0 && existing.incoming_qty === 0)) {
        const id = existing?.id ?? deterministicInventoryId(toDateISO, src.product_id);
        await db.daily_inventory.put({
          id,
          inventory_date: toDateISO,
          product_id: src.product_id,
          incoming_qty: existing?.incoming_qty ?? 0,
          remaining_qty: src.remaining_qty,
          notes: existing?.notes ?? null,
          created_at: existing?.created_at ?? now,
          updated_at: now,
          deleted_at: null,
          _synced: 0,
        });
        carried++;
      }
    }
  });

  if (carried > 0) notifyMutation();
  return carried;
}

// ============================================================================
// Customers & Debt Transactions CRUD
// ============================================================================

export async function createCustomer(input: {
  name: string;
  phone?: string | null;
  note?: string | null;
}): Promise<Customer> {
  const now = new Date().toISOString();
  const customer: Customer = {
    id: generateUUID(),
    name: input.name.trim(),
    phone: input.phone?.trim() || null,
    note: input.note?.trim() || null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    _synced: 0,
  };
  await db.customers.put(customer);
  notifyMutation();
  return customer;
}

export async function updateCustomer(
  id: string,
  patch: Partial<Pick<Customer, 'name' | 'phone' | 'note'>>
): Promise<void> {
  const existing = await db.customers.get(id);
  if (!existing) return;
  await db.customers.put({
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    phone: patch.phone !== undefined ? patch.phone?.trim() || null : existing.phone,
    note: patch.note !== undefined ? patch.note?.trim() || null : existing.note,
    updated_at: new Date().toISOString(),
    _synced: 0,
  });
  notifyMutation();
}

export async function softDeleteCustomer(id: string): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', db.customers, db.debt_transactions, async () => {
    const existing = await db.customers.get(id);
    if (existing) {
      await db.customers.put({
        ...existing,
        deleted_at: now,
        updated_at: now,
        _synced: 0,
      });
    }
    const txs = await db.debt_transactions.where('customer_id').equals(id).toArray();
    for (const tx of txs) {
      if (!tx.deleted_at) {
        await db.debt_transactions.put({
          ...tx,
          deleted_at: now,
          updated_at: now,
          _synced: 0,
        });
      }
    }
  });
  notifyMutation();
}

export async function addDebtTransaction(input: {
  customer_id: string;
  type: 'debt' | 'payment';
  amount: number;
  description?: string | null;
  product_id?: string | null;
  deducted_qty?: number | null;
  deducted_from_inventory?: boolean;
}): Promise<DebtTransaction> {
  const now = new Date().toISOString();
  const cleanAmount = Math.round(Math.max(0.01, Number(input.amount)) * 100) / 100;
  const shouldDeduct =
    input.type === 'debt' &&
    Boolean(input.deducted_from_inventory) &&
    Boolean(input.product_id) &&
    Number(input.deducted_qty) > 0;

  const tx: DebtTransaction = {
    id: generateUUID(),
    customer_id: input.customer_id,
    type: input.type,
    amount: cleanAmount,
    description: input.description?.trim() || null,
    product_id: input.product_id || null,
    deducted_qty: shouldDeduct ? Math.round(Number(input.deducted_qty) * 1000) / 1000 : null,
    deducted_from_inventory: shouldDeduct,
    transaction_date: now,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    _synced: 0,
  };

  await db.transaction('rw', db.debt_transactions, db.daily_inventory, async () => {
    await db.debt_transactions.put(tx);

    if (shouldDeduct && input.product_id && tx.deducted_qty) {
      const todayISO = getTodayISO();
      const existingInv = await db.daily_inventory
        .where('[inventory_date+product_id]')
        .equals([todayISO, input.product_id])
        .first();

      const invId = existingInv?.id ?? deterministicInventoryId(todayISO, input.product_id);
      const currentRemaining = existingInv?.remaining_qty ?? 0;
      const nextRemaining = Math.max(0, Math.round((currentRemaining - tx.deducted_qty) * 1000) / 1000);

      await db.daily_inventory.put({
        id: invId,
        inventory_date: todayISO,
        product_id: input.product_id,
        incoming_qty: existingInv?.incoming_qty ?? 0,
        remaining_qty: nextRemaining,
        notes: existingInv?.notes ?? null,
        created_at: existingInv?.created_at ?? now,
        updated_at: now,
        deleted_at: null,
        _synced: 0,
      });
    }
  });

  notifyMutation();
  return tx;
}

export async function softDeleteDebtTransaction(id: string): Promise<void> {
  const existing = await db.debt_transactions.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.debt_transactions.put({
    ...existing,
    deleted_at: now,
    updated_at: now,
    _synced: 0,
  });
  notifyMutation();
}

// ============================================================================
// App Settings CRUD
// ============================================================================

export async function updateAppSettings(
  patch: Partial<Pick<AppSettings, 'shop_name' | 'pin_enabled' | 'pin_hash'>>
): Promise<AppSettings> {
  const existing = await db.app_settings.get('default');
  const next: AppSettings = {
    id: 'default',
    shop_name: patch.shop_name ?? existing?.shop_name ?? APP_NAME,
    currency: existing?.currency ?? APP_CURRENCY,
    pin_enabled: patch.pin_enabled !== undefined ? patch.pin_enabled : existing?.pin_enabled ?? false,
    pin_hash: patch.pin_hash !== undefined ? patch.pin_hash : existing?.pin_hash ?? null,
    seeded_initial_products: existing?.seeded_initial_products ?? true,
    updated_at: new Date().toISOString(),
    _synced: 0,
  };
  await db.app_settings.put(next);
  notifyMutation();
  return next;
}

export async function countPendingUnsynced(): Promise<number> {
  const [p, i, c, t, s] = await Promise.all([
    db.products.where('_synced').equals(0).count(),
    db.daily_inventory.where('_synced').equals(0).count(),
    db.customers.where('_synced').equals(0).count(),
    db.debt_transactions.where('_synced').equals(0).count(),
    db.app_settings.where('_synced').equals(0).count(),
  ]);
  return p + i + c + t + s;
}
