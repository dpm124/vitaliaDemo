-- ECONOM · núcleo común (usuarios). Ejecutar primero en Supabase > SQL Editor.
-- Cada módulo (economía, y en el futuro gym, agenda...) tiene su propio archivo SQL con tablas con prefijo propio.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  display_name text not null default '' check (char_length(display_name) <= 80),
  modules text[] not null default array['economy'],  -- módulos activados para este usuario
  updated_at timestamptz not null default now()
);

-- Esquema privado: funciones que solo usan las políticas RLS y que la API (PostgREST) no expone.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ¿La sesión cumple la verificación en dos pasos?
-- Si el usuario tiene algún factor verificado (app de autenticación), exige sesión aal2; si no, basta aal1.
create or replace function private.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.status = 'verified'
      );
$$;
revoke all on function private.mfa_ok() from public, anon;
grant execute on function private.mfa_ok() to authenticated;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;
drop policy if exists own_rows on public.profiles;
create policy own_rows on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists mfa_if_enabled on public.profiles;
create policy mfa_if_enabled on public.profiles as restrictive for all to authenticated
  using (private.mfa_ok()) with check (private.mfa_ok());

-- Crea el perfil automáticamente al registrarse
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), ''), 80))
  on conflict do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Derecho de supresión (RGPD): el usuario borra su cuenta y, en cascada, todos sus datos.
-- Exige sesión verificada en dos pasos si la tiene activada.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if not private.mfa_ok() then
    raise exception 'Verificación en dos pasos requerida' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
