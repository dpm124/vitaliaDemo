-- Vitalia · módulo Eventos (tablas evt_*). Ejecutar después de core.sql.
-- El dinero del negocio de eventos va aparte de Economía: estas tablas no se mezclan con econ_*.
-- Misma seguridad que los otros módulos:
--  * Row Level Security: cada usuario solo ve y modifica sus filas.
--  * Clave foránea compuesta (id, user_id): no se puede apuntar un cobro en el evento de otro usuario.
--  * Límites de tamaño y de valores en la propia base de datos.
--  * Con la verificación en dos pasos activada, los datos solo se leen con sesión verificada (aal2).

create extension if not exists "pgcrypto";

-- Un evento (una boda, unos novios, un cliente) con el total acordado
create table if not exists public.evt_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  event_date date check (event_date between '2000-01-01' and '2100-12-31'),
  total numeric(12,2) not null default 0 check (total >= 0 and total <= 10000000),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
-- Datos del evento: lugar, teléfono de contacto y otros requisitos
alter table public.evt_events add column if not exists place text not null default '' check (char_length(place) <= 120);
alter table public.evt_events add column if not exists phone text not null default '' check (char_length(phone) <= 30);
alter table public.evt_events add column if not exists requirements text not null default '' check (char_length(requirements) <= 500);

-- Lo que ya te han pagado de cada evento (señal, resto…)
create table if not exists public.evt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  event_id uuid not null,
  amount numeric(12,2) not null check (amount > 0 and amount <= 10000000),
  date date check (date between '2000-01-01' and '2100-12-31'),
  label text not null default '' check (char_length(label) <= 30),
  created_at timestamptz not null default now(),
  foreign key (event_id, user_id) references public.evt_events (id, user_id) on delete cascade
);
-- received = false: pago previsto (aún no cobrado), para saber cuándo entrará el dinero
alter table public.evt_payments add column if not exists received boolean not null default true;

-- Músicos con los que trabajas
create table if not exists public.evt_musicians (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  instruments text not null default '' check (char_length(instruments) <= 120),
  origin text not null default '' check (char_length(origin) <= 80),
  phone text not null default '' check (char_length(phone) <= 30),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Qué músicos van a cada evento
create table if not exists public.evt_event_musicians (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  event_id uuid not null,
  musician_id uuid not null,
  created_at timestamptz not null default now(),
  unique (event_id, musician_id),
  foreign key (event_id, user_id) references public.evt_events (id, user_id) on delete cascade,
  foreign key (musician_id, user_id) references public.evt_musicians (id, user_id) on delete cascade
);
-- Lo que le pagas a ese músico por el evento y si ya se lo has pagado
alter table public.evt_event_musicians add column if not exists fee numeric(12,2) not null default 0 check (fee >= 0 and fee <= 10000000);
alter table public.evt_event_musicians add column if not exists paid_out boolean not null default false;

-- Gastos del negocio: de un evento (event_id) o generales (event_id vacío, p. ej. la suscripción a bodas.net)
create table if not exists public.evt_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  event_id uuid,
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  concept text not null check (char_length(concept) between 1 and 80),
  amount numeric(12,2) not null check (amount > 0 and amount <= 10000000),
  created_at timestamptz not null default now(),
  foreign key (event_id, user_id) references public.evt_events (id, user_id) on delete cascade
);

-- Paso a Economía: id del movimiento creado en econ_transactions y el importe enviado (para no duplicarlo y saber si hay que actualizarlo)
-- Notas libres de cada músico
alter table public.evt_musicians add column if not exists note text not null default '' check (char_length(note) <= 500);

