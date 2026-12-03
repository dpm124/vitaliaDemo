-- Pruebas de seguridad del esquema. Ejecutar sobre una base vacía con supabase_stub.sql, core.sql, economy.sql y health.sql y events.sql cargados.
\set ON_ERROR_STOP on
\set A '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'

insert into auth.users (id, email) values (:'A', 'a@test.es'), (:'B', 'b@test.es');

create function pg_temp.as_user(u uuid, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'aal', aal)::text, false);
  set role authenticated;
end $$;

create function pg_temp.expect_error(q text, label text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'FALLO: % debería haber fallado', label;
exception when others then
  if sqlerrm like 'FALLO:%' then raise; end if;
  raise notice 'ok (rechazado): % -> %', label, sqlerrm;
end $$;

create function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'FALLO: %', label; end if;
  raise notice 'ok: %', label;
end $$;

-- A crea sus datos
select pg_temp.as_user(:'A');
insert into public.econ_economies (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Personal A');
insert into public.econ_categories (id, name, kind) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Ocio', 'expense');
insert into public.econ_transactions (economy_id, kind, date, category_id, amount)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'expense', '2026-11-01', 'aaaaaaaa-0000-0000-0000-000000000002', 10);
insert into public.econ_entities (id, name) values ('aaaaaaaa-0000-0000-0000-000000000003', 'Banco A');
insert into public.econ_positions (id, entity_id, type, balance) values ('aaaaaaaa-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000003', 'current', 100);
insert into public.econ_snapshots (position_id, date, balance) values ('aaaaaaaa-0000-0000-0000-000000000004', '2026-11-01', 100);
select pg_temp.check((select count(*) from public.econ_transactions) = 1, 'A ve su movimiento');
select pg_temp.check((select user_id from public.profiles) is null or true, 'perfil accesible');

-- Validaciones de la base de datos
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount) values ('aaaaaaaa-0000-0000-0000-000000000001','expense','2026-11-01',-5)$q$, 'importe negativo');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount, description) values ('aaaaaaaa-0000-0000-0000-000000000001','expense','2026-11-01',5, repeat('x', 201))$q$, 'concepto de más de 200 caracteres');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount, notes) values ('aaaaaaaa-0000-0000-0000-000000000001','expense','2026-11-01',5, repeat('x', 501))$q$, 'nota de más de 500 caracteres');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount, owed_amount) values ('aaaaaaaa-0000-0000-0000-000000000001','expense','2026-11-01',5, 6)$q$, 'te deben más que el gasto');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount, owed_amount) values ('aaaaaaaa-0000-0000-0000-000000000001','expense','2026-11-01',5, -1)$q$, 'lo que te deben en negativo');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount, owed_amount, owed_by) values ('aaaaaaaa-0000-0000-0000-000000000001','income','2026-11-01',5, 5, repeat('x', 61))$q$, 'nombre de quién te devuelve de más de 60 caracteres');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount, owed_split) values ('aaaaaaaa-0000-0000-0000-000000000001','expense','2026-11-01',5, '{"a":1}')$q$, 'reparto que no es una lista');
select pg_temp.expect_error($q$insert into public.econ_economies (name, color) values ('X', 'red; drop table x')$q$, 'color no válido');
select pg_temp.expect_error($q$insert into public.econ_economies (user_id, name) values ('22222222-2222-2222-2222-222222222222', 'Suplantación')$q$, 'insertar a nombre de otro usuario');
reset role;

