-- ECONOM · módulo Economía (tablas econ_*). Ejecutar después de core.sql.
-- Seguridad:
--  * Row Level Security en todas las tablas: cada usuario solo ve y modifica sus filas.
--  * Claves foráneas compuestas (id, user_id): es imposible enlazar un movimiento con la economía,
--    categoría, entidad o saldo de otro usuario aunque se conozca su id.
--  * Límites de tamaño y de importe en la propia base de datos (no se confía en la web).
--  * Si el usuario activa la verificación en dos pasos, sus datos solo se pueden leer con sesión verificada (aal2).

create extension if not exists "pgcrypto";

-- Ajustes por usuario (meta de ahorro / inversión: cantidad fija o porcentaje)
create table if not exists public.econ_settings (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  savings_mode text not null default 'fixed' check (savings_mode in ('fixed','percent')),
  savings_value numeric(12,2) not null default 0 check (savings_value between 0 and 1e9),
  invest_mode text not null default 'fixed' check (invest_mode in ('fixed','percent')),
  invest_value numeric(12,2) not null default 0 check (invest_value between 0 and 1e9),
  currency text not null default 'EUR' check (currency = 'EUR'),
  updated_at timestamptz not null default now(),
  check (savings_mode = 'fixed' or savings_value <= 100),
  check (invest_mode = 'fixed' or invest_value <= 100)
);

-- Economías separadas (p. ej. "Personal" y "Universidad")
create table if not exists public.econ_economies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  color text not null default '#6366f1' check (color ~ '^#[0-9a-fA-F]{6}$'),
  -- true = economía que otra persona financia (padres): se calcula la liquidación mensual
  settlement boolean not null default false,
  settlement_label text not null default '' check (char_length(settlement_label) <= 60),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Categorías (lista común para todas las economías)
create table if not exists public.econ_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('expense','income')),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text not null default '🏷️' check (char_length(icon) between 1 and 8),
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Movimientos fijos que se repiten cada mes
create table if not exists public.econ_recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  economy_id uuid not null,
  kind text not null check (kind in ('expense','income')),
  description text not null default '' check (char_length(description) <= 200),
  category_id uuid,
  amount numeric(12,2) not null check (amount between 0 and 1e9),
  day int not null default 1 check (day between 1 and 28),
  start_month text not null check (start_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  end_month text check (end_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  last_month text check (last_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (economy_id, user_id) references public.econ_economies (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.econ_categories (id, user_id) on delete set null (category_id)
);

-- Movimientos (ingresos y gastos)
create table if not exists public.econ_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  economy_id uuid not null,
  kind text not null check (kind in ('expense','income')),
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  description text not null default '' check (char_length(description) <= 200),
  category_id uuid,
  amount numeric(12,2) not null check (amount between 0 and 1e9),
  is_fixed boolean not null default false,
  recurring_id uuid,
  created_at timestamptz not null default now(),
  foreign key (economy_id, user_id) references public.econ_economies (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.econ_categories (id, user_id) on delete set null (category_id),
  foreign key (recurring_id, user_id) references public.econ_recurring (id, user_id) on delete set null (recurring_id)
);

-- Patrimonio: entidades (bancos, brókers, efectivo...)
create table if not exists public.econ_entities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  notes text not null default '' check (char_length(notes) <= 300),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Cada entidad puede tener varias partes de tipo distinto
-- cash = efectivo, current = cuenta corriente, savings = ahorro, investment = inversión (fluctúa)
create table if not exists public.econ_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  entity_id uuid not null,
  type text not null check (type in ('cash','current','savings','investment')),
  label text not null default '' check (char_length(label) <= 60),
  balance numeric(14,2) not null default 0 check (balance between -1e12 and 1e12),
  notes text not null default '' check (char_length(notes) <= 300),
  updated_at date not null default current_date,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (entity_id, user_id) references public.econ_entities (id, user_id) on delete cascade
);

-- Historial: una foto del saldo por posición y día
create table if not exists public.econ_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  position_id uuid not null,
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  balance numeric(14,2) not null check (balance between -1e12 and 1e12),
  created_at timestamptz not null default now(),
  unique (position_id, date),
  foreign key (position_id, user_id) references public.econ_positions (id, user_id) on delete cascade
);

-- Nadie fuera de una sesión iniciada puede tocar estas tablas
do $$
declare t text;
begin
  foreach t in array array['econ_settings','econ_economies','econ_categories','econ_recurring','econ_transactions','econ_entities','econ_positions','econ_snapshots'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    -- 1) solo tus filas
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    -- 2) si tienes la verificación en dos pasos activada, la sesión tiene que estar verificada (aal2)
    execute format('drop policy if exists mfa_if_enabled on public.%I', t);
    execute format('create policy mfa_if_enabled on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;

-- Índices para RLS (filtra por user_id) y para las claves foráneas
create index if not exists econ_transactions_user_date on public.econ_transactions (user_id, date);
create index if not exists econ_economies_user on public.econ_economies (user_id);
create index if not exists econ_categories_user on public.econ_categories (user_id);
create index if not exists econ_entities_user on public.econ_entities (user_id);
create index if not exists econ_positions_user on public.econ_positions (user_id);
create index if not exists econ_positions_entity on public.econ_positions (entity_id, user_id);
create index if not exists econ_recurring_user on public.econ_recurring (user_id);
create index if not exists econ_recurring_economy on public.econ_recurring (economy_id, user_id);
create index if not exists econ_recurring_category on public.econ_recurring (category_id, user_id);
create index if not exists econ_snapshots_user on public.econ_snapshots (user_id);
create index if not exists econ_snapshots_position on public.econ_snapshots (position_id, user_id);
create index if not exists econ_transactions_economy on public.econ_transactions (economy_id, user_id);
create index if not exists econ_transactions_category on public.econ_transactions (category_id, user_id);
create index if not exists econ_transactions_recurring on public.econ_transactions (recurring_id, user_id);

-- 2026-11-29: ingreso que es el pago de lo que te debían de meses anteriores (libreta que paga otra persona).
-- No cuenta como ingreso del mes, pero sí rebaja la deuda acumulada.
alter table public.econ_transactions add column if not exists is_debt_payment boolean not null default false;

-- 2026-12-02: nota opcional en cada movimiento (detalles además del concepto).
alter table public.econ_transactions add column if not exists notes text not null default '' check (char_length(notes) <= 500);

-- 2026-12-02: listas de cobro ("facturas" informales). Agrupas cosas que te tiene que pagar alguien
-- (p. ej. pedidos de Amazon), sacas el listado con el total para enviarlo y la marcas como pagada.
-- tx_id: ingreso creado en econ_transactions al cobrarla. Sin clave foránea a propósito (como econ_tx_id
-- de Eventos): la lista sigue funcionando aunque se borre ese movimiento.
create table if not exists public.econ_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 80),
  person text not null default '' check (char_length(person) <= 60),
  note text not null default '' check (char_length(note) <= 300),
  date date not null default current_date check (date between '2000-01-01' and '2100-12-31'),
  paid_at date check (paid_at between '2000-01-01' and '2100-12-31'),
  tx_id uuid,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Cada línea de una lista de cobro
