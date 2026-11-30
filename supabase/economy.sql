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
