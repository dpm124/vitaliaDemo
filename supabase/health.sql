-- ECONOM · módulo Salud (tablas health_*). Ejecutar después de core.sql.
-- Misma seguridad que el módulo de economía:
--  * Row Level Security en todas las tablas: cada usuario solo ve y modifica sus filas.
--  * Claves foráneas compuestas (id, user_id): no se puede enlazar una serie con el entreno o el ejercicio de otro usuario.
--  * Límites de tamaño y de valores en la propia base de datos.
--  * Si el usuario activa la verificación en dos pasos, sus datos solo se pueden leer con sesión verificada (aal2).
-- Además, health_export() deja leer (solo leer) los datos de salud de un usuario con una clave personal que él genera,
-- para copiarlos a su Google Sheets (ver docs/salud-google-sheets.md).

create extension if not exists "pgcrypto";

-- Ajustes por usuario (agua)
create table if not exists public.health_settings (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  water_glass_ml int not null default 600 check (water_glass_ml between 50 and 3000),
  water_goal int not null default 5 check (water_goal between 1 and 30),
  updated_at timestamptz not null default now()
);

-- Catálogo de ejercicios
-- mode: weight = con peso (más es mejor), assisted = máquina asistida (el peso es la ayuda: menos es mejor), reps = solo repeticiones
create table if not exists public.health_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  muscle text not null default '' check (char_length(muscle) <= 30),
  mode text not null default 'weight' check (mode in ('weight','assisted','reps')),
  -- cuánto suben o bajan los botones + / − del peso
  step numeric(5,2) not null default 2.5 check (step > 0 and step <= 50),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index if not exists health_exercises_user_name on public.health_exercises (user_id, lower(name));

-- Entrenos: uno por día
create table if not exists public.health_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, date)
);

-- Series de cada ejercicio en cada entreno
create table if not exists public.health_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  session_id uuid not null,
  exercise_id uuid not null,
  position int not null default 1 check (position between 1 and 100),
  reps int not null check (reps between 0 and 1000),
  -- kg levantados (o de asistencia si el ejercicio es "assisted"); null si el ejercicio es solo de repeticiones
  weight numeric(6,2) check (weight between 0 and 1000),
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.health_sessions (id, user_id) on delete cascade,
  foreign key (exercise_id, user_id) references public.health_exercises (id, user_id) on delete cascade
);

-- Peso corporal (de vez en cuando)
create table if not exists public.health_weights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  kg numeric(5,2) not null check (kg between 20 and 400),
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

-- Checks diarios: creatina, pastilla de la mañana, insulina lenta de la noche y vasos de agua
create table if not exists public.health_daily (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  creatine boolean not null default false,
  pill boolean not null default false,
  insulin boolean not null default false,
  water int not null default 0 check (water between 0 and 50),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);
-- Instalaciones creadas antes de añadir la pastilla y la insulina
alter table public.health_daily
  add column if not exists pill boolean not null default false,
  add column if not exists insulin boolean not null default false;

-- Clave personal para copiar los datos a Google Sheets. Solo se guarda su huella SHA-256, nunca la clave.
create table if not exists public.health_export (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  token_hash text check (token_hash ~ '^[0-9a-f]{64}$'),
  last_used_at timestamptz,
  updated_at timestamptz not null default now()
);
create unique index if not exists health_export_token on public.health_export (token_hash);

-- Nadie fuera de una sesión iniciada puede tocar estas tablas
do $$
declare t text;
begin
  foreach t in array array['health_settings','health_exercises','health_sessions','health_sets','health_weights','health_daily','health_export'] loop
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

-- Índices para RLS (filtra por user_id) y para las claves foráneas.
-- Ejercicios, entrenos, peso y checks diarios ya tienen uno que empieza por user_id (sus unique).
create index if not exists health_sets_user on public.health_sets (user_id);
create index if not exists health_sets_session on public.health_sets (session_id, user_id);
create index if not exists health_sets_exercise on public.health_sets (exercise_id, user_id);

-- Lectura con clave personal (la usa el script de Google Sheets). Solo lee; no se puede cambiar nada con la clave.
-- La clave tiene 256 bits aleatorios, así que no se puede adivinar; el usuario la revoca o cambia en Ajustes.
create or replace function public.health_export(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if p_token is null or char_length(p_token) not between 40 and 100 then
    raise exception 'Clave no válida' using errcode = '28000';
  end if;
  select e.user_id into uid from public.health_export e
  where e.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if uid is null then
    raise exception 'Clave no válida' using errcode = '28000';
  end if;
  update public.health_export set last_used_at = now() where user_id = uid;
  return jsonb_build_object(
    'generated_at', now(),
    'settings', (select jsonb_build_object('water_glass_ml', s.water_glass_ml, 'water_goal', s.water_goal)
                 from public.health_settings s where s.user_id = uid),
    'sets', coalesce((
      select jsonb_agg(jsonb_build_object(
               'date', ss.date, 'exercise', x.name, 'muscle', x.muscle, 'mode', x.mode,
               'set', st.position, 'reps', st.reps, 'weight', st.weight,
               'note', st.note, 'session_note', ss.note)
             order by ss.date, x.name, st.position)
      from public.health_sets st
      join public.health_sessions ss on ss.id = st.session_id and ss.user_id = uid
      join public.health_exercises x on x.id = st.exercise_id and x.user_id = uid
      where st.user_id = uid), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('date', d.date, 'weight', w.kg, 'weight_note', w.note,
                                          'creatine', dl.creatine, 'pill', dl.pill, 'insulin', dl.insulin,
                                          'water', dl.water) order by d.date)
      from (select date from public.health_daily where user_id = uid
            union select date from public.health_weights where user_id = uid) d
      left join public.health_daily dl on dl.user_id = uid and dl.date = d.date
      left join public.health_weights w on w.user_id = uid and w.date = d.date), '[]'::jsonb)
  );
end $$;
revoke all on function public.health_export(text) from public;
grant execute on function public.health_export(text) to anon, authenticated;
