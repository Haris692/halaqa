-- Inscription ouverte avec validation : un compte sans invitation reste en attente, sans aucun
-- droit, jusqu'à ce qu'un admin le valide (ou le refuse).
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

create function pg_temp.signup(uid uuid, mail text, invite text) returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', mail,
          jsonb_build_object('invite', invite, 'display_name', split_part(mail, '@', 1)), now(), now());
$$;
create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_db() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into public.staff_invitations (code, role) values ('SIGNADMIN1', 'admin'), ('SIGNPROF01', 'teacher');
select pg_temp.signup('00000000-0000-0000-0000-00000000ad01', 'admin@signup.test', 'SIGNADMIN1');
select pg_temp.signup('00000000-0000-0000-0000-00000000f001', 'prof@signup.test', 'SIGNPROF01');
insert into public.classes (id, teacher_id, name, invite_code) values
  ('00000000-0000-0000-0000-00000000c501', '00000000-0000-0000-0000-00000000f001', 'Classe S', 'SIGNCLASS1');

-- ------------------------------------------------------------------ inscription ouverte
select lives_ok($$ select pg_temp.signup('00000000-0000-0000-0000-00000000e501', 'nouveau@signup.test', '') $$, 'inscription sans code acceptée');
select is((select approved from public.profiles where id = '00000000-0000-0000-0000-00000000e501'), false, 'compte en attente');
select is((select count(*)::int from public.class_members where student_id = '00000000-0000-0000-0000-00000000e501'), 0, 'sans classe');
select throws_ok($$ select pg_temp.signup(gen_random_uuid(), 'faux@signup.test', 'PASUNCODE1') $$, 'P0001', 'invitation_invalide', 'un code faux est signalé');
select pg_temp.signup('00000000-0000-0000-0000-00000000e502', 'invite@signup.test', 'SIGNCLASS1');
select is((select approved from public.profiles where id = '00000000-0000-0000-0000-00000000e502'), true, 'avec le lien de la classe : validé d''office');

-- ------------------------------------------------------------------ un compte en attente n'a aucun droit
select pg_temp.act_as('00000000-0000-0000-0000-00000000e501');
select is(public.current_role_is(array['student']::public.app_role[]), false, 'en attente : aucun rôle effectif');
select throws_ok($$ select public.join_class('SIGNCLASS1') $$, 'P0001', 'reserve_aux_eleves', 'en attente : ne rejoint pas une classe par code');
select is((select count(*)::int from public.classes), 0, 'en attente : ne voit aucune classe');
select is((select count(*)::int from public.profiles), 1, 'en attente : ne voit que son profil');
select throws_ok($$ select public.admin_pending_users() $$, '42501', 'acces_refuse', 'ni la liste des demandes');

-- ------------------------------------------------------------------ l'admin valide ou refuse
select pg_temp.act_as('00000000-0000-0000-0000-00000000f001');
select throws_ok($$ select public.admin_approve_user('00000000-0000-0000-0000-00000000e501') $$, '42501', 'acces_refuse', 'un prof ne valide pas');
select pg_temp.act_as('00000000-0000-0000-0000-00000000ad01');
select is((select count(*)::int from public.admin_pending_users()), 1, 'l''admin voit la demande');
select lives_ok($$ select public.admin_approve_user('00000000-0000-0000-0000-00000000e501', 'student', '00000000-0000-0000-0000-00000000c501') $$, 'l''admin valide avec une classe');
select is((select count(*)::int from public.class_members where student_id = '00000000-0000-0000-0000-00000000e501'), 1, 'élève ajouté à la classe');
select pg_temp.act_as('00000000-0000-0000-0000-00000000e501');
select is(public.current_role_is(array['student']::public.app_role[]), true, 'validé : rôle effectif');

select pg_temp.as_db();
select pg_temp.signup('00000000-0000-0000-0000-00000000e503', 'spam@signup.test', '');
select pg_temp.act_as('00000000-0000-0000-0000-00000000ad01');
select lives_ok($$ select public.admin_reject_user('00000000-0000-0000-0000-00000000e503') $$, 'l''admin refuse une demande');
select throws_ok($$ select public.admin_reject_user('00000000-0000-0000-0000-00000000e502') $$, 'P0001', 'compte_inconnu', 'mais ne supprime pas un compte validé par ce biais');

-- ------------------------------------------------------------------ validation par e-mail (exploitation du serveur)
select pg_temp.as_db();
select pg_temp.signup('00000000-0000-0000-0000-00000000e504', 'Futur.Admin@signup.test', '');
select is(public.approve_email('futur.admin@signup.test', 'admin'), 'compte validé : futur.admin@signup.test (admin)', 'validation par e-mail (casse ignorée)');

select * from finish();
rollback;