-- Gastos fijos que se repiten cada mes (p. ej. la suscripción a bodas.net) durante `months` meses desde start_month.
-- Cada mes pagado es un gasto en evt_expenses con recurring_id: tacharlo crea el gasto, destacharlo lo borra.
create table if not exists public.evt_recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  concept text not null check (char_length(concept) between 1 and 80),
  amount numeric(12,2) not null check (amount > 0 and amount <= 10000000),
  start_month text not null check (start_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  months int not null default 12 check (months between 1 and 120),
  day int not null default 1 check (day between 1 and 28),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
alter table public.evt_expenses add column if not exists recurring_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'evt_expenses_recurring_fk') then
    alter table public.evt_expenses add constraint evt_expenses_recurring_fk foreign key (recurring_id, user_id) references public.evt_recurring (id, user_id) on delete set null (recurring_id);
  end if;
end $$;
create unique index if not exists evt_expenses_recurring_month on public.evt_expenses (recurring_id, (extract(year from date) * 100 + extract(month from date))) where recurring_id is not null;

alter table public.evt_events add column if not exists econ_tx_id uuid;
alter table public.evt_events add column if not exists econ_amount numeric(12,2);
alter table public.evt_expenses add column if not exists econ_tx_id uuid;

do $$
declare t text;
begin
  foreach t in array array['evt_events','evt_payments','evt_musicians','evt_event_musicians','evt_expenses','evt_recurring'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists mfa_if_enabled on public.%I', t);
    execute format('create policy mfa_if_enabled on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;

-- Índices para RLS (filtra por user_id) y para la clave foránea
create index if not exists evt_events_user_date on public.evt_events (user_id, event_date);
create index if not exists evt_payments_event on public.evt_payments (event_id, user_id);
create index if not exists evt_payments_user on public.evt_payments (user_id);
create index if not exists evt_musicians_user on public.evt_musicians (user_id);
create index if not exists evt_event_musicians_event on public.evt_event_musicians (event_id, user_id);
create index if not exists evt_event_musicians_musician on public.evt_event_musicians (musician_id, user_id);
create index if not exists evt_event_musicians_user on public.evt_event_musicians (user_id);
create index if not exists evt_expenses_user_date on public.evt_expenses (user_id, date);
create index if not exists evt_expenses_event on public.evt_expenses (event_id, user_id);
create index if not exists evt_recurring_user on public.evt_recurring (user_id);
create index if not exists evt_expenses_recurring on public.evt_expenses (recurring_id, user_id);

-- Avatar de cada músico: un texto corto con el número de cada opción ("2-1-3-0-1-4-2"). Vacío = el que sale de su nombre.
alter table public.evt_musicians add column if not exists avatar text not null default '' check (char_length(avatar) <= 40 and avatar ~ '^(\d{1,2}(-\d{1,2}){0,9})?$');

-- Documentos para los clientes (justificante de pago y petición de señal).
-- evt_profile: los datos fijos de quien firma (uno por usuario). logo y firma van como imagen pequeña (data URL).
create table if not exists public.evt_profile (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade default auth.uid(),
  issuer_name text not null default '' check (char_length(issuer_name) <= 120),
  issuer_id text not null default '' check (char_length(issuer_id) <= 30),
  city text not null default '' check (char_length(city) <= 80),
  pay_info text not null default '' check (char_length(pay_info) <= 300),
  logo text not null default '' check (char_length(logo) <= 400000 and (logo = '' or logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')),
  signature text not null default '' check (char_length(signature) <= 400000 and (signature = '' or signature ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')),
  created_at timestamptz not null default now()
);
-- evt_documents: cada documento guarda sus campos en data (todo editable). event_id es opcional.
create table if not exists public.evt_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  event_id uuid,
  kind text not null check (kind in ('receipt', 'deposit')),
  number text not null default '' check (char_length(number) <= 20),
  title text not null default '' check (char_length(title) <= 120),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'evt_documents_event_fk') then
    alter table public.evt_documents add constraint evt_documents_event_fk foreign key (event_id, user_id) references public.evt_events (id, user_id) on delete set null (event_id);
  end if;
end $$;
do $$
declare t text;
begin
  foreach t in array array['evt_profile','evt_documents'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists mfa_if_enabled on public.%I', t);
    execute format('create policy mfa_if_enabled on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;
create index if not exists evt_documents_user on public.evt_documents (user_id, updated_at);
create index if not exists evt_documents_event on public.evt_documents (event_id, user_id);

-- Etiquetas para distinguir los eventos (boda, ceremonia civil, cóctel…), cada una con su color
create table if not exists public.evt_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 30),
  color text not null default 'rose' check (color ~ '^[a-z]{3,10}$'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table if not exists public.evt_event_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  event_id uuid not null,
  tag_id uuid not null,
  created_at timestamptz not null default now(),
  unique (event_id, tag_id),
  foreign key (event_id, user_id) references public.evt_events (id, user_id) on delete cascade,
  foreign key (tag_id, user_id) references public.evt_tags (id, user_id) on delete cascade
);
-- Repertorio: tus canciones y las que suenan en cada momento de cada evento
create table if not exists public.evt_songs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 120),
  author text not null default '' check (char_length(author) <= 120),
  moment text not null default '' check (moment in ('', 'entrada', 'ceremonia', 'salida', 'coctel', 'banquete', 'baile', 'otro')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table if not exists public.evt_event_songs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  event_id uuid not null,
  song_id uuid not null,
  moment text not null check (moment in ('entrada', 'ceremonia', 'salida', 'coctel', 'banquete', 'baile', 'otro')),
  position integer not null default 0 check (position between 0 and 10000),
  created_at timestamptz not null default now(),
  foreign key (event_id, user_id) references public.evt_events (id, user_id) on delete cascade,
  foreign key (song_id, user_id) references public.evt_songs (id, user_id) on delete cascade
);
do $$
declare t text;
begin
  foreach t in array array['evt_tags','evt_event_tags','evt_songs','evt_event_songs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists mfa_if_enabled on public.%I', t);
    execute format('create policy mfa_if_enabled on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;
create index if not exists evt_tags_user on public.evt_tags (user_id);
create index if not exists evt_event_tags_user on public.evt_event_tags (user_id, event_id);
create index if not exists evt_event_tags_tag on public.evt_event_tags (tag_id, user_id);
create index if not exists evt_songs_user on public.evt_songs (user_id);
create index if not exists evt_event_songs_user on public.evt_event_songs (user_id, event_id);
create index if not exists evt_event_songs_song on public.evt_event_songs (song_id, user_id);
-- Índices que cubren las claves foráneas (event_id, user_id) que pide el asesor de rendimiento
create index if not exists evt_event_songs_event on public.evt_event_songs (event_id, user_id);
create index if not exists evt_event_tags_event on public.evt_event_tags (event_id, user_id);

-- Carpetas para organizar las canciones (religiosas, de baile…). Cada canción puede ir en una carpeta.
create table if not exists public.evt_song_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  color text not null default 'violet' check (color ~ '^[a-z]{3,10}$'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
do $$
begin
  execute 'alter table public.evt_song_folders enable row level security';
  execute 'revoke all on public.evt_song_folders from anon';
  execute 'grant select, insert, update, delete on public.evt_song_folders to authenticated';
  execute 'drop policy if exists own_rows on public.evt_song_folders';
  execute 'create policy own_rows on public.evt_song_folders for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))';
  execute 'drop policy if exists mfa_if_enabled on public.evt_song_folders';
  execute 'create policy mfa_if_enabled on public.evt_song_folders as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())';
end $$;
create index if not exists evt_song_folders_user on public.evt_song_folders (user_id);
alter table public.evt_songs add column if not exists folder_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'evt_songs_folder_fk') then
    alter table public.evt_songs add constraint evt_songs_folder_fk foreign key (folder_id, user_id) references public.evt_song_folders (id, user_id) on delete set null (folder_id);
  end if;
end $$;
create index if not exists evt_songs_folder on public.evt_songs (folder_id, user_id);
