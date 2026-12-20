-- ============================================================================
-- مؤمن للحوم الحمراء والبيضاء — Supabase Postgres Schema & RLS Policies
-- Tables: products, daily_inventory, customers, debt_transactions, app_settings
-- ============================================================================

-- 1. Trigger function for automatic updated_at maintenance (safe search_path)
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.updated_at is null or new.updated_at = old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- 2. Products table (لحوم حمراء / لحوم بيضاء)
create table if not exists public.products (
  id uuid primary key,
  name text not null check (char_length(trim(name)) > 0),
  category text not null check (category in ('red', 'white')),
  unit text not null default 'kg' check (unit in ('kg', 'piece')),
  price_per_unit numeric(12, 2) null check (price_per_unit is null or price_per_unit >= 0),
  min_stock_alert numeric(12, 3) not null default 0 check (min_stock_alert >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null
);

create index if not exists idx_products_category_sort
  on public.products (category, sort_order)
  where deleted_at is null;

create index if not exists idx_products_updated_at
  on public.products (updated_at desc);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

-- 3. Daily Inventory table (الجرد اليومي المؤرخ)
create table if not exists public.daily_inventory (
  id uuid primary key,
  inventory_date date not null,
  product_id uuid not null references public.products(id) on delete cascade,
  incoming_qty numeric(12, 3) not null default 0 check (incoming_qty >= 0),
  remaining_qty numeric(12, 3) not null default 0 check (remaining_qty >= 0),
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  constraint uq_daily_inventory_date_product unique (inventory_date, product_id)
);

create index if not exists idx_daily_inventory_date
  on public.daily_inventory (inventory_date desc);

create index if not exists idx_daily_inventory_product
  on public.daily_inventory (product_id);

create index if not exists idx_daily_inventory_updated_at
  on public.daily_inventory (updated_at desc);

drop trigger if exists trg_daily_inventory_updated_at on public.daily_inventory;
create trigger trg_daily_inventory_updated_at
  before update on public.daily_inventory
  for each row execute function public.handle_updated_at();

-- 4. Customers table (دفتر الزبائن)
create table if not exists public.customers (
  id uuid primary key,
  name text not null check (char_length(trim(name)) > 0),
  phone text null,
  note text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null
);

create index if not exists idx_customers_name
  on public.customers (name)
  where deleted_at is null;

create index if not exists idx_customers_updated_at
  on public.customers (updated_at desc);

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.handle_updated_at();

-- 5. Debt Transactions table (حركات الديون والتسديدات)
create table if not exists public.debt_transactions (
  id uuid primary key,
  customer_id uuid not null references public.customers(id) on delete cascade,
  type text not null check (type in ('debt', 'payment')),
  amount numeric(12, 2) not null check (amount > 0),
  description text null,
  product_id uuid null references public.products(id) on delete set null,
  deducted_qty numeric(12, 3) null check (deducted_qty is null or deducted_qty >= 0),
  deducted_from_inventory boolean not null default false,
  transaction_date timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null
);

create index if not exists idx_debt_transactions_customer_date
  on public.debt_transactions (customer_id, transaction_date desc)
  where deleted_at is null;

create index if not exists idx_debt_transactions_date
  on public.debt_transactions (transaction_date desc)
  where deleted_at is null;

create index if not exists idx_debt_transactions_product_id
  on public.debt_transactions (product_id)
  where product_id is not null;

create index if not exists idx_debt_transactions_updated_at
  on public.debt_transactions (updated_at desc);

drop trigger if exists trg_debt_transactions_updated_at on public.debt_transactions;
create trigger trg_debt_transactions_updated_at
  before update on public.debt_transactions
  for each row execute function public.handle_updated_at();

-- 6. App Settings table (إعدادات التطبيق وقفل PIN)
create table if not exists public.app_settings (
  id text primary key check (id = 'default'),
  shop_name text not null default 'مؤمن للحوم الحمراء والبيضاء',
  currency text not null default 'د.ل',
  pin_enabled boolean not null default false,
  pin_hash text null,
  seeded_initial_products boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.handle_updated_at();

-- 7. Explicit Data API Grants for anon & authenticated
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.products to anon, authenticated;
grant select, insert, update, delete on public.daily_inventory to anon, authenticated;
grant select, insert, update, delete on public.customers to anon, authenticated;
grant select, insert, update, delete on public.debt_transactions to anon, authenticated;
grant select, insert, update, delete on public.app_settings to anon, authenticated;

-- 8. Row Level Security (RLS) Policies
-- Single-shop direct-open app (no mandatory user login screen; PIN optional locally/synced)
alter table public.products enable row level security;
alter table public.daily_inventory enable row level security;
alter table public.customers enable row level security;
alter table public.debt_transactions enable row level security;
alter table public.app_settings enable row level security;

-- Products policies
drop policy if exists "products_select_policy" on public.products;
create policy "products_select_policy" on public.products
  for select to anon, authenticated
  using (id is not null);

drop policy if exists "products_insert_policy" on public.products;
create policy "products_insert_policy" on public.products
  for insert to anon, authenticated
  with check (char_length(trim(name)) > 0 and category in ('red', 'white') and unit in ('kg', 'piece'));

drop policy if exists "products_update_policy" on public.products;
create policy "products_update_policy" on public.products
  for update to anon, authenticated
  using (id is not null)
  with check (char_length(trim(name)) > 0 and category in ('red', 'white') and unit in ('kg', 'piece'));

drop policy if exists "products_delete_policy" on public.products;
create policy "products_delete_policy" on public.products
  for delete to anon, authenticated
  using (id is not null);

-- Daily Inventory policies
drop policy if exists "daily_inventory_select_policy" on public.daily_inventory;
create policy "daily_inventory_select_policy" on public.daily_inventory
  for select to anon, authenticated
  using (id is not null);

drop policy if exists "daily_inventory_insert_policy" on public.daily_inventory;
create policy "daily_inventory_insert_policy" on public.daily_inventory
  for insert to anon, authenticated
  with check (incoming_qty >= 0 and remaining_qty >= 0);

drop policy if exists "daily_inventory_update_policy" on public.daily_inventory;
create policy "daily_inventory_update_policy" on public.daily_inventory
  for update to anon, authenticated
  using (id is not null)
  with check (incoming_qty >= 0 and remaining_qty >= 0);

drop policy if exists "daily_inventory_delete_policy" on public.daily_inventory;
create policy "daily_inventory_delete_policy" on public.daily_inventory
  for delete to anon, authenticated
  using (id is not null);

-- Customers policies
drop policy if exists "customers_select_policy" on public.customers;
create policy "customers_select_policy" on public.customers
  for select to anon, authenticated
  using (id is not null);

drop policy if exists "customers_insert_policy" on public.customers;
create policy "customers_insert_policy" on public.customers
  for insert to anon, authenticated
  with check (char_length(trim(name)) > 0);

drop policy if exists "customers_update_policy" on public.customers;
create policy "customers_update_policy" on public.customers
  for update to anon, authenticated
  using (id is not null)
  with check (char_length(trim(name)) > 0);

drop policy if exists "customers_delete_policy" on public.customers;
create policy "customers_delete_policy" on public.customers
  for delete to anon, authenticated
  using (id is not null);

-- Debt Transactions policies
drop policy if exists "debt_transactions_select_policy" on public.debt_transactions;
create policy "debt_transactions_select_policy" on public.debt_transactions
  for select to anon, authenticated
  using (id is not null);

drop policy if exists "debt_transactions_insert_policy" on public.debt_transactions;
create policy "debt_transactions_insert_policy" on public.debt_transactions
  for insert to anon, authenticated
  with check (type in ('debt', 'payment') and amount > 0);

drop policy if exists "debt_transactions_update_policy" on public.debt_transactions;
create policy "debt_transactions_update_policy" on public.debt_transactions
  for update to anon, authenticated
  using (id is not null)
  with check (type in ('debt', 'payment') and amount > 0);

drop policy if exists "debt_transactions_delete_policy" on public.debt_transactions;
create policy "debt_transactions_delete_policy" on public.debt_transactions
  for delete to anon, authenticated
  using (id is not null);

-- App Settings policies
drop policy if exists "app_settings_select_policy" on public.app_settings;
create policy "app_settings_select_policy" on public.app_settings
  for select to anon, authenticated
  using (id = 'default');

drop policy if exists "app_settings_insert_policy" on public.app_settings;
create policy "app_settings_insert_policy" on public.app_settings
  for insert to anon, authenticated
  with check (id = 'default');

drop policy if exists "app_settings_update_policy" on public.app_settings;
create policy "app_settings_update_policy" on public.app_settings
  for update to anon, authenticated
  using (id = 'default')
  with check (id = 'default');

drop policy if exists "app_settings_delete_policy" on public.app_settings;
create policy "app_settings_delete_policy" on public.app_settings
  for delete to anon, authenticated
  using (id = 'default');

-- 9. Seed default settings & initial Libyan butcher shop products (deterministic UUIDs)
insert into public.app_settings (id, shop_name, currency, pin_enabled, pin_hash, seeded_initial_products)
values ('default', 'مؤمن للحوم الحمراء والبيضاء', 'د.ل', false, null, true)
on conflict (id) do nothing;

insert into public.products (id, name, category, unit, price_per_unit, min_stock_alert, sort_order, is_active)
values
  -- لحوم حمراء
  ('11111111-1111-4111-8111-000000000001', 'لحم خروف', 'red', 'kg', null, 5, 1, true),
  ('11111111-1111-4111-8111-000000000002', 'لحم بقري', 'red', 'kg', null, 5, 2, true),
  ('11111111-1111-4111-8111-000000000003', 'لحم إبل', 'red', 'kg', null, 3, 3, true),
  ('11111111-1111-4111-8111-000000000004', 'لحم مفروم', 'red', 'kg', null, 3, 4, true),
  ('11111111-1111-4111-8111-000000000005', 'كبدة', 'red', 'kg', null, 2, 5, true),
  ('11111111-1111-4111-8111-000000000006', 'أضلاع', 'red', 'kg', null, 3, 6, true),
  -- لحوم بيضاء
  ('11111111-1111-4111-8111-000000000007', 'دجاج كامل', 'white', 'kg', null, 5, 7, true),
  ('11111111-1111-4111-8111-000000000008', 'صدور دجاج', 'white', 'kg', null, 3, 8, true),
  ('11111111-1111-4111-8111-000000000009', 'أفخاذ دجاج', 'white', 'kg', null, 3, 9, true),
  ('11111111-1111-4111-8111-000000000010', 'أجنحة دجاج', 'white', 'kg', null, 2, 10, true),
  ('11111111-1111-4111-8111-000000000011', 'شاورما دجاج', 'white', 'kg', null, 2, 11, true)
on conflict (id) do nothing;