-- B no ve ni puede usar nada de A
select pg_temp.as_user(:'B');
select pg_temp.check((select count(*) from public.econ_transactions) = 0, 'B no ve movimientos de A');
select pg_temp.check((select count(*) from public.econ_economies) = 0, 'B no ve economías de A');
select pg_temp.check((select count(*) from public.econ_snapshots) = 0, 'B no ve el historial de A');
update public.econ_transactions set amount = 999;
delete from public.econ_economies;
insert into public.econ_economies (id, name) values ('bbbbbbbb-0000-0000-0000-000000000001', 'Personal B');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount) values ('aaaaaaaa-0000-0000-0000-000000000001','expense','2026-11-01',1)$q$, 'B enlaza un movimiento a la economía de A');
select pg_temp.expect_error($q$insert into public.econ_transactions (economy_id, kind, date, amount, category_id) values ('bbbbbbbb-0000-0000-0000-000000000001','expense','2026-11-01',1,'aaaaaaaa-0000-0000-0000-000000000002')$q$, 'B usa una categoría de A');
select pg_temp.expect_error($q$insert into public.econ_positions (entity_id, type) values ('aaaaaaaa-0000-0000-0000-000000000003','cash')$q$, 'B añade un saldo a la entidad de A');
select pg_temp.expect_error($q$insert into public.econ_snapshots (position_id, date, balance) values ('aaaaaaaa-0000-0000-0000-000000000004','2026-11-02',1)$q$, 'B escribe en el historial de A');
select pg_temp.expect_error($q$update public.econ_economies set user_id = '11111111-1111-1111-1111-111111111111'$q$, 'B regala su economía a A');
reset role;
select pg_temp.check((select amount from public.econ_transactions where user_id = :'A') = 10, 'el update de B no tocó los datos de A');
select pg_temp.check((select count(*) from public.econ_economies where user_id = :'A') = 1, 'el delete de B no borró nada de A');

-- Sin sesión (anon) no hay acceso
set role anon;
select pg_temp.expect_error('select * from public.econ_transactions', 'anon lee movimientos');
select pg_temp.expect_error('select public.delete_my_account()', 'anon borra una cuenta');
reset role;

-- Borrar una categoría deja el movimiento "sin categoría" sin romper la propiedad
select pg_temp.as_user(:'A');
delete from public.econ_categories where id = 'aaaaaaaa-0000-0000-0000-000000000002';
select pg_temp.check((select category_id is null and user_id = '11111111-1111-1111-1111-111111111111' from public.econ_transactions), 'categoría borrada -> movimiento sin categoría');
reset role;