create table if not exists public.econ_bill_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  bill_id uuid not null,
  description text not null check (char_length(description) between 1 and 200),
  amount numeric(12,2) not null check (amount between 0 and 1e9),
  date date check (date between '2000-01-01' and '2100-12-31'),
  link text not null default '' check (char_length(link) <= 500 and (link = '' or link ~* '^https?://')),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  foreign key (bill_id, user_id) references public.econ_bills (id, user_id) on delete cascade
);

do $$
declare t text;
begin
  foreach t in array array['econ_bills','econ_bill_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists mfa_if_enabled on public.%I', t);
    execute format('create policy mfa_if_enabled on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;

create index if not exists econ_bills_user on public.econ_bills (user_id);
create index if not exists econ_bill_items_user on public.econ_bill_items (user_id);
create index if not exists econ_bill_items_bill on public.econ_bill_items (bill_id, user_id);

-- 2026-12-02: lo que te deben otras personas (préstamos y regalos a medias).
-- owed_amount: parte del movimiento que es de otras personas. En un gasto (categoría Préstamo o Regalo),
-- lo que te tienen que devolver: no cuenta como gasto tuyo. En un ingreso, lo que te devuelve owed_by
-- (un Bizum de un total): no cuenta como ingreso.
-- owed_split: en un gasto, quién debe cuánto y si ya lo pagó: [{"person","amount","paid_at"}] (máx. 20).
alter table public.econ_transactions add column if not exists owed_amount numeric(12,2) not null default 0;
alter table public.econ_transactions add column if not exists owed_by text not null default '';
alter table public.econ_transactions add column if not exists owed_split jsonb not null default '[]'::jsonb;
alter table public.econ_transactions drop constraint if exists econ_transactions_owed_check;
alter table public.econ_transactions add constraint econ_transactions_owed_check
  check (owed_amount >= 0 and owed_amount <= amount and char_length(owed_by) <= 60
         and jsonb_typeof(owed_split) = 'array' and jsonb_array_length(owed_split) <= 20 and pg_column_size(owed_split) <= 4000);
-- Línea de una lista de cobro que sale de un gasto que te deben. Sin clave foránea, como tx_id de econ_bills.
alter table public.econ_bill_items add column if not exists tx_id uuid;

-- 2026-12-02: devoluciones a tiendas (p. ej. un paquete de Amazon que vas a devolver).
-- tx_id: el gasto que devuelves (opcional; si no lo encuentras, la devolución va suelta con su libreta y fecha).
-- Desde que la apuntas, ese importe deja de contar como gasto (en el mes del gasto o, si va suelta, en el de su fecha).
-- El reembolso no se apunta como ingreso. Estados: pending (por devolver), sent (devuelta, esperando el dinero), refunded (reembolsada).
-- para poder enlazar una devolución con su gasto sin mezclar usuarios (clave foránea compuesta)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'econ_transactions_id_user_key') then
    alter table public.econ_transactions add constraint econ_transactions_id_user_key unique (id, user_id);
  end if;
end $$;

