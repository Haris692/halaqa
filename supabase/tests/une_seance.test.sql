-- Une seule séance en cours par classe : démarrer une nouvelle séance termine celle restée
-- ouverte (onglet fermé sans « Terminer ») ; les autres classes ne sont pas touchées.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.signup(uid uuid, invite text) returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', uid::text || '@une.test',
          jsonb_build_object('invite', invite, 'display_name', left(uid::text, 8)), now(), now());
$$;
create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into public.staff_invitations (code, role) values ('UNEPRFAAAA', 'teacher'), ('UNEPRFBBBB', 'teacher');
select pg_temp.signup('a1000000-0000-0000-0000-00000000000a', 'UNEPRFAAAA');
select pg_temp.signup('b1000000-0000-0000-0000-00000000000b', 'UNEPRFBBBB');
insert into public.classes (id, teacher_id, name, invite_code) values
  ('c1000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-00000000000a', 'Une A', 'UNECLASSEA'),
  ('c1000000-0000-0000-0000-00000000000b', 'b1000000-0000-0000-0000-00000000000b', 'Une B', 'UNECLASSEB');
select pg_temp.signup('e1000000-0000-0000-0000-000000000001', 'UNECLASSEA');

-- classe B : une séance en cours, qui ne doit pas bouger
select pg_temp.act_as('b1000000-0000-0000-0000-00000000000b');
insert into public.live_sessions (id, class_id, title, created_by) values
  ('5e551000-0000-0000-0000-0000000000b1', 'c1000000-0000-0000-0000-00000000000b', 'B', auth.uid());
select public.start_session('5e551000-0000-0000-0000-0000000000b1');

-- classe A : séance 1 ouverte, l'élève y est, puis le prof en démarre une seconde
select pg_temp.act_as('a1000000-0000-0000-0000-00000000000a');
insert into public.live_sessions (id, class_id, title, created_by) values
  ('5e551000-0000-0000-0000-0000000000a1', 'c1000000-0000-0000-0000-00000000000a', 'A1', auth.uid()),
  ('5e551000-0000-0000-0000-0000000000a2', 'c1000000-0000-0000-0000-00000000000a', 'A2', auth.uid());
select public.start_session('5e551000-0000-0000-0000-0000000000a1');
select pg_temp.act_as('e1000000-0000-0000-0000-000000000001');
select public.join_session('5e551000-0000-0000-0000-0000000000a1');
select pg_temp.act_as('a1000000-0000-0000-0000-00000000000a');

select lives_ok($$ select public.start_session('5e551000-0000-0000-0000-0000000000a2') $$, 'seconde séance : démarre sans erreur');
select is((select status::text from public.live_sessions where id = '5e551000-0000-0000-0000-0000000000a2'), 'live', 'la nouvelle est en cours');
select is((select status::text from public.live_sessions where id = '5e551000-0000-0000-0000-0000000000a1'), 'ended', 'l''ancienne est terminée');
select isnt((select ended_at from public.live_sessions where id = '5e551000-0000-0000-0000-0000000000a1'), null, 'avec son heure de fin');
select is((select room_id from public.live_participants where session_id = '5e551000-0000-0000-0000-0000000000a1'), null, 'l''élève est sorti de l''ancienne');
select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);  -- lecture hors RLS
select is((select status::text from public.live_sessions where id = '5e551000-0000-0000-0000-0000000000b1'), 'live', 'autre classe : séance intacte');
-- redémarrer la séance déjà en cours ne la termine pas
select pg_temp.act_as('a1000000-0000-0000-0000-00000000000a');
select public.start_session('5e551000-0000-0000-0000-0000000000a2');
select is((select status::text from public.live_sessions where id = '5e551000-0000-0000-0000-0000000000a2'), 'live', 'redémarrer la même : toujours en cours');

select * from finish();
rollback;