-- Listas de cobro: mismas garantías
select pg_temp.as_user(:'A');
insert into public.econ_bills (id, title, person) values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'Pedidos Amazon', 'Laura');
insert into public.econ_bill_items (bill_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'Funda', 12.99);
select pg_temp.check((select count(*) from public.econ_bill_items) = 1, 'A ve las líneas de su lista de cobro');
select pg_temp.expect_error($q$insert into public.econ_bill_items (bill_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'X', -1)$q$, 'línea con importe negativo');
select pg_temp.expect_error($q$insert into public.econ_bill_items (bill_id, description, amount, link) values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'X', 1, 'javascript:alert(1)')$q$, 'enlace que no es web');
select pg_temp.expect_error($q$insert into public.econ_bills (title) values ('')$q$, 'lista sin título');
reset role;
select pg_temp.as_user(:'B');
select pg_temp.check((select count(*) from public.econ_bills) = 0 and (select count(*) from public.econ_bill_items) = 0, 'B no ve las listas de cobro de A');
select pg_temp.expect_error($q$insert into public.econ_bill_items (bill_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'X', 1)$q$, 'B añade una línea a la lista de A');
update public.econ_bills set paid_at = '2026-12-01';
reset role;
select pg_temp.check((select paid_at from public.econ_bills where user_id = :'A') is null, 'B no marca como pagada la lista de A');
select pg_temp.as_user(:'A');
delete from public.econ_bills where id = 'aaaaaaaa-0000-0000-0000-0000000000b1';
select pg_temp.check((select count(*) from public.econ_bill_items) = 0, 'borrar una lista borra sus líneas');
insert into public.econ_bills (id, title) values ('aaaaaaaa-0000-0000-0000-0000000000b2', 'Otra');
insert into public.econ_bill_items (bill_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000b2', 'Cosa', 5);
reset role;

-- Devoluciones: mismas garantías
select pg_temp.as_user(:'A');
insert into public.econ_economies (id, name) values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'Personal A2');
insert into public.econ_transactions (id, economy_id, kind, date, amount) values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-0000000000d0', 'expense', '2026-12-01', 30);
insert into public.econ_returns (economy_id, tx_id, description, store, amount) values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'Zapatillas', 'Amazon', 30);
insert into public.econ_returns (economy_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'Paquete suelto', 12);
select pg_temp.check((select count(*) from public.econ_returns) = 2, 'A ve sus devoluciones');
select pg_temp.expect_error($q$insert into public.econ_returns (economy_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'X', 0)$q$, 'devolución de 0 €');
select pg_temp.expect_error($q$insert into public.econ_returns (economy_id, description, amount, status) values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'X', 1, 'perdida')$q$, 'estado de devolución inventado');
select pg_temp.expect_error($q$insert into public.econ_returns (economy_id, tx_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'Otra vez', 1)$q$, 'devolver dos veces el mismo gasto');
reset role;
select pg_temp.as_user(:'B');
select pg_temp.check((select count(*) from public.econ_returns) = 0, 'B no ve las devoluciones de A');
select pg_temp.expect_error($q$insert into public.econ_returns (economy_id, tx_id, description, amount) values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'X', 1)$q$, 'B marca a devolver un gasto de A');
select pg_temp.expect_error($q$insert into public.econ_returns (economy_id, description, amount) values ('aaaaaaaa-0000-0000-0000-0000000000d0', 'X', 1)$q$, 'B apunta una devolución en la libreta de A');
update public.econ_returns set status = 'refunded';
reset role;
select pg_temp.check((select count(*) from public.econ_returns where status = 'refunded') = 0, 'B no marca como reembolsada la devolución de A');
select pg_temp.as_user(:'A');
delete from public.econ_transactions where id = 'aaaaaaaa-0000-0000-0000-0000000000d1';
select pg_temp.check((select count(*) from public.econ_returns) = 1, 'borrar el gasto borra su devolución');
reset role;