create table if not exists public.econ_returns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  economy_id uuid not null,
  tx_id uuid,
  description text not null check (char_length(description) between 1 and 200),
  store text not null default '' check (char_length(store) <= 60),
  amount numeric(12,2) not null check (amount > 0 and amount <= 1e9),
  date date not null default current_date check (date between '2000-01-01' and '2100-12-31'),
  status text not null default 'pending' check (status in ('pending', 'sent', 'refunded')),
  sent_at date check (sent_at between '2000-01-01' and '2100-12-31'),
  refunded_at date check (refunded_at between '2000-01-01' and '2100-12-31'),
  notes text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  foreign key (economy_id, user_id) references public.econ_economies (id, user_id) on delete cascade,
  foreign key (tx_id, user_id) references public.econ_transactions (id, user_id) on delete cascade
);

do $$
begin
  execute 'alter table public.econ_returns enable row level security';
  execute 'revoke all on public.econ_returns from anon';
  execute 'grant select, insert, update, delete on public.econ_returns to authenticated';
  execute 'drop policy if exists own_rows on public.econ_returns';
  execute 'create policy own_rows on public.econ_returns for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))';
  execute 'drop policy if exists mfa_if_enabled on public.econ_returns';
  execute 'create policy mfa_if_enabled on public.econ_returns as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())';
end $$;

create index if not exists econ_returns_user on public.econ_returns (user_id);
create index if not exists econ_returns_economy on public.econ_returns (economy_id, user_id);
-- un gasto solo se puede devolver una vez
create unique index if not exists econ_returns_tx on public.econ_returns (tx_id, user_id) where tx_id is not null;

-- 2026-12-02: devoluciones con fecha límite para devolverla y dónde devolverla (tienda, punto de recogida, enlace…).
alter table public.econ_returns add column if not exists deadline date check (deadline between '2000-01-01' and '2100-12-31');
alter table public.econ_returns add column if not exists place text not null default '' check (char_length(place) <= 200);
create index if not exists econ_returns_deadline on public.econ_returns (user_id, deadline) where status = 'pending';

-- 2026-12-02 (v2.0.0): Patrimonio con trazabilidad.
-- Cada cambio de saldo tiene un porqué: dinero tuyo que mueves entre cuentas (no es gasto ni beneficio)
-- o rendimiento (dividendos, intereses, comisiones). Con eso se calcula lo aportado y el beneficio real.
--   transfer: traspaso de from_position_id a to_position_id (si uno es null, el dinero viene de / va a fuera de Patrimonio)
--   yield:    rendimiento que genera from_position_id; llega a to_position_id (null = se queda en la misma). Negativo = comisión o pérdida.
--   opening:  dinero que habías metido en to_position_id hasta `date` (incluido). Si no existe, se toma el primer saldo apuntado.
-- No cambia ni borra nada de lo que ya había (saldos e historial siguen igual).
alter table public.econ_entities add column if not exists color text check (color ~ '^#[0-9a-f]{6}$');

create table if not exists public.econ_wealth_moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null check (kind in ('transfer', 'yield', 'opening')),
  date date not null default current_date check (date between '2000-01-01' and '2100-12-31'),
  from_position_id uuid,
  to_position_id uuid,
  amount numeric(14,2) not null check (amount between -1e12 and 1e12),
  tx_id uuid,
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  check (from_position_id is null or to_position_id is null or from_position_id <> to_position_id),
  check (
    (kind = 'transfer' and amount > 0)
    or (kind = 'yield' and amount <> 0)
    or (kind = 'opening' and amount >= 0 and from_position_id is null)
  ),
  -- si borras una cuenta, el movimiento se queda (como "de fuera") para no perder lo aportado en la otra
  foreign key (from_position_id, user_id) references public.econ_positions (id, user_id) on delete set null (from_position_id),
  foreign key (to_position_id, user_id) references public.econ_positions (id, user_id) on delete set null (to_position_id),
  foreign key (tx_id, user_id) references public.econ_transactions (id, user_id) on delete set null (tx_id)
);

do $$
begin
  execute 'alter table public.econ_wealth_moves enable row level security';
  execute 'revoke all on public.econ_wealth_moves from anon';
  execute 'grant select, insert, update, delete on public.econ_wealth_moves to authenticated';
  execute 'drop policy if exists own_rows on public.econ_wealth_moves';
  execute 'create policy own_rows on public.econ_wealth_moves for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))';
  execute 'drop policy if exists mfa_if_enabled on public.econ_wealth_moves';
  execute 'create policy mfa_if_enabled on public.econ_wealth_moves as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())';
end $$;

create index if not exists econ_wealth_moves_user on public.econ_wealth_moves (user_id, date);
create index if not exists econ_wealth_moves_from on public.econ_wealth_moves (from_position_id, user_id);
create index if not exists econ_wealth_moves_to on public.econ_wealth_moves (to_position_id, user_id);
create index if not exists econ_wealth_moves_tx on public.econ_wealth_moves (tx_id, user_id);
-- como mucho un "lo que tenías al empezar" por cuenta
create unique index if not exists econ_wealth_moves_opening on public.econ_wealth_moves (to_position_id, user_id) where kind = 'opening';
