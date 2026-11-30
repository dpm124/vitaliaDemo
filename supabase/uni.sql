-- ECONOM · módulo Uni (tablas uni_*). Ejecutar después de core.sql.
-- Misma seguridad que los otros módulos:
--  * Row Level Security en todas las tablas: cada usuario solo ve y modifica sus filas.
--  * Claves foráneas compuestas (id, user_id): no se puede enlazar una clase, entrega o nota con la asignatura de otro usuario.
--  * Límites de tamaño y de valores en la propia base de datos.
--  * Si el usuario activa la verificación en dos pasos, sus datos solo se pueden leer con sesión verificada (aal2).

create extension if not exists "pgcrypto";

-- Ajustes por usuario: nota para aprobar (sobre 10)
create table if not exists public.uni_settings (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  pass_mark numeric(4,2) not null default 5 check (pass_mark between 0 and 10),
  updated_at timestamptz not null default now()
);

-- Asignaturas del curso
create table if not exists public.uni_subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  color text not null default '#4f46e5' check (color ~ '^#[0-9a-fA-F]{6}$'),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index if not exists uni_subjects_user_name on public.uni_subjects (user_id, lower(name));

-- Horario semanal fijo. weekday: 1 = lunes … 7 = domingo
create table if not exists public.uni_classes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  subject_id uuid not null,
  weekday int not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  kind text not null default 'teoria' check (kind in ('teoria','lab')),
  room text not null default '' check (char_length(room) <= 40),
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  foreign key (subject_id, user_id) references public.uni_subjects (id, user_id) on delete cascade
);

-- Entregas y exámenes (lo que tiene fecha límite)
-- kind: entrega o examen · category: etiqueta libre (Lab, Teoría, Trabajo, Presentación, Parcial…)
create table if not exists public.uni_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  subject_id uuid,
  due_date date not null check (due_date between '2000-01-01' and '2100-12-31'),
  kind text not null default 'entrega' check (kind in ('entrega','examen')),
  category text not null default '' check (char_length(category) <= 30),
  title text not null check (char_length(title) between 1 and 120),
  done boolean not null default false,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.uni_subjects (id, user_id) on delete cascade
);

-- Ponderaciones: partes de la evaluación de cada asignatura (peso en % y nota sobre 10, vacía hasta tenerla)
create table if not exists public.uni_grade_parts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  subject_id uuid not null,
  name text not null check (char_length(name) between 1 and 40),
  weight numeric(5,2) not null check (weight > 0 and weight <= 100),
  grade numeric(4,2) check (grade between 0 and 10),
  position int not null default 1 check (position between 1 and 100),
  created_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.uni_subjects (id, user_id) on delete cascade
);

-- Plan de estudio: qué estudiar cada día
create table if not exists public.uni_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  subject_id uuid,
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  text text not null check (char_length(text) between 1 and 120),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.uni_subjects (id, user_id) on delete cascade
);

do $$
declare t text;
begin
  foreach t in array array['uni_settings','uni_subjects','uni_classes','uni_tasks','uni_grade_parts','uni_plan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists mfa_if_enabled on public.%I', t);
    execute format('create policy mfa_if_enabled on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;

-- Índices para RLS (filtra por user_id) y para las claves foráneas
create index if not exists uni_classes_subject on public.uni_classes (subject_id, user_id);
create index if not exists uni_classes_user on public.uni_classes (user_id);
create index if not exists uni_tasks_user_date on public.uni_tasks (user_id, due_date);
create index if not exists uni_tasks_subject on public.uni_tasks (subject_id, user_id);
create index if not exists uni_grade_parts_subject on public.uni_grade_parts (subject_id, user_id);
create index if not exists uni_grade_parts_user on public.uni_grade_parts (user_id);
create index if not exists uni_plan_user_date on public.uni_plan (user_id, date);
create index if not exists uni_plan_subject on public.uni_plan (subject_id, user_id);