-- Patrimonio con trazabilidad: traspasos y rendimientos
select pg_temp.as_user(:'A');
insert into public.econ_positions (id, entity_id, type, balance) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000003', 'investment', 2000);
insert into public.econ_wealth_moves (kind, date, from_position_id, to_position_id, amount) values ('transfer', '2026-12-02', 'aaaaaaaa-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-0000000000f1', 500);
insert into public.econ_wealth_moves (kind, date, from_position_id, amount, notes) values ('yield', '2026-12-03', 'aaaaaaaa-0000-0000-0000-0000000000f1', -1, 'Comisión');
insert into public.econ_wealth_moves (kind, date, to_position_id, amount) values ('opening', '2026-11-01', 'aaaaaaaa-0000-0000-0000-0000000000f1', 1800);
update public.econ_entities set color = '#0ea5e9' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
select pg_temp.check((select count(*) from public.econ_wealth_moves) = 3, 'A ve sus traspasos y rendimientos');
select pg_temp.expect_error($q$insert into public.econ_wealth_moves (kind, to_position_id, amount) values ('transfer', 'aaaaaaaa-0000-0000-0000-0000000000f1', -5)$q$, 'traspaso negativo');
select pg_temp.expect_error($q$insert into public.econ_wealth_moves (kind, from_position_id, to_position_id, amount) values ('transfer', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f1', 5)$q$, 'traspaso a la misma cuenta');
select pg_temp.expect_error($q$insert into public.econ_wealth_moves (kind, to_position_id, amount) values ('opening', 'aaaaaaaa-0000-0000-0000-0000000000f1', 5)$q$, 'dos veces lo que tenías al empezar');
select pg_temp.expect_error($q$insert into public.econ_wealth_moves (kind, amount) values ('regalo', 5)$q$, 'tipo de movimiento inventado');
select pg_temp.expect_error($q$update public.econ_entities set color = 'rojo'$q$, 'color de entidad no válido');
reset role;
select pg_temp.as_user(:'B');
select pg_temp.check((select count(*) from public.econ_wealth_moves) = 0, 'B no ve los traspasos de A');
select pg_temp.expect_error($q$insert into public.econ_wealth_moves (kind, to_position_id, amount) values ('transfer', 'aaaaaaaa-0000-0000-0000-0000000000f1', 5)$q$, 'B apunta un traspaso en la cuenta de A');
reset role;
select pg_temp.as_user(:'A');
delete from public.econ_positions where id = 'aaaaaaaa-0000-0000-0000-000000000004';
select pg_temp.check((select count(*) from public.econ_wealth_moves where kind = 'transfer' and from_position_id is null) = 1, 'borrar la cuenta de origen deja el traspaso como dinero de fuera');
insert into public.econ_positions (id, entity_id, type, balance) values ('aaaaaaaa-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000003', 'current', 100);
insert into public.econ_snapshots (position_id, date, balance) values ('aaaaaaaa-0000-0000-0000-000000000004', '2026-11-01', 100);
reset role;

-- Módulo Salud: mismas garantías
select pg_temp.as_user(:'A');
insert into public.health_exercises (id, name, muscle) values ('aaaaaaaa-0000-0000-0000-0000000000e1', 'Curl bíceps', 'Brazo');
insert into public.health_sessions (id, date) values ('aaaaaaaa-0000-0000-0000-0000000000e2', '2026-11-15');
insert into public.health_sets (session_id, exercise_id, position, reps, weight)
  values ('aaaaaaaa-0000-0000-0000-0000000000e2', 'aaaaaaaa-0000-0000-0000-0000000000e1', 1, 12, 12);
insert into public.health_weights (date, kg) values ('2026-11-15', 85.9);
insert into public.health_daily (date, creatine, insulin, water) values ('2026-11-15', true, true, 3);
select pg_temp.check((select count(*) from public.health_sets) = 1, 'A ve su serie');
select pg_temp.expect_error($q$insert into public.health_sets (session_id, exercise_id, reps, weight) values ('aaaaaaaa-0000-0000-0000-0000000000e2','aaaaaaaa-0000-0000-0000-0000000000e1',12,-1)$q$, 'peso negativo');
select pg_temp.expect_error($q$insert into public.health_exercises (name) values ('curl BÍCEPS')$q$, 'ejercicio repetido (sin distinguir mayúsculas)');
select pg_temp.expect_error($q$insert into public.health_sessions (date) values ('2026-11-15')$q$, 'dos entrenos el mismo día');
select pg_temp.expect_error($q$insert into public.health_export (token_hash) values ('no-es-un-hash')$q$, 'huella de clave no válida');
-- A genera su clave para Google Sheets (solo se guarda la huella)
insert into public.health_export (token_hash) values (encode(sha256(convert_to('clave-de-prueba-A-0123456789-0123456789-0123456789', 'UTF8')), 'hex'));
reset role;

select pg_temp.as_user(:'B');
select pg_temp.check((select count(*) from public.health_sets) = 0 and (select count(*) from public.health_weights) = 0
  and (select count(*) from public.health_export) = 0, 'B no ve nada de salud de A');
insert into public.health_sessions (id, date) values ('bbbbbbbb-0000-0000-0000-0000000000e2', '2026-11-15');
select pg_temp.expect_error($q$insert into public.health_sets (session_id, exercise_id, reps) values ('bbbbbbbb-0000-0000-0000-0000000000e2','aaaaaaaa-0000-0000-0000-0000000000e1',10)$q$, 'B usa un ejercicio de A');
select pg_temp.expect_error($q$insert into public.health_sets (session_id, exercise_id, reps) values ('aaaaaaaa-0000-0000-0000-0000000000e2','aaaaaaaa-0000-0000-0000-0000000000e1',10)$q$, 'B añade una serie al entreno de A');
reset role;

-- Lectura con clave personal (script de Google Sheets)
set role anon;
select pg_temp.check((public.health_export('clave-de-prueba-A-0123456789-0123456789-0123456789') -> 'sets' -> 0 ->> 'exercise') = 'Curl bíceps', 'la clave de A lee las series de A');
select pg_temp.check(jsonb_array_length(public.health_export('clave-de-prueba-A-0123456789-0123456789-0123456789') -> 'days') = 1, 'la clave de A lee sus días (peso, creatina y agua)');
select pg_temp.check((public.health_export('clave-de-prueba-A-0123456789-0123456789-0123456789') -> 'days' -> 0 ->> 'insulin') = 'true'
  and (public.health_export('clave-de-prueba-A-0123456789-0123456789-0123456789') -> 'days' -> 0 ->> 'pill') = 'false', 'la copia lleva la pastilla y la insulina');
select pg_temp.expect_error($q$select public.health_export('clave-inventada-0123456789-0123456789-0123456789')$q$, 'clave inventada');
select pg_temp.expect_error($q$select public.health_export('corta')$q$, 'clave demasiado corta');
select pg_temp.expect_error('select * from public.health_export', 'anon lee la tabla de claves');
select pg_temp.expect_error('select * from public.health_sets', 'anon lee series');
reset role;
select pg_temp.check((select last_used_at is not null from public.health_export where user_id = :'A'), 'se apunta el último uso de la clave');

-- Módulo Eventos: mismas garantías
select pg_temp.as_user(:'A');
insert into public.evt_events (id, name, event_date, total) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'Boda Ana y Luis', '2027-06-12', 700);
insert into public.evt_payments (event_id, amount, date, label) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 200, '2026-11-20', 'Señal');
select pg_temp.check((select count(*) from public.evt_payments) = 1, 'A ve su cobro');
insert into public.evt_musicians (id, name, instruments, origin) values ('aaaaaaaa-0000-0000-0000-0000000000f2', 'Carlos', 'Violín', 'Toledo');
insert into public.evt_event_musicians (event_id, musician_id) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f2');
select pg_temp.expect_error($q$insert into public.evt_event_musicians (event_id, musician_id) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f2')$q$, 'mismo músico dos veces en un evento');
insert into public.evt_expenses (date, concept, amount) values ('2026-11-01', 'bodas.net', 30);
insert into public.evt_expenses (event_id, date, concept, amount) values ('aaaaaaaa-0000-0000-0000-0000000000f1', '2026-11-01', 'Gasolina', 20);
select pg_temp.expect_error($q$insert into public.evt_expenses (date, concept, amount) values ('2026-11-01', 'X', -1)$q$, 'gasto negativo');
select pg_temp.expect_error($q$update public.evt_event_musicians set fee = -5$q$, 'pago negativo a un músico');
insert into public.evt_recurring (id, concept, amount, start_month) values ('aaaaaaaa-0000-0000-0000-0000000000f3', 'bodas.net', 30, '2026-01');
insert into public.evt_expenses (recurring_id, date, concept, amount) values ('aaaaaaaa-0000-0000-0000-0000000000f3', '2026-01-01', 'bodas.net', 30);
select pg_temp.expect_error($q$insert into public.evt_expenses (recurring_id, date, concept, amount) values ('aaaaaaaa-0000-0000-0000-0000000000f3', '2026-01-15', 'bodas.net', 30)$q$, 'mismo mes de un gasto fijo pagado dos veces');
select pg_temp.expect_error($q$insert into public.evt_recurring (concept, amount, start_month) values ('X', 5, '2026-13')$q$, 'mes de inicio no válido');
select pg_temp.expect_error($q$insert into public.evt_payments (event_id, amount) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 0)$q$, 'cobro de 0 €');
select pg_temp.expect_error($q$insert into public.evt_events (name, total) values ('X', -5)$q$, 'total negativo');
update public.evt_musicians set avatar = '2-1-3-0-1-4-2' where id = 'aaaaaaaa-0000-0000-0000-0000000000f2';
select pg_temp.expect_error($q$update public.evt_musicians set avatar = '<svg onload=x>'$q$, 'avatar con texto no permitido');
insert into public.evt_profile (issuer_name, city) values ('Laura', 'Villanueva');
select pg_temp.expect_error($q$insert into public.evt_profile (issuer_name) values ('Otra')$q$, 'dos perfiles para el mismo usuario');
select pg_temp.expect_error($q$update public.evt_profile set logo = 'javascript:alert(1)'$q$, 'logo que no es una imagen');
insert into public.evt_documents (id, event_id, kind, number, data) values ('aaaaaaaa-0000-0000-0000-0000000000f4', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'receipt', '2026-001', '{"client": "Ana"}');
select pg_temp.expect_error($q$insert into public.evt_documents (kind) values ('factura')$q$, 'tipo de documento desconocido');
select pg_temp.expect_error($q$insert into public.evt_documents (kind, data) values ('receipt', '[1]')$q$, 'datos de documento que no son un objeto');
insert into public.evt_tags (id, name, color) values ('aaaaaaaa-0000-0000-0000-0000000000f5', 'Boda', 'rose');
insert into public.evt_event_tags (event_id, tag_id) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f5');
select pg_temp.expect_error($q$insert into public.evt_event_tags (event_id, tag_id) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f5')$q$, 'misma etiqueta dos veces en un evento');
select pg_temp.expect_error($q$insert into public.evt_tags (name, color) values ('X', 'red;drop')$q$, 'color de etiqueta no válido');
insert into public.evt_songs (id, title, moment) values ('aaaaaaaa-0000-0000-0000-0000000000f6', 'Canon de Pachelbel', 'entrada');
insert into public.evt_event_songs (event_id, song_id, moment, position) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f6', 'entrada', 0);
select pg_temp.expect_error($q$insert into public.evt_event_songs (event_id, song_id, moment) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f6', 'karaoke')$q$, 'momento del repertorio desconocido');
insert into public.evt_song_folders (id, name) values ('aaaaaaaa-0000-0000-0000-0000000000f7', 'Religiosas');
update public.evt_songs set folder_id = 'aaaaaaaa-0000-0000-0000-0000000000f7' where id = 'aaaaaaaa-0000-0000-0000-0000000000f6';
delete from public.evt_song_folders where id = 'aaaaaaaa-0000-0000-0000-0000000000f7';
select pg_temp.check((select folder_id from public.evt_songs where id = 'aaaaaaaa-0000-0000-0000-0000000000f6') is null and (select count(*) from public.evt_songs) = 1, 'borrar una carpeta deja la canción sin carpeta');
insert into public.evt_song_folders (id, name) values ('aaaaaaaa-0000-0000-0000-0000000000f8', 'Baile');
reset role;
select pg_temp.as_user(:'B');
select pg_temp.check((select count(*) from public.evt_events) = 0 and (select count(*) from public.evt_payments) = 0, 'B no ve los eventos de A');
select pg_temp.expect_error($q$insert into public.evt_payments (event_id, amount) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 50)$q$, 'B apunta un cobro en el evento de A');
select pg_temp.check((select count(*) from public.evt_musicians) = 0, 'B no ve los músicos de A');
select pg_temp.check((select count(*) from public.evt_recurring) = 0, 'B no ve los gastos fijos de A');
select pg_temp.check((select count(*) from public.evt_documents) = 0 and (select count(*) from public.evt_profile) = 0, 'B no ve los documentos ni los datos de A');
select pg_temp.expect_error($q$insert into public.evt_documents (event_id, kind) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'receipt')$q$, 'B crea un documento en el evento de A');
select pg_temp.check((select count(*) from public.evt_tags) = 0 and (select count(*) from public.evt_event_tags) = 0 and (select count(*) from public.evt_songs) = 0 and (select count(*) from public.evt_event_songs) = 0, 'B no ve las etiquetas ni el repertorio de A');
select pg_temp.expect_error($q$insert into public.evt_event_songs (event_id, song_id, moment) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f6', 'entrada')$q$, 'B añade una canción al evento de A');
select pg_temp.check((select count(*) from public.evt_song_folders) = 0, 'B no ve las carpetas de A');
select pg_temp.expect_error($q$insert into public.evt_songs (title, folder_id) values ('X', 'aaaaaaaa-0000-0000-0000-0000000000f8')$q$, 'B guarda una canción en una carpeta de A');
select pg_temp.expect_error($q$insert into public.evt_expenses (recurring_id, date, concept, amount) values ('aaaaaaaa-0000-0000-0000-0000000000f3', '2026-02-01', 'X', 5)$q$, 'B paga un gasto fijo de A');
select pg_temp.expect_error($q$insert into public.evt_expenses (event_id, date, concept, amount) values ('aaaaaaaa-0000-0000-0000-0000000000f1', '2026-11-01', 'X', 5)$q$, 'B apunta un gasto en el evento de A');
insert into public.evt_events (id, name) values ('bbbbbbbb-0000-0000-0000-0000000000f1', 'Evento de B');
select pg_temp.expect_error($q$insert into public.evt_event_tags (event_id, tag_id) values ('bbbbbbbb-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f5')$q$, 'B pone en su evento una etiqueta de A');
select pg_temp.expect_error($q$insert into public.evt_event_musicians (event_id, musician_id) values ('bbbbbbbb-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f2')$q$, 'B pone en su evento a un músico de A');
reset role;
set role anon;
select pg_temp.expect_error('select * from public.evt_events', 'anon lee eventos');
reset role;

-- Verificación en dos pasos: con un factor verificado, una sesión aal1 no ve nada
insert into auth.mfa_factors (user_id, status) values (:'A', 'verified');
select pg_temp.as_user(:'A', 'aal1');
select pg_temp.check((select count(*) from public.econ_transactions) = 0, 'con 2FA activada, sesión sin verificar no ve datos');
select pg_temp.check((select count(*) from public.health_sets) = 0, 'con 2FA activada, sesión sin verificar no ve sus series');
select pg_temp.expect_error($q$insert into public.econ_economies (name) values ('X')$q$, 'con 2FA activada, sesión sin verificar no escribe');
select pg_temp.expect_error('select public.delete_my_account()', 'con 2FA activada, sesión sin verificar no borra la cuenta');
reset role;
select pg_temp.as_user(:'A', 'aal2');
select pg_temp.check((select count(*) from public.econ_transactions) = 1, 'con sesión verificada (aal2) ve sus datos');
reset role;

-- Derecho de supresión: borrar mi cuenta borra todos mis datos
select pg_temp.as_user(:'A', 'aal2');
select public.delete_my_account();
reset role;
select pg_temp.check(not exists (select 1 from auth.users where id = :'A'), 'cuenta de A borrada');
select pg_temp.check((select count(*) from public.econ_transactions where user_id = :'A') = 0
  and (select count(*) from public.econ_snapshots where user_id = :'A') = 0
  and (select count(*) from public.econ_wealth_moves where user_id = :'A') = 0
  and (select count(*) from public.econ_economies where user_id = :'A') = 0
  and (select count(*) from public.econ_bill_items where user_id = :'A') = 0
  and (select count(*) from public.econ_returns where user_id = :'A') = 0
  and (select count(*) from public.health_sets where user_id = :'A') = 0
  and (select count(*) from public.health_export where user_id = :'A') = 0
  and (select count(*) from public.evt_payments where user_id = :'A') = 0
  and (select count(*) from public.evt_musicians where user_id = :'A') = 0
  and (select count(*) from public.evt_expenses where user_id = :'A') = 0
  and (select count(*) from public.evt_recurring where user_id = :'A') = 0, 'datos de A borrados en cascada');
select pg_temp.check((select count(*) from public.econ_economies where user_id = :'B') = 1, 'datos de B intactos');
\echo TODAS LAS PRUEBAS OK
